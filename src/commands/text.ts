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

/** Emit rows as one block of text (keeps a trailing-newline-free shape). */
function emitRows(ctx: CommandContext, rows: string[]): void {
  if (rows.length > 0) ctx.out.print(rows.join('\n'));
}

function allRows(ctx: CommandContext, files: string[]): string[] {
  return readInputs(ctx, files).flatMap(({ content }) => splitLines(content));
}

export const sort: CommandSpec = {
  name: 'sort',
  category: 'text',
  summary: 'Sort lines of files or piped text',
  usage: 'sort [-r] [-n] [-u] [-f] [file...]',
  details: ['-r  reverse order', '-n  numeric sort', '-u  drop duplicate lines', '-f  ignore case'],
  examples: ['sort documents/notes.txt', 'ls | sort -r', 'history | sort -u'],
  completion: 'path',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, {
      boolean: { r: 'reverse', reverse: 'reverse', n: 'numeric', 'numeric-sort': 'numeric', u: 'unique', unique: 'unique', f: 'fold', 'ignore-case': 'fold' },
    });
    let rows = allRows(ctx, positional);
    const key = (r: string) => (flags.has('fold') ? r.toLowerCase() : r);
    if (flags.has('numeric')) {
      const num = (r: string) => {
        const m = /^\s*(-?\d+(?:\.\d+)?)/.exec(r);
        return m ? Number(m[1]) : 0;
      };
      rows.sort((a, b) => num(a) - num(b) || (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
    } else {
      rows.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
    }
    if (flags.has('reverse')) rows.reverse();
    if (flags.has('unique')) rows = rows.filter((r, i) => i === 0 || key(r) !== key(rows[i - 1] as string));
    emitRows(ctx, rows);
  },
};

export const uniq: CommandSpec = {
  name: 'uniq',
  category: 'text',
  summary: 'Collapse adjacent duplicate lines',
  usage: 'uniq [-c] [-d] [-u] [-i] [file]',
  details: ['-c  prefix lines with their count', '-d  only print duplicated lines', '-u  only print unique lines', '-i  ignore case', 'Tip: sort first, e.g. sort file | uniq -c'],
  examples: ['sort documents/notes.txt | uniq', 'history | sort | uniq -c | sort -rn | head -n 5'],
  completion: 'path',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, {
      boolean: { c: 'count', count: 'count', d: 'repeated', repeated: 'repeated', u: 'unique', unique: 'unique', i: 'fold', 'ignore-case': 'fold' },
    });
    const rows = allRows(ctx, positional.slice(0, 1));
    const groups: Array<{ row: string; count: number }> = [];
    const same = (a: string, b: string) => (flags.has('fold') ? a.toLowerCase() === b.toLowerCase() : a === b);
    for (const row of rows) {
      const last = groups[groups.length - 1];
      if (last && same(last.row, row)) last.count++;
      else groups.push({ row, count: 1 });
    }
    const kept = groups.filter((g) => (flags.has('repeated') ? g.count > 1 : flags.has('unique') ? g.count === 1 : true));
    emitRows(ctx, kept.map((g) => (flags.has('count') ? `${padStart(String(g.count), 7)} ${g.row}` : g.row)));
  },
};

/** Expand tr-style sets: ranges (a-z) and a few escapes. */
function expandSet(set: string): string[] {
  const chars: string[] = [];
  const src = set.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\');
  const arr = [...src];
  for (let i = 0; i < arr.length; i++) {
    const c = arr[i] as string;
    const next = arr[i + 2];
    if (arr[i + 1] === '-' && next !== undefined) {
      const from = c.codePointAt(0) as number;
      const to = next.codePointAt(0) as number;
      if (to < from) throw new UsageError(`range-endpoints of '${c}-${next}' are in reverse order`);
      if (to - from > 1000) throw new UsageError(`range '${c}-${next}' is too large`);
      for (let cp = from; cp <= to; cp++) chars.push(String.fromCodePoint(cp));
      i += 2;
    } else {
      chars.push(c);
    }
  }
  return chars;
}

export const tr: CommandSpec = {
  name: 'tr',
  category: 'text',
  summary: 'Translate or delete characters in piped text',
  usage: 'tr [-d] [-s] <set1> [set2]',
  details: ['-d  delete characters in set1', '-s  squeeze repeated characters into one', 'Sets support ranges such as a-z and escapes \\n \\t.'],
  examples: ["echo hello | tr a-z A-Z", "cat README.md | tr -d aeiou", "echo 'a   b' | tr -s ' '"],
  completion: 'none',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, { boolean: { d: 'delete', delete: 'delete', s: 'squeeze', 'squeeze-repeats': 'squeeze' } });
    if (ctx.stdin === null) throw new UsageError('tr reads piped text, e.g. echo hello | tr a-z A-Z');
    const set1 = positional[0];
    if (set1 === undefined) throw new UsageError('missing operand');
    const from = expandSet(set1);
    const to = positional[1] !== undefined ? expandSet(positional[1]) : [];
    if (!flags.has('delete') && !flags.has('squeeze') && to.length === 0) throw new UsageError('missing set2 (or use -d to delete)');
    const fromSet = new Set(from);
    let result = '';
    let prev = '';
    for (const ch of ctx.stdin) {
      let outCh: string | null = ch;
      if (fromSet.has(ch)) {
        if (flags.has('delete')) outCh = null;
        else if (to.length > 0) outCh = to[Math.min(from.indexOf(ch), to.length - 1)] ?? ch;
      }
      if (outCh === null) continue;
      const squeezeSet = to.length > 0 && !flags.has('delete') ? new Set(to) : fromSet;
      if (flags.has('squeeze') && outCh === prev && squeezeSet.has(outCh)) continue;
      result += outCh;
      prev = outCh;
    }
    ctx.out.print(result.replace(/\n$/, ''));
  },
};

