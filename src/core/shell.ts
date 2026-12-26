/**
 * The FOXTERM shell: parses input, expands aliases/globs/history, dispatches
 * to registered command handlers, wires pipes and redirections, and reports
 * results to a ShellHost. It never evaluates code or touches the real OS.
 */
import { HOME, HOSTNAME, USER } from '../fs/defaultFs';
import { prettyPath, resolvePath } from '../fs/path';
import { FsError, type VirtualFS } from '../fs/vfs';
import { UsageError } from './flags';
import { line, linesToPlain, span, textToLines } from './output';
import { parse, ParseError, splitList, tokenize, type SimpleCommand, type WordToken } from './parser';
import type { CommandContext, CommandRegistry, OutputSink, WidgetHandle } from './registry';
import { suggest } from './suggest';
import type { Line, ShellHost, Span, Tone, WidgetData } from './types';

export class CancelledError extends Error {
  constructor() {
    super('cancelled');
    this.name = 'CancelledError';
  }
}

export type SleepFn = (ms: number, signal: AbortSignal) => Promise<void>;

export const defaultSleep: SleepFn = (ms, signal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new CancelledError());
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new CancelledError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });

export interface ShellStats {
  commandsRun: number;
  errors: number;
  perCommand: Record<string, number>;
}

export interface ShellChange {
  fs?: boolean;
  history?: boolean;
  cwd?: boolean;
  aliases?: boolean;
  vars?: boolean;
  stats?: boolean;
}

export interface ShellOptions {
  fs: VirtualFS;
  host: ShellHost;
  registry: CommandRegistry;
  history?: string[];
  cwd?: string;
  aliases?: Record<string, string>;
  /** User-defined shell variables (`NAME=value`). */
  vars?: Record<string, string>;
  stats?: ShellStats;
  sleep?: SleepFn;
  random?: () => number;
  now?: () => number;
  startedAt?: number;
  onChange?: (change: ShellChange) => void;
}

export const DEFAULT_ALIASES: Record<string, string> = {
  ll: 'ls -l',
  la: 'ls -la',
};

export const MAX_HISTORY = 500;

/** Variables the shell owns; users can read but not assign them. */
export const READONLY_VARS = new Set(['HOME', 'USER', 'LOGNAME', 'HOSTNAME', 'PWD', 'OLDPWD', 'SHELL', '?']);

export const VAR_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ASSIGNMENT = /^([A-Za-z_][A-Za-z0-9_]*)=([\s\S]*)$/;

export interface CompletionResult {
  input: string;
  cursor: number;
  candidates: string[];
}

export class Shell {
  readonly user = USER;
  readonly hostname = HOSTNAME;
  readonly home = HOME;
  readonly registry: CommandRegistry;
  readonly host: ShellHost;
  readonly startedAt: number;

  fs: VirtualFS;
  cwd: string;
  oldCwd: string;
  history: string[];
  aliases: Record<string, string>;
  vars: Record<string, string>;
  stats: ShellStats;
  lastExitCode = 0;
  private currentStart = 0;

  private readonly sleepFn: SleepFn;
  private readonly randomFn: () => number;
  private readonly nowFn: () => number;
  private readonly onChange: (change: ShellChange) => void;
  private readonly interactiveResolvers = new Map<string, (value: unknown) => void>();

  constructor(options: ShellOptions) {
    this.fs = options.fs;
    this.host = options.host;
    this.registry = options.registry;
    this.history = [...(options.history ?? [])];
    this.aliases = { ...(options.aliases ?? DEFAULT_ALIASES) };
    this.vars = { ...(options.vars ?? {}) };
    this.stats = options.stats ? structuredStats(options.stats) : { commandsRun: 0, errors: 0, perCommand: {} };
    this.sleepFn = options.sleep ?? defaultSleep;
    this.randomFn = options.random ?? Math.random;
    this.nowFn = options.now ?? Date.now;
    this.startedAt = options.startedAt ?? this.nowFn();
    this.onChange = options.onChange ?? (() => {});
    const cwd = options.cwd ?? HOME;
    this.cwd = this.fs.isDir(cwd) ? cwd : this.fs.isDir(HOME) ? HOME : '/';
    this.oldCwd = this.cwd;
  }

