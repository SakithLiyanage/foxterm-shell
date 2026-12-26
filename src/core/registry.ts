import type { VirtualFS } from '../fs/vfs';
import type { Line, Span, Tone, UiBridge, WidgetData } from './types';
import type { Shell } from './shell';

export type CommandCategory = 'essentials' | 'files' | 'text' | 'shell' | 'system' | 'assistant' | 'mozkit' | 'fun';

export const CATEGORY_ORDER: CommandCategory[] = ['essentials', 'files', 'text', 'shell', 'system', 'assistant', 'mozkit', 'fun'];

export const CATEGORY_LABELS: Record<CommandCategory, string> = {
  essentials: 'Essentials',
  files: 'Files & directories',
  text: 'Text processing',
  shell: 'Shell & variables',
  system: 'System & session',
  assistant: 'MoxyAI assistant',
  mozkit: 'MozKit',
  fun: 'Fun & easter eggs',
};

export type CompletionKind = 'path' | 'dir' | 'command' | 'none';

export interface WidgetHandle<W extends WidgetData = WidgetData> {
  id: string;
  update(widget: W, extra?: { active?: boolean }): void;
}

export interface OutputSink {
  /** Print text (may contain newlines) with an optional tone. */
  print(text: string, tone?: Tone): void;
  /** Print one styled line. */
  line(...parts: Array<Span | string>): void;
  lines(lines: Line[]): void;
  /** Errors always go to the screen (like stderr), even when piped. */
  error(message: string): void;
  widget<W extends WidgetData>(widget: W): WidgetHandle<W>;
  /** Interactive widget; resolves when the UI reports a result. */
  interactive<W extends WidgetData, R>(widget: W): { handle: WidgetHandle<W>; result: Promise<R | null> };
}

export interface CommandContext {
  /** The name the user typed (may be an alias). */
  invokedAs: string;
  args: string[];
  /** Text piped from the previous command, or null. */
  stdin: string | null;
  /** True when this command's output is piped/redirected rather than shown. */
  captured: boolean;
  shell: Shell;
  fs: VirtualFS;
  cwd: string;
  resolve(path: string): string;
  out: OutputSink;
  signal: AbortSignal;
  sleep(ms: number): Promise<void>;
  random(): number;
  now(): number;
  ui: UiBridge;
}

export interface CommandSpec {
  name: string;
  aliases?: string[];
  category: CommandCategory;
  summary: string;
  usage: string;
  examples?: string[];
  details?: string[];
  /** What Tab completes for arguments: paths by default, or a fixed list. */
  completion?: CompletionKind | readonly string[];
  hidden?: boolean;
  run(ctx: CommandContext): Promise<number | void> | number | void;
}

export class CommandRegistry {
  private readonly commands = new Map<string, CommandSpec>();
  private readonly aliasMap = new Map<string, string>();

  register(...specs: CommandSpec[]): this {
    for (const spec of specs) {
      if (this.commands.has(spec.name) || this.aliasMap.has(spec.name)) {
        throw new Error(`duplicate command '${spec.name}'`);
      }
      this.commands.set(spec.name, spec);
      for (const alias of spec.aliases ?? []) {
        if (this.commands.has(alias) || this.aliasMap.has(alias)) throw new Error(`duplicate alias '${alias}'`);
        this.aliasMap.set(alias, spec.name);
      }
    }
    return this;
  }

  get(name: string): CommandSpec | undefined {
    return this.commands.get(name) ?? this.commands.get(this.aliasMap.get(name) ?? '');
  }

  canonical(name: string): string | undefined {
    return this.commands.has(name) ? name : this.aliasMap.get(name);
  }

  list(options: { includeHidden?: boolean } = {}): CommandSpec[] {
    return [...this.commands.values()]
      .filter((c) => options.includeHidden || !c.hidden)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** All invocable names (commands + aliases), visible ones only. */
  names(): string[] {
    const visible = this.list();
    const names = visible.map((c) => c.name);
    for (const c of visible) names.push(...(c.aliases ?? []));
    return names.sort();
  }

  get size(): number {
    return this.commands.size;
  }
}
