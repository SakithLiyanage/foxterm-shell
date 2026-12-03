import { parseFlags, UsageError } from '../core/flags';
import { formatBytes, formatDateTime, formatLsDate, pad, padStart } from '../core/format';
import { highlight } from '../core/highlight';
import { cmd, span } from '../core/output';
import type { CommandContext, CommandSpec } from '../core/registry';
import type { Span } from '../core/types';
import { basename, isWithin, prettyPath } from '../fs/path';
import type { DirEntry, FsNode } from '../fs/vfs';

function entrySpan(entry: DirEntry, typedDir: string): Span {
  const display = entry.node.type === 'dir' ? `${entry.name}/` : entry.name;
  const target = typedDir ? `${typedDir.replace(/\/$/, '')}/${entry.name}` : entry.name;
  const quote = /\s/.test(target) ? `"${target}"` : target;
  return {
    text: display,
    tone: entry.node.type === 'dir' ? 'dir' : entry.name.startsWith('.') ? 'muted' : 'file',
    bold: entry.node.type === 'dir',
    command: entry.node.type === 'dir' ? `cd ${quote} && ls` : `cat ${quote}`,
  };
}

function listDirectory(
  ctx: CommandContext,
  abs: string,
  typed: string,
  flags: Set<string>,
  showHeader: boolean,
): void {
  const showAll = flags.has('all');
  const long = flags.has('long');
  const human = flags.has('human');
  const reverse = flags.has('reverse');
  const byTime = flags.has('time');
  const bySize = flags.has('size');

  if (showHeader) ctx.out.line(span(`${typed}:`, 'accent', { bold: true }));

  let entries = ctx.fs.readdir(abs);
  if (!showAll) entries = entries.filter((e) => !e.name.startsWith('.'));

  if (byTime) entries.sort((a, b) => b.node.modified - a.node.modified);
  else if (bySize) entries.sort((a, b) => ctx.fs.sizeOf(b.node) - ctx.fs.sizeOf(a.node));
  if (reverse) entries.reverse();

  if (long) {
    const rows: Array<{ perms: string; sizeStr: string; dateStr: string; span: Span }> = [];
    if (showAll) {
      const selfNode = ctx.fs.getNode(abs) as FsNode;
      rows.push({
        perms: 'drwxr-xr-x',
        sizeStr: human ? formatBytes(ctx.fs.sizeOf(selfNode)) : String(ctx.fs.sizeOf(selfNode)),
        dateStr: formatLsDate(selfNode.modified),
        span: span('./', 'dir', { bold: true }),
      });
      const parentAbs = abs === '/' ? '/' : abs.slice(0, abs.lastIndexOf('/')) || '/';
      const parentNode = ctx.fs.getNode(parentAbs) as FsNode;
      rows.push({
        perms: 'drwxr-xr-x',
        sizeStr: human ? formatBytes(ctx.fs.sizeOf(parentNode)) : String(ctx.fs.sizeOf(parentNode)),
        dateStr: formatLsDate(parentNode.modified),
        span: { text: '../', tone: 'dir', bold: true, command: 'cd .. && ls' },
      });
    }
    for (const entry of entries) {
      const bytes = ctx.fs.sizeOf(entry.node);
      rows.push({
        perms: entry.node.type === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--',
        sizeStr: human ? formatBytes(bytes) : String(bytes),
        dateStr: formatLsDate(entry.node.modified),
        span: entrySpan(entry, typed === '.' ? '' : typed),
      });
    }
    const maxSize = Math.max(4, ...rows.map((r) => r.sizeStr.length));
    ctx.out.line(span(`total ${rows.length}`, 'muted'));
    for (const r of rows) {
      ctx.out.line(
        span(r.perms, 'muted'),
        '  ',
        span(ctx.shell.user, 'muted'),
        '  ',
        span(padStart(r.sizeStr, maxSize), 'number'),
        '  ',
        span(r.dateStr, 'muted'),
        '  ',
        r.span,
      );
    }
    return;
  }

  if (entries.length === 0) {
    if (!ctx.captured) ctx.out.line(span('(empty directory)', 'muted'));
    return;
  }

  if (ctx.captured) {
    for (const entry of entries) ctx.out.print(entry.name);
    return;
  }

  const maxLen = Math.max(...entries.map((e) => e.name.length + (e.node.type === 'dir' ? 1 : 0))) + 2;
  const cols = Math.max(1, Math.min(4, Math.floor(72 / Math.max(12, maxLen))));
  for (let i = 0; i < entries.length; i += cols) {
    const chunk = entries.slice(i, i + cols);
    const parts: Span[] = [];
    chunk.forEach((entry, idx) => {
      const s = entrySpan(entry, typed === '.' ? '' : typed);
      parts.push(s);
      if (idx < chunk.length - 1) {
        parts.push(span(' '.repeat(Math.max(2, maxLen - s.text.length))));
      }
    });
    ctx.out.line(...parts);
  }
}

