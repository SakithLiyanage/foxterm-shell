import { parseFlags, UsageError } from '../core/flags';
import { padStart } from '../core/format';
import { span } from '../core/output';
import type { CommandContext, CommandSpec } from '../core/registry';
import type { Span } from '../core/types';

function readInputs(ctx: CommandContext, files: string[]): Array<{ label: string; content: string }> {
  if (files.length === 0) {
    if (ctx.stdin !== null) return [{ label: '', content: ctx.stdin }];
    throw new UsageError('missing file operand (or pipe text into this command)');
  }
  return files.map((f) => ({ label: f, content: ctx.fs.readFile(ctx.resolve(f)) }));
}

function splitLines(content: string): string[] {
  if (content === '') return [];
  const rows = content.replace(/\r\n?/g, '\n').split('\n');
  if (rows[rows.length - 1] === '') rows.pop();
  return rows;
}

export const grep: CommandSpec = {
  name: 'grep',
  category: 'text',
  summary: 'Search for a pattern in virtual files or piped text',
  usage: 'grep [-i] [-n] [-v] [-c] <pattern> [file...]',
  details: ['-i  case-insensitive', '-n  show line numbers', '-v  invert match', '-c  print match count only'],
  examples: ['grep fox documents/fox-facts.txt', 'grep -in mozkit README.md', 'ls -la | grep fox'],
  completion: 'path',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, {
      boolean: { i: 'ignore', 'ignore-case': 'ignore', n: 'number', v: 'invert', c: 'count' },
    });
    const pattern = positional[0];
    if (!pattern) throw new UsageError('missing search pattern');
    let regex: RegExp;
    try {
      regex = new RegExp(pattern, flags.has('ignore') ? 'gi' : 'g');
    } catch {
      const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      regex = new RegExp(escaped, flags.has('ignore') ? 'gi' : 'g');
    }

    const inputs = readInputs(ctx, positional.slice(1));
    const multi = inputs.length > 1;
    let totalMatches = 0;

    for (const { label, content } of inputs) {
      const rows = splitLines(content);
      let fileMatches = 0;
      rows.forEach((row, idx) => {
        regex.lastIndex = 0;
        const matched = regex.test(row);
        const keep = flags.has('invert') ? !matched : matched;
        if (!keep) return;
        fileMatches++;
        totalMatches++;
        if (flags.has('count')) return;

        const parts: Span[] = [];
        if (multi && label) parts.push(span(`${label}:`, 'info'));
        if (flags.has('number')) parts.push(span(`${idx + 1}:`, 'number'));

        if (flags.has('invert') || ctx.captured) {
          parts.push(span(row));
        } else {
          regex.lastIndex = 0;
          let last = 0;
          for (const m of row.matchAll(regex)) {
            const start = m.index ?? 0;
            if (m[0].length === 0) break;
            if (start > last) parts.push(span(row.slice(last, start)));
            parts.push(span(m[0], 'accent', { bold: true }));
            last = start + m[0].length;
          }
          if (last < row.length) parts.push(span(row.slice(last)));
        }
        ctx.out.line(...parts);
      });

      if (flags.has('count')) {
        ctx.out.print(multi && label ? `${label}:${fileMatches}` : String(fileMatches));
      }
    }
    return totalMatches > 0 ? 0 : 1;
  },
};

export const head: CommandSpec = {
  name: 'head',
  category: 'text',
  summary: 'Print the first lines of a file or piped text',
  usage: 'head [-n lines] [file...]',
  examples: ['head README.md', 'head -n 5 documents/fox-facts.txt'],
  completion: 'path',
  run(ctx) {
    const { options, positional } = parseFlags(ctx.args, {
      string: { n: 'lines', lines: 'lines' },
      numericFlag: 'lines',
    });
    const count = options.lines !== undefined ? Number(options.lines) : 10;
    if (!Number.isInteger(count) || count < 0) throw new UsageError(`invalid line count '${options.lines}'`);
    const inputs = readInputs(ctx, positional);
    inputs.forEach(({ label, content }, idx) => {
      if (inputs.length > 1) {
        if (idx > 0) ctx.out.line();
        ctx.out.line(span(`==> ${label} <==`, 'accent'));
      }
      for (const row of splitLines(content).slice(0, count)) ctx.out.print(row);
    });
  },
};

export const tail: CommandSpec = {
  name: 'tail',
  category: 'text',
  summary: 'Print the last lines of a file or piped text',
  usage: 'tail [-n lines] [file...]',
  examples: ['tail README.md', 'tail -n 3 documents/todo.md'],
  completion: 'path',
  run(ctx) {
    const { options, positional } = parseFlags(ctx.args, {
      string: { n: 'lines', lines: 'lines' },
      numericFlag: 'lines',
    });
    const count = options.lines !== undefined ? Number(options.lines) : 10;
    if (!Number.isInteger(count) || count < 0) throw new UsageError(`invalid line count '${options.lines}'`);
    const inputs = readInputs(ctx, positional);
    inputs.forEach(({ label, content }, idx) => {
      if (inputs.length > 1) {
        if (idx > 0) ctx.out.line();
        ctx.out.line(span(`==> ${label} <==`, 'accent'));
      }
      const rows = splitLines(content);
      for (const row of count === 0 ? [] : rows.slice(-count)) ctx.out.print(row);
    });
  },
};

export const wc: CommandSpec = {
  name: 'wc',
  category: 'text',
  summary: 'Count lines, words and bytes in files or piped text',
  usage: 'wc [-l] [-w] [-c] [file...]',
  examples: ['wc README.md', 'wc -l documents/notes.txt', 'history | wc -l'],
  completion: 'path',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, {
      boolean: { l: 'lines', lines: 'lines', w: 'words', words: 'words', c: 'bytes', bytes: 'bytes' },
    });
    const showAll = !flags.has('lines') && !flags.has('words') && !flags.has('bytes');
    const encoder = new TextEncoder();
    const inputs = readInputs(ctx, positional);
    let totalL = 0;
    let totalW = 0;
    let totalB = 0;

    const emit = (l: number, w: number, b: number, label: string) => {
      const cols: string[] = [];
      if (showAll || flags.has('lines')) cols.push(padStart(String(l), 6));
      if (showAll || flags.has('words')) cols.push(padStart(String(w), 6));
      if (showAll || flags.has('bytes')) cols.push(padStart(String(b), 6));
      ctx.out.print(`${cols.join(' ')}${label ? ` ${label}` : ''}`);
    };

    for (const { label, content } of inputs) {
      const l = splitLines(content).length;
      const w = content.trim() === '' ? 0 : content.trim().split(/\s+/).length;
      const b = encoder.encode(content).length;
      totalL += l;
      totalW += w;
      totalB += b;
      emit(l, w, b, label);
    }
    if (inputs.length > 1) emit(totalL, totalW, totalB, 'total');
  },
};

export const textCommands: CommandSpec[] = [grep, head, tail, wc];