  // ── environment ───────────────────────────────────────────────────────

  get env(): Record<string, string> {
    return {
      ...this.vars,
      HOME: this.home,
      USER: this.user,
      LOGNAME: this.user,
      HOSTNAME: this.hostname,
      PWD: this.cwd,
      OLDPWD: this.oldCwd,
      SHELL: '/bin/foxsh',
      TERM: 'foxterm-256color',
      LANG: 'en_US.UTF-8',
      '?': String(this.lastExitCode),
    };
  }

  now(): number {
    return this.nowFn();
  }

  prettyCwd(): string {
    return prettyPath(this.cwd, this.home);
  }

  setCwd(path: string): void {
    if (path !== this.cwd) {
      this.oldCwd = this.cwd;
      this.cwd = path;
      this.onChange({ cwd: true });
    }
  }

  replaceFs(fs: VirtualFS): void {
    this.fs = fs;
    this.cwd = fs.isDir(this.home) ? this.home : '/';
    this.oldCwd = this.cwd;
    this.onChange({ fs: true, cwd: true });
  }

  clearHistory(): void {
    this.history = [];
    this.onChange({ history: true });
  }

  notifyFsChanged(): void {
    this.onChange({ fs: true });
  }

  setAlias(name: string, value: string | null): void {
    if (value === null) delete this.aliases[name];
    else this.aliases[name] = value;
    this.onChange({ aliases: true });
  }

  /** Set (or with `null`, unset) a user variable. Throws on bad names. */
  setVar(name: string, value: string | null): void {
    if (!VAR_NAME.test(name)) throw new Error(`'${name}': not a valid identifier`);
    if (READONLY_VARS.has(name)) throw new Error(`${name}: readonly variable`);
    if (value === null) delete this.vars[name];
    else this.vars[name] = value;
    this.onChange({ vars: true });
  }

  // ── interactive widgets ───────────────────────────────────────────────

  resolveInteractive(blockId: string, result: unknown): void {
    const resolve = this.interactiveResolvers.get(blockId);
    if (resolve) {
      this.interactiveResolvers.delete(blockId);
      resolve(result);
    }
  }

  hasInteractive(blockId: string): boolean {
    return this.interactiveResolvers.has(blockId);
  }

  // ── execution ─────────────────────────────────────────────────────────

  /** Expand `!!`, `!n` and `!-n` history references. */
  expandHistory(input: string): string {
    if (!input.includes('!')) return input;
    return input.replace(/(^|\s)!(!|-?\d+)(?=\s|$)/g, (_m, lead: string, ref: string) => {
      let entry: string | undefined;
      if (ref === '!') entry = this.history[this.history.length - 1];
      else {
        const n = Number(ref);
        entry = n < 0 ? this.history[this.history.length + n] : this.history[n - 1];
      }
      if (entry === undefined) throw new ParseError(`!${ref}: event not found`);
      return lead + entry;
    });
  }

  private recordHistory(entry: string): void {
    if (this.history[this.history.length - 1] !== entry) {
      this.history.push(entry);
      if (this.history.length > MAX_HISTORY) this.history.splice(0, this.history.length - MAX_HISTORY);
    }
    this.onChange({ history: true });
  }