export const ls: CommandSpec = {
  name: 'ls',
  aliases: ['dir'],
  category: 'files',
  summary: 'List files and directories',
  usage: 'ls [-a] [-l] [-h] [-r] [-t] [-S] [path...]',
  details: [
    '-a  include hidden entries starting with .',
    '-l  long listing with permissions, size and timestamp',
    '-h  human-readable file sizes (with -l)',
    '-t  sort by modification time (newest first)',
    '-S  sort by size (largest first)',
    '-r  reverse sort order',
  ],
  examples: ['ls', 'ls -la', 'ls -lh documents', 'ls /etc'],
  completion: 'path',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, {
      boolean: {
        a: 'all',
        all: 'all',
        l: 'long',
        long: 'long',
        h: 'human',
        'human-readable': 'human',
        r: 'reverse',
        reverse: 'reverse',
        t: 'time',
        S: 'size',
      },
    });
    const targets = positional.length > 0 ? positional : ['.'];
    const multi = targets.length > 1;
    let code = 0;
    targets.forEach((typed, idx) => {
      const abs = ctx.resolve(typed);
      const node = ctx.fs.getNode(abs);
      if (!node) {
        ctx.out.error(`ls: cannot access '${typed}': No such file or directory`);
        code = 1;
        return;
      }
      if (idx > 0) ctx.out.line();
      if (node.type === 'file') {
        if (flags.has('long')) {
          const bytes = ctx.fs.sizeOf(node);
          const sz = flags.has('human') ? formatBytes(bytes) : String(bytes);
          ctx.out.line(
            span('-rw-r--r--', 'muted'),
            '  ',
            span(ctx.shell.user, 'muted'),
            '  ',
            span(padStart(sz, 6), 'number'),
            '  ',
            span(formatLsDate(node.modified), 'muted'),
            '  ',
            { text: typed, tone: 'file', command: `cat ${typed}` },
          );
        } else {
          ctx.out.line({ text: typed, tone: 'file', command: `cat ${typed}` });
        }
        return;
      }
      listDirectory(ctx, abs, typed, flags, multi);
    });
    return code;
  },
};

export const pwd: CommandSpec = {
  name: 'pwd',
  category: 'files',
  summary: 'Print the current virtual working directory',
  usage: 'pwd',
  examples: ['pwd'],
  completion: 'none',
  run(ctx) {
    ctx.out.print(ctx.cwd);
  },
};