export const cut: CommandSpec = {
  name: 'cut',
  category: 'text',
  summary: 'Select fields or character ranges from each line',
  usage: 'cut (-f list [-d delim] | -c list) [file...]',
  details: ['-f  fields to keep, e.g. 1,3 or 2-4 or 3-', '-d  field delimiter (default: tab)', '-c  character positions to keep'],
  examples: ["echo 'fox:den:42' | cut -d : -f 1,3", 'cut -c 1-10 README.md', "ls -l | cut -d ' ' -f 1"],
  completion: 'path',
  run(ctx) {
    const { options, positional } = parseFlags(ctx.args, { string: { f: 'fields', fields: 'fields', d: 'delim', delimiter: 'delim', c: 'chars', characters: 'chars' } });
    const list = options.fields ?? options.chars;
    if (list === undefined) throw new UsageError('you must specify a list of fields (-f) or characters (-c)');
    if (options.fields !== undefined && options.chars !== undefined) throw new UsageError('only one of -f or -c may be given');
    const delim = options.delim ?? '\t';
    if ([...delim].length !== 1) throw new UsageError('the delimiter must be a single character');
    const ranges = list.split(',').map((part) => {
      const m = /^(\d*)-(\d*)$|^(\d+)$/.exec(part.trim());
      if (!m || part.trim() === '-') throw new UsageError(`invalid list '${list}'`);
      if (m[3] !== undefined) return [Number(m[3]), Number(m[3])] as const;
      return [m[1] ? Number(m[1]) : 1, m[2] ? Number(m[2]) : Infinity] as const;
    });
    if (ranges.some(([a]) => a < 1)) throw new UsageError('positions are numbered from 1');
    const keep = (n: number) => ranges.some(([a, b]) => n >= a && n <= b);
    const rows = allRows(ctx, positional).map((row) => {
      if (options.chars !== undefined) return [...row].filter((_, i) => keep(i + 1)).join('');
      if (!row.includes(delim)) return row;
      return row
        .split(delim)
        .filter((_, i) => keep(i + 1))
        .join(delim);
    });
    emitRows(ctx, rows);
  },
};

export const rev: CommandSpec = {
  name: 'rev',
  category: 'text',
  summary: 'Reverse the characters of each line',
  usage: 'rev [file...]',
  examples: ['echo "stressed" | rev', 'rev documents/notes.txt'],
  completion: 'path',
  run(ctx) {
    const { positional } = parseFlags(ctx.args);
    emitRows(ctx, allRows(ctx, positional).map((r) => [...r].reverse().join('')));
  },
};

export const nl: CommandSpec = {
  name: 'nl',
  category: 'text',
  summary: 'Number the non-empty lines of files or piped text',
  usage: 'nl [-a] [file...]',
  details: ['-a  number every line, including blank ones'],
  examples: ['nl documents/todo.md', 'ls | nl'],
  completion: 'path',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, { boolean: { a: 'all', all: 'all' } });
    let n = 0;
    const rows = allRows(ctx, positional).map((r) => {
      if (r.trim() === '' && !flags.has('all')) return '';
      n++;
      return `${padStart(String(n), 6)}  ${r}`;
    });
    if (ctx.captured) {
      emitRows(ctx, rows);
      return;
    }
    for (const r of rows) {
      const m = /^(\s*\d+)( {2})([\s\S]*)$/.exec(r);
      if (m) ctx.out.line(span(m[1] as string, 'number'), m[2] as string, m[3] as string);
      else ctx.out.line(r);
    }
  },
};

export const tee: CommandSpec = {
  name: 'tee',
  category: 'text',
  summary: 'Copy piped text to files and to the screen',
  usage: 'tee [-a] <file...>',
  details: ['-a  append instead of overwriting'],
  examples: ['ls | tee listing.txt', 'echo "log line" | tee -a log.txt'],
  completion: 'path',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, { boolean: { a: 'append', append: 'append' } });
    if (positional.length === 0) throw new UsageError('missing file operand');
    const text = ctx.stdin ?? '';
    const content = text === '' || text.endsWith('\n') ? text : `${text}\n`;
    for (const file of positional) ctx.fs.writeFile(ctx.resolve(file), content, { append: flags.has('append') });
    ctx.shell.notifyFsChanged();
    if (text !== '') ctx.out.print(text.replace(/\n$/, ''));
  },
};

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function base64ToUtf8(data: string): string {
  const binary = atob(data.replace(/\s+/g, ''));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export const base64: CommandSpec = {
  name: 'base64',
  category: 'text',
  summary: 'Encode or decode text as Base64',
  usage: 'base64 [-d] [file]',
  details: ['-d  decode instead of encode'],
  examples: ['echo "hello fox" | base64', 'echo aGVsbG8gZm94Cg== | base64 -d'],
  completion: 'path',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, { boolean: { d: 'decode', decode: 'decode' } });
    const [input] = readInputs(ctx, positional.slice(0, 1));
    let content = input?.content ?? '';
    if (flags.has('decode')) {
      try {
        ctx.out.print(base64ToUtf8(content).replace(/\n$/, ''));
      } catch {
        throw new UsageError('invalid Base64 input');
      }
      return;
    }
    // Piped text from echo arrives without its newline; add it back like a real pipe.
    if (ctx.stdin !== null && positional.length === 0 && !content.endsWith('\n')) content += '\n';
    const encoded = utf8ToBase64(content);
    ctx.out.print(encoded.replace(/.{76}(?=.)/g, '$&\n'));
  },
};

export const textCommands: CommandSpec[] = [grep, head, tail, wc, sort, uniq, tr, cut, rev, nl, tee, base64];