  /**
   * Run a full command line. Echoes the prompt + input, records history and
   * returns the final exit code. Never throws.
   */
  async run(rawInput: string, signal: AbortSignal = new AbortController().signal): Promise<number> {
    const startedAt = this.nowFn();
    const echoId = this.host.append({
      kind: 'command',
      user: this.user,
      host: this.hostname,
      cwd: this.prettyCwd(),
      input: rawInput,
      timestamp: startedAt,
    });
    this.currentStart = startedAt;

    const trimmed = rawInput.trim();
    if (trimmed === '') {
      this.host.patchCommand(echoId, { exitCode: 0, durationMs: 0 });
      return 0;
    }

    let input: string;
    let recorded = false;
    try {
      input = this.expandHistory(trimmed);
      if (input !== trimmed) this.host.append({ kind: 'text', lines: [line(span(input, 'muted'))] });
      this.recordHistory(input);
      recorded = true;
      // Validate the whole line up front so syntax errors run nothing.
      parse(input, { env: this.env, home: this.home });
    } catch (error) {
      if (!(error instanceof ParseError)) throw error;
      if (!recorded) this.recordHistory(trimmed);
      this.printError(`foxsh: ${error.message}`);
      this.finish(echoId, 2, null);
      return 2;
    }

    let code = 0;
    let firstCommand: string | null = null;
    for (const segment of splitList(input)) {
      if (segment.connector === '&&' && code !== 0) continue;
      if (segment.connector === '||' && code === 0) continue;
      if (signal.aborted) {
        code = 130;
        break;
      }
      // Expand each pipeline just before it runs so earlier assignments,
      // `cd`s and exit codes are visible to it.
      let item;
      try {
        item = parse(segment.text, { env: this.env, home: this.home })[0];
      } catch (error) {
        if (!(error instanceof ParseError)) throw error;
        this.printError(`foxsh: ${error.message}`);
        code = 2;
        this.lastExitCode = code;
        continue;
      }
      if (!item) continue;
      const head = item.pipeline.commands[0]?.argv[0]?.value;
      if (head !== undefined && !ASSIGNMENT.test(head)) firstCommand ??= head;
      code = await this.runPipeline(item.pipeline.commands, signal);
      this.lastExitCode = code;
    }
    this.finish(echoId, code, firstCommand);
    return code;
  }

  private finish(echoId: string, code: number, commandName: string | null): void {
    this.lastExitCode = code;
    this.stats.commandsRun++;
    if (code !== 0) this.stats.errors++;
    if (commandName) {
      const canonical = this.registry.canonical(commandName) ?? commandName;
      this.stats.perCommand[canonical] = (this.stats.perCommand[canonical] ?? 0) + 1;
    }
    this.host.patchCommand(echoId, { exitCode: code, durationMs: Math.max(0, this.nowFn() - this.currentStart) });
    this.onChange({ stats: true });
  }

  private printError(message: string): void {
    this.host.append({ kind: 'text', lines: [line(span(message, 'error'))] });
  }

  private async runPipeline(commands: SimpleCommand[], signal: AbortSignal): Promise<number> {
    let stdin: string | null = null;
    let code = 0;
    for (let i = 0; i < commands.length; i++) {
      const command = commands[i] as SimpleCommand;
      const isLast = i === commands.length - 1;
      const redirect = command.redirects[command.redirects.length - 1];
      const capture = !isLast || redirect !== undefined;
      if (command.input !== undefined) {
        try {
          stdin = this.fs.readFile(this.resolve(command.input));
        } catch (error) {
          this.printError(`foxsh: ${command.input}: ${error instanceof Error ? error.message : String(error)}`);
          return 1;
        }
      }
      const result = await this.runSimple(command, stdin, capture, signal);
      code = result.code;
      if (signal.aborted) return 130;
      if (redirect) {
        try {
          for (const r of command.redirects.slice(0, -1)) this.fs.writeFile(this.resolve(r.target), '');
          const target = this.resolve(redirect.target);
          const text = result.output ?? '';
          const content = text === '' || text.endsWith('\n') ? text : text + '\n';
          this.fs.writeFile(target, content, { append: redirect.op === '>>' });
          this.notifyFsChanged();
        } catch (error) {
          this.printError(`foxsh: ${redirect.target}: ${error instanceof Error ? error.message : String(error)}`);
          return 1;
        }
        stdin = '';
      } else {
        stdin = result.output;
      }
    }
    return code;
  }