export const cd: CommandSpec = {
  name: 'cd',
  category: 'files',
  summary: 'Change the virtual working directory (supports .., ~, -)',
  usage: 'cd [directory]',
  details: ['With no arguments, jumps to ~ (/home/fox).', 'Use `cd -` to toggle back to the previous directory.'],
  examples: ['cd documents', 'cd ..', 'cd ~', 'cd -', 'cd /etc/mozkit'],
  completion: 'dir',
  run(ctx) {
    const target = ctx.args[0];
    if (!target || target === '~') {
      ctx.shell.setCwd(ctx.shell.home);
      return;
    }
    if (target === '-') {
      const prev = ctx.shell.oldCwd;
      if (!ctx.fs.isDir(prev)) throw new UsageError(`previous directory '${prev}' no longer exists`);
      ctx.shell.setCwd(prev);
      ctx.out.print(prettyPath(prev, ctx.shell.home), 'muted');
      return;
    }
    const abs = ctx.resolve(target);
    const stat = ctx.fs.stat(abs);
    if (stat.type !== 'dir') {
      ctx.out.error(`cd: ${target}: Not a directory`);
      return 1;
    }
    ctx.shell.setCwd(abs);
  },
};

export const mkdir: CommandSpec = {
  name: 'mkdir',
  category: 'files',
  summary: 'Create virtual directories (supports -p)',
  usage: 'mkdir [-p] <dir> [dir...]',
  details: ['-p  create parent directories as needed and ignore existing ones'],
  examples: ['mkdir notes', 'mkdir -p projects/demo/src'],
  completion: 'dir',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, { boolean: { p: 'parents', parents: 'parents' } });
    if (positional.length === 0) throw new UsageError('missing directory operand');
    let code = 0;
    let changed = false;
    for (const target of positional) {
      try {
        ctx.fs.mkdir(ctx.resolve(target), { parents: flags.has('parents') });
        changed = true;
      } catch (err) {
        ctx.out.error(`mkdir: cannot create directory '${target}': ${err instanceof Error ? err.message : String(err)}`);
        code = 1;
      }
    }
    if (changed) ctx.shell.notifyFsChanged();
    return code;
  },
};

export const touch: CommandSpec = {
  name: 'touch',
  category: 'files',
  summary: 'Create empty virtual files or update their timestamps',
  usage: 'touch <file> [file...]',
  examples: ['touch hello.txt', 'touch a.txt b.txt'],
  completion: 'path',
  run(ctx) {
    const { positional } = parseFlags(ctx.args);
    if (positional.length === 0) throw new UsageError('missing file operand');
    let code = 0;
    let changed = false;
    for (const target of positional) {
      try {
        ctx.fs.touch(ctx.resolve(target));
        changed = true;
      } catch (err) {
        ctx.out.error(`touch: cannot touch '${target}': ${err instanceof Error ? err.message : String(err)}`);
        code = 1;
      }
    }
    if (changed) ctx.shell.notifyFsChanged();
    return code;
  },
};

export const cat: CommandSpec = {
  name: 'cat',
  aliases: ['type'],
  category: 'files',
  summary: 'Display virtual file contents with syntax highlighting',
  usage: 'cat [-n] <file...>',
  details: ['-n  number all output lines', 'Reads piped stdin when called with no file arguments.'],
  examples: ['cat README.md', 'cat -n documents/notes.txt', 'cat /etc/os-release'],
  completion: 'path',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, { boolean: { n: 'number', number: 'number' } });
    const numbered = flags.has('number');

    const emitContent = (content: string, path: string) => {
      if (ctx.captured) {
        if (!numbered) {
          const clean = content.endsWith('\n') ? content.slice(0, -1) : content;
          ctx.out.print(clean);
          return;
        }
        const rows = content.replace(/\r\n?/g, '\n').split('\n');
        if (rows[rows.length - 1] === '') rows.pop();
        rows.forEach((row, i) => ctx.out.print(`${padStart(String(i + 1), 4)}  ${row}`));
        return;
      }
      if (content === '') {
        ctx.out.line(span('(empty file)', 'muted'));
        return;
      }
      const lines = highlight(content, path);
      if (!numbered) {
        ctx.out.lines(lines);
        return;
      }
      const width = Math.max(3, String(lines.length).length);
      lines.forEach((l, i) => {
        ctx.out.line(span(`${padStart(String(i + 1), width)} │ `, 'muted'), ...l);
      });
    };

    if (positional.length === 0) {
      if (ctx.stdin !== null) {
        emitContent(ctx.stdin, 'stdin.txt');
        return;
      }
      throw new UsageError('missing file operand');
    }

    let code = 0;
    for (const target of positional) {
      try {
        const abs = ctx.resolve(target);
        const content = ctx.fs.readFile(abs);
        emitContent(content, abs);
      } catch (err) {
        ctx.out.error(`cat: ${target}: ${err instanceof Error ? err.message : String(err)}`);
        code = 1;
      }
    }
    return code;
  },
};

export const rm: CommandSpec = {
  name: 'rm',
  aliases: ['del'],
  category: 'files',
  summary: 'Delete virtual files (use -r for directories)',
  usage: 'rm [-r] [-f] <path...>',
  details: [
    '-r, -R  remove directories and their contents recursively',
    '-f      ignore nonexistent files',
    'Safety guard: refuses to delete / or your current working directory.',
  ],
  examples: ['rm draft.txt', 'rm -r old-folder'],
  completion: 'path',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, {
      boolean: { r: 'recursive', R: 'recursive', recursive: 'recursive', f: 'force', force: 'force' },
    });
    if (positional.length === 0) throw new UsageError('missing operand');
    const recursive = flags.has('recursive');
    const force = flags.has('force');
    let code = 0;
    let changed = false;

    for (const target of positional) {
      const abs = ctx.resolve(target);
      if (abs === '/') {
        ctx.out.error("rm: refusing to remove '/' — nice try, sneaky fox");
        code = 1;
        continue;
      }
      if (isWithin(ctx.cwd, abs)) {
        ctx.out.error(`rm: refusing to remove '${target}' while inside it (cd out first)`);
        code = 1;
        continue;
      }
      if (!ctx.fs.exists(abs)) {
        if (!force) {
          ctx.out.error(`rm: cannot remove '${target}': No such file or directory`);
          code = 1;
        }
        continue;
      }
      try {
        ctx.fs.remove(abs, { recursive });
        changed = true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        ctx.out.error(`rm: cannot remove '${target}': ${msg}${msg === 'Is a directory' ? ' (use -r)' : ''}`);
        code = 1;
      }
    }
    if (changed) ctx.shell.notifyFsChanged();
    return code;
  },
};

export const rmdir: CommandSpec = {
  name: 'rmdir',
  category: 'files',
  summary: 'Remove empty virtual directories',
  usage: 'rmdir <dir> [dir...]',
  examples: ['rmdir empty-folder'],
  completion: 'dir',
  run(ctx) {
    const { positional } = parseFlags(ctx.args);
    if (positional.length === 0) throw new UsageError('missing directory operand');
    let code = 0;
    let changed = false;
    for (const target of positional) {
      const abs = ctx.resolve(target);
      if (isWithin(ctx.cwd, abs)) {
        ctx.out.error(`rmdir: refusing to remove '${target}' while inside it`);
        code = 1;
        continue;
      }
      try {
        ctx.fs.rmdir(abs);
        changed = true;
      } catch (err) {
        ctx.out.error(`rmdir: failed to remove '${target}': ${err instanceof Error ? err.message : String(err)}`);
        code = 1;
      }
    }
    if (changed) ctx.shell.notifyFsChanged();
    return code;
  },
};

export const cp: CommandSpec = {
  name: 'cp',
  aliases: ['copy'],
  category: 'files',
  summary: 'Copy virtual files or directories (-r)',
  usage: 'cp [-r] <source...> <destination>',
  examples: ['cp README.md README.bak', 'cp -r documents documents-backup'],
  completion: 'path',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, {
      boolean: { r: 'recursive', R: 'recursive', recursive: 'recursive' },
    });
    if (positional.length < 2) throw new UsageError('expected <source> and <destination>');
    const destTyped = positional[positional.length - 1] as string;
    const sources = positional.slice(0, -1);
    const destAbs = ctx.resolve(destTyped);
    if (sources.length > 1 && !ctx.fs.isDir(destAbs)) {
      throw new UsageError(`target '${destTyped}' is not a directory`);
    }
    let code = 0;
    let changed = false;
    for (const src of sources) {
      try {
        ctx.fs.copy(ctx.resolve(src), destAbs, { recursive: flags.has('recursive') });
        changed = true;
      } catch (err) {
        ctx.out.error(`cp: cannot copy '${src}': ${err instanceof Error ? err.message : String(err)}`);
        code = 1;
      }
    }
    if (changed) ctx.shell.notifyFsChanged();
    return code;
  },
};