  resolve(path: string): string {
    return resolvePath(this.cwd, path);
  }

  /** Expand an unquoted glob word against the virtual filesystem. */
  private expandGlob(word: WordToken): string[] {
    if (!word.glob) return [word.value];
    const pattern = word.value;
    const slash = pattern.lastIndexOf('/');
    const typedDir = slash === -1 ? '' : pattern.slice(0, slash + 1);
    const matches = this.fs.glob(this.resolve(pattern));
    if (matches.length === 0) return [pattern];
    return matches.map((abs) => typedDir + abs.slice(abs.lastIndexOf('/') + 1));
  }

  private expandAliases(argv: string[]): string[] {
    let result = argv;
    const seen = new Set<string>();
    while (result.length > 0) {
      const head = result[0] as string;
      const alias = this.aliases[head];
      if (alias === undefined || seen.has(head)) break;
      seen.add(head);
      const expanded = tokenize(alias, { env: this.env, home: this.home })
        .filter((t): t is WordToken => t.type === 'word')
        .map((t) => t.value);
      result = [...expanded, ...result.slice(1)];
    }
    return result;
  }

  private async runSimple(
    command: SimpleCommand,
    stdin: string | null,
    capture: boolean,
    signal: AbortSignal,
  ): Promise<{ code: number; output: string | null }> {
    const assignments = this.takeAssignments(command.argv);
    if (assignments === 'error') return { code: 1, output: capture ? '' : null };
    if (assignments === 'done') return { code: 0, output: capture ? '' : null };
    const argv = this.expandAliases(command.argv.flatMap((w) => this.expandGlob(w)));
    const name = argv[0];
    if (name === undefined) return { code: 0, output: '' };
    const spec = this.registry.get(name);
    const sink = new Sink(this.host, capture);

    if (!spec) {
      this.reportUnknown(name);
      return { code: 127, output: capture ? '' : null };
    }

    const ctx = this.createContext(name, argv.slice(1), stdin, capture, sink, signal);
    let code = 0;
    try {
      const result = await spec.run(ctx);
      code = typeof result === 'number' ? result : 0;
    } catch (error) {
      code = this.handleCommandError(spec.name, error, sink);
    }
    if (signal.aborted && code === 0) code = 130;
    return { code, output: capture ? sink.captured() : null };
  }

  /**
   * Handle `NAME=value [NAME2=value2 ...]`. Returns 'done' when the command
   * was only assignments, 'error' when one failed, or null when it is an
   * ordinary command.
   */
  private takeAssignments(argv: WordToken[]): 'done' | 'error' | null {
    const first = argv[0];
    if (!first || !ASSIGNMENT.test(first.value)) return null;
    const pairs: Array<[string, string]> = [];
    for (const word of argv) {
      const match = ASSIGNMENT.exec(word.value);
      if (!match) {
        this.printError(
          `foxsh: one-off variable prefixes are not supported — run '${pairs.map(([k, v]) => `${k}=${v}`).join(' ')}; ${argv
            .slice(pairs.length)
            .map((w) => w.value)
            .join(' ')}' instead`,
        );
        return 'error';
      }
      pairs.push([match[1] as string, match[2] as string]);
    }
    try {
      for (const [k, v] of pairs) this.setVar(k, v);
    } catch (error) {
      this.printError(`foxsh: ${error instanceof Error ? error.message : String(error)}`);
      return 'error';
    }
    return 'done';
  }

  private handleCommandError(name: string, error: unknown, sink: Sink): number {
    if (error instanceof CancelledError || (error instanceof DOMException && error.name === 'AbortError')) {
      sink.error('^C');
      return 130;
    }
    if (error instanceof UsageError) {
      sink.error(`${name}: ${error.message}`);
      sink.forceLine(line(span('Try ', 'muted'), { text: `help ${name}`, tone: 'accent', command: `help ${name}` }, span(' for usage.', 'muted')));
      return 2;
    }
    if (error instanceof FsError) {
      sink.error(`${name}: ${prettyPath(error.path, this.home)}: ${error.message}`);
      return 1;
    }
    const message = error instanceof Error ? error.message : String(error);
    sink.error(`${name}: ${message}`);
    return 1;
  }

  private reportUnknown(name: string): void {
    const candidates = suggest(name, [...this.registry.names(), ...Object.keys(this.aliases)]);
    const lines: Line[] = [line(span(`foxsh: command not found: ${name}`, 'error'))];
    if (candidates.length > 0) {
      const parts: Span[] = [span('Did you mean ', 'muted')];
      candidates.forEach((c, i) => {
        if (i > 0) parts.push(span(i === candidates.length - 1 ? ' or ' : ', ', 'muted'));
        parts.push({ text: c, tone: 'accent', command: c });
      });
      parts.push(span('?', 'muted'));
      lines.push(parts);
    } else {
      lines.push(line(span('Type ', 'muted'), { text: 'help', tone: 'accent', command: 'help' }, span(' to list commands, or ask ', 'muted'), { text: 'moxyai suggest', tone: 'accent', command: 'moxyai suggest' }, span('.', 'muted')));
    }
    this.host.append({ kind: 'text', lines });
  }

  private createContext(
    invokedAs: string,
    args: string[],
    stdin: string | null,
    captured: boolean,
    out: Sink,
    signal: AbortSignal,
  ): CommandContext {
    const shell = this;
    return {
      invokedAs,
      args,
      stdin,
      captured,
      shell,
      get fs() {
        return shell.fs;
      },
      get cwd() {
        return shell.cwd;
      },
      resolve: (p: string) => shell.resolve(p),
      out: out.api(this.interactiveResolvers, signal),
      signal,
      sleep: (ms: number) => this.sleepFn(ms, signal),
      random: () => this.randomFn(),
      now: () => this.nowFn(),
      ui: this.host.ui,
    };
  }

  // ── autocomplete ──────────────────────────────────────────────────────

  complete(input: string, cursor: number = input.length): CompletionResult {
    const before = input.slice(0, cursor);
    const after = input.slice(cursor);
    const segmentStart = Math.max(before.lastIndexOf('|'), before.lastIndexOf(';'), before.lastIndexOf('&')) + 1;
    const segment = before.slice(segmentStart);
    const wordMatch = /(?:^|\s)([^\s]*)$/.exec(segment);
    const word = wordMatch?.[1] ?? '';
    const wordStart = cursor - word.length;
    const preceding = segment.slice(0, segment.length - word.length).trim();
    const isCommandPosition = preceding === '';

    let candidates: string[];
    let isDir = (c: string) => c.endsWith('/');

    if (isCommandPosition) {
      const names = new Set([...this.registry.names(), ...Object.keys(this.aliases)]);
      candidates = [...names].filter((n) => n.startsWith(word)).sort();
    } else {
      const commandName = preceding.split(/\s+/)[0] ?? '';
      const spec = this.registry.get(commandName);
      const completion = spec?.completion ?? 'path';
      if (Array.isArray(completion)) {
        const precedingWords = preceding.split(/\s+/).length;
        candidates = precedingWords === 1 ? completion.filter((c) => c.startsWith(word)) : this.completePath(word, false);
      } else if (completion === 'command') {
        candidates = this.registry.names().filter((n) => n.startsWith(word));
      } else if (completion === 'none') {
        candidates = [];
      } else {
        candidates = this.completePath(word, completion === 'dir');
      }
      isDir = (c: string) => c.endsWith('/');
    }

    if (candidates.length === 0) return { input, cursor, candidates: [] };

    if (candidates.length === 1) {
      const only = candidates[0] as string;
      const suffix = isDir(only) ? '' : ' ';
      const next = input.slice(0, wordStart) + escapeForInput(only) + suffix;
      return { input: next + after, cursor: next.length, candidates: [] };
    }

    const prefix = commonPrefix(candidates);
    if (prefix.length > word.length) {
      const next = input.slice(0, wordStart) + escapeForInput(prefix);
      return { input: next + after, cursor: next.length, candidates };
    }
    return { input, cursor, candidates };
  }