export const mv: CommandSpec = {
  name: 'mv',
  aliases: ['move', 'ren'],
  category: 'files',
  summary: 'Move or rename virtual files and directories',
  usage: 'mv <source...> <destination>',
  examples: ['mv draft.txt final.txt', 'mv notes.txt documents/'],
  completion: 'path',
  run(ctx) {
    const { positional } = parseFlags(ctx.args);
    if (positional.length < 2) throw new UsageError('expected <source> and <destination>');
    const destTyped = positional[positional.length - 1] as string;
    const sources = positional.slice(0, -1);
    const destAbs = ctx.resolve(destTyped);
    if (sources.length > 1 && !ctx.fs.isDir(destAbs)) {
      throw new UsageError(`target '${destTyped}' is not a directory`);
    }
    let code = 0;
    let changed = false;
    for (const src of sources) {
      const srcAbs = ctx.resolve(src);
      if (isWithin(ctx.cwd, srcAbs)) {
        ctx.out.error(`mv: refusing to move '${src}' while inside it`);
        code = 1;
        continue;
      }
      try {
        ctx.fs.move(srcAbs, destAbs);
        changed = true;
      } catch (err) {
        ctx.out.error(`mv: cannot move '${src}': ${err instanceof Error ? err.message : String(err)}`);
        code = 1;
      }
    }
    if (changed) ctx.shell.notifyFsChanged();
    return code;
  },
};

export const tree: CommandSpec = {
  name: 'tree',
  category: 'files',
  summary: 'Display a directory tree',
  usage: 'tree [-a] [-L depth] [path]',
  details: ['-a         include hidden files', '-L depth   limit recursion depth'],
  examples: ['tree', 'tree -a', 'tree -L 2 /'],
  completion: 'dir',
  run(ctx) {
    const { flags, options, positional } = parseFlags(ctx.args, {
      boolean: { a: 'all', all: 'all' },
      string: { L: 'depth', depth: 'depth' },
    });
    let maxDepth = Infinity;
    if (options.depth !== undefined) {
      const parsed = Number(options.depth);
      if (!Number.isInteger(parsed) || parsed < 1) throw new UsageError(`invalid depth '${options.depth}'`);
      maxDepth = parsed;
    }
    const showAll = flags.has('all');
    const target = positional[0] ?? '.';
    const rootAbs = ctx.resolve(target);
    const rootNode = ctx.fs.stat(rootAbs);
    if (rootNode.type !== 'dir') {
      ctx.out.error(`tree: ${target}: Not a directory`);
      return 1;
    }

    let dirCount = 0;
    let fileCount = 0;
    ctx.out.line(span(target === '.' ? prettyPath(rootAbs, ctx.shell.home) : target, 'dir', { bold: true }));

    const render = (abs: string, prefix: string, depth: number) => {
      if (depth > maxDepth) return;
      let entries = ctx.fs.readdir(abs);
      if (!showAll) entries = entries.filter((e) => !e.name.startsWith('.'));
      entries.forEach((entry, index) => {
        const last = index === entries.length - 1;
        const branch = last ? '└── ' : '├── ';
        const isDir = entry.node.type === 'dir';
        if (isDir) dirCount++;
        else fileCount++;
        ctx.out.line(
          span(prefix + branch, 'muted'),
          {
            text: isDir ? `${entry.name}/` : entry.name,
            tone: isDir ? 'dir' : entry.name.startsWith('.') ? 'muted' : 'file',
            bold: isDir,
            command: isDir ? `cd ${entry.path} && ls` : `cat ${entry.path}`,
          },
        );
        if (isDir) render(entry.path, prefix + (last ? '    ' : '│   '), depth + 1);
      });
    };

    render(rootAbs, '', 1);
    ctx.out.line();
    ctx.out.line(
      span(`${dirCount} ${dirCount === 1 ? 'directory' : 'directories'}, ${fileCount} ${fileCount === 1 ? 'file' : 'files'}`, 'muted'),
    );
  },
};