  private completePath(word: string, dirsOnly: boolean): string[] {
    const expanded = word.startsWith('~') ? this.home + word.slice(1) : word;
    const slash = expanded.lastIndexOf('/');
    const dirPart = slash === -1 ? '' : expanded.slice(0, slash + 1);
    const prefix = slash === -1 ? expanded : expanded.slice(slash + 1);
    const typedDirPart = slash === -1 ? '' : word.slice(0, word.length - prefix.length);
    const dirAbs = this.resolve(dirPart || '.');
    if (!this.fs.isDir(dirAbs)) return [];
    return this.fs
      .readdir(dirAbs)
      .filter((e) => e.name.startsWith(prefix) && (prefix.startsWith('.') || !e.name.startsWith('.')))
      .filter((e) => !dirsOnly || e.node.type === 'dir')
      .map((e) => typedDirPart + e.name + (e.node.type === 'dir' ? '/' : ''));
  }
}

function escapeForInput(value: string): string {
  return value.replace(/([\s'"\\|;&>$])/g, '\\$1');
}

function commonPrefix(values: string[]): string {
  if (values.length === 0) return '';
  let prefix = values[0] as string;
  for (const v of values) {
    while (!v.startsWith(prefix)) prefix = prefix.slice(0, -1);
  }
  return prefix;
}

function structuredStats(stats: ShellStats): ShellStats {
  return { commandsRun: stats.commandsRun, errors: stats.errors, perCommand: { ...stats.perCommand } };
}

/** Collects command output, either streaming it to the host or capturing it. */
class Sink {
  private buffer: Line[] = [];
  private currentBlock: string | null = null;

  constructor(
    private readonly host: ShellHost,
    private readonly capture: boolean,
  ) {}

  captured(): string {
    return linesToPlain(this.buffer);
  }

  private write(lines: Line[]): void {
    if (this.capture) {
      this.buffer.push(...lines);
      return;
    }
    this.display(lines);
  }

  private display(lines: Line[]): void {
    if (this.currentBlock) this.host.appendLines(this.currentBlock, lines);
    else this.currentBlock = this.host.append({ kind: 'text', lines });
  }

  forceLine(l: Line): void {
    this.display([l]);
  }

  error(message: string): void {
    this.display([line(span(message, 'error'))]);
  }

  api(resolvers: Map<string, (value: unknown) => void>, signal: AbortSignal): OutputSink {
    const sink = this;
    const makeHandle = <W extends WidgetData>(id: string): WidgetHandle<W> => ({
      id,
      update: (widget: W, extra?: { active?: boolean }) => sink.host.patchWidget(id, widget, extra),
    });
    return {
      print(text: string, tone?: Tone) {
        sink.write(textToLines(text, tone));
      },
      line(...parts: Array<Span | string>) {
        sink.write([line(...parts)]);
      },
      lines(lines: Line[]) {
        sink.write(lines);
      },
      error(message: string) {
        sink.display([line(span(message, 'error'))]);
      },
      widget<W extends WidgetData>(widget: W) {
        sink.currentBlock = null;
        const id = sink.host.append({ kind: 'widget', widget });
        return makeHandle<W>(id);
      },
      interactive<W extends WidgetData, R>(widget: W) {
        sink.currentBlock = null;
        const id = sink.host.append({ kind: 'widget', widget, interactive: true, active: true });
        const result = new Promise<R | null>((resolve) => {
          const done = (value: unknown) => resolve(value as R | null);
          resolvers.set(id, done);
          signal.addEventListener(
            'abort',
            () => {
              if (resolvers.get(id) === done) {
                resolvers.delete(id);
                resolve(null);
              }
            },
            { once: true },
          );
        });
        return { handle: makeHandle<W>(id), result };
      },
    };
  }
}