export const stat: CommandSpec = {
  name: 'stat',
  category: 'files',
  summary: 'Show metadata for a virtual file or directory',
  usage: 'stat <path>',
  examples: ['stat README.md', 'stat documents'],
  completion: 'path',
  run(ctx) {
    if (ctx.args.length === 0) throw new UsageError('missing file operand');
    const info = ctx.fs.stat(ctx.resolve(ctx.args[0] as string));
    const rows: Array<[string, string]> = [
      ['Path', info.path],
      ['Type', info.type === 'dir' ? 'directory' : 'regular virtual file'],
      ['Size', `${info.size} bytes (${formatBytes(info.size)})`],
      ...(info.type === 'dir' ? [['Entries', String(info.childCount)] as [string, string]] : []),
      ['Created', formatDateTime(info.created)],
      ['Modified', formatDateTime(info.modified)],
    ];
    for (const [label, value] of rows) {
      ctx.out.line(span(pad(`${label}:`, 11), 'muted'), span(value));
    }
  },
};

export const find: CommandSpec = {
  name: 'find',
  category: 'files',
  summary: 'Search for virtual files by name or type',
  usage: 'find [path] [-name pattern] [-type f|d]',
  examples: ['find', 'find . -name "*.md"', 'find /etc -type f'],
  completion: 'path',
  run(ctx) {
    const { options, positional } = parseFlags(ctx.args, {
      string: { name: 'name', type: 'type', n: 'name', t: 'type' },
    });
    // Support single-dash `-name` and `-type` (standard POSIX find syntax)
    let start = '.';
    let namePattern = options.name;
    let typeFilter = options.type;
    for (let i = 0; i < positional.length; i++) {
      const token = positional[i] as string;
      if (i === 0 && !token.startsWith('-')) start = token;
    }
    // Re-scan raw args for single-dash `-name` / `-type`
    for (let i = 0; i < ctx.args.length; i++) {
      if (ctx.args[i] === '-name' && ctx.args[i + 1]) namePattern = ctx.args[++i];
      else if (ctx.args[i] === '-type' && ctx.args[i + 1]) typeFilter = ctx.args[++i];
    }
    if (typeFilter && typeFilter !== 'f' && typeFilter !== 'd') {
      throw new UsageError(`-type must be 'f' or 'd'`);
    }
    const abs = ctx.resolve(start);
    const matcher = namePattern
      ? new RegExp('^' + namePattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i')
      : null;

    let count = 0;
    ctx.fs.walk(abs, (entryPath, node) => {
      if (typeFilter === 'f' && node.type !== 'file') return;
      if (typeFilter === 'd' && node.type !== 'dir') return;
      const base = basename(entryPath);
      if (matcher && !matcher.test(base)) return;
      count++;
      const display = prettyPath(entryPath, ctx.shell.home);
      if (ctx.captured) ctx.out.print(display);
      else ctx.out.line(cmd(node.type === 'dir' ? `cd ${entryPath}` : `cat ${entryPath}`, display));
    });
    if (count === 0 && !ctx.captured) ctx.out.print('No matching files found.', 'muted');
  },
};

export const fileCommands: CommandSpec[] = [ls, pwd, cd, mkdir, touch, cat, rm, rmdir, cp, mv, tree, stat, find];
