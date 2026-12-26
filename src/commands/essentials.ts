import { parseFlags, UsageError } from '../core/flags';
import { formatDateTime, formatDuration, pad } from '../core/format';
import { cmd, line, span } from '../core/output';
import { CATEGORY_LABELS, CATEGORY_ORDER, type CommandContext, type CommandSpec } from '../core/registry';
import { suggest } from '../core/suggest';
import type { Span } from '../core/types';
import { APP_CODENAME, APP_NAME, APP_TAGLINE, APP_VERSION, BUILD_DATE } from '../version';


function showCommandHelp(ctx: CommandContext, spec: CommandSpec): void {
  const { out } = ctx;
  out.line(span(spec.name, 'accent', { bold: true }), span(` — ${spec.summary}`));
  if (spec.aliases?.length) out.line(span('aliases: ', 'muted'), span(spec.aliases.join(', ')));
  out.line();
  out.line(span('USAGE', 'muted', { bold: true }));
  out.line('  ', span(spec.usage, 'string'));
  if (spec.details?.length) {
    out.line();
    out.line(span('DETAILS', 'muted', { bold: true }));
    for (const d of spec.details) out.line('  ', d);
  }
  if (spec.examples?.length) {
    out.line();
    out.line(span('EXAMPLES', 'muted', { bold: true }));
    for (const ex of spec.examples) out.line('  ', span('$ ', 'muted'), cmd(ex));
  }
}

export const help: CommandSpec = {
  name: 'help',
  aliases: ['man', '?'],
  category: 'essentials',
  summary: 'List commands or show detailed help for one command',
  usage: 'help [command]',
  examples: ['help', 'help ls', 'help download'],
  completion: 'command',
  run(ctx) {
    const { positional } = parseFlags(ctx.args, { boolean: { a: 'all', all: 'all' } });
    const registry = ctx.shell.registry;
    const topic = positional[0];
    if (topic) {
      const spec = registry.get(topic);
      if (!spec) {
        const ideas = suggest(topic, registry.names());
        throw new UsageError(`no help topic for '${topic}'${ideas.length ? ` — did you mean ${ideas.join(', ')}?` : ''}`);
      }
      showCommandHelp(ctx, spec);
      return;
    }
    const commands = registry.list();
    const { out } = ctx;
    out.line(span(`${APP_NAME} ${APP_VERSION}`, 'accent', { bold: true }), span(` — ${commands.length} commands. `, 'muted'), span('Click a command or type '), cmd('help <command>', 'help <command>'), span(' for details.', 'default'));
    const width = Math.max(...commands.map((c) => c.name.length)) + 2;
    for (const category of CATEGORY_ORDER) {
      const inCategory = commands.filter((c) => c.category === category);
      if (inCategory.length === 0) continue;
      out.line();
      out.line(span(CATEGORY_LABELS[category].toUpperCase(), 'muted', { bold: true }));
      for (const c of inCategory) {
        out.line('  ', { text: c.name, tone: 'accent', command: `help ${c.name}` }, ' '.repeat(Math.max(1, width - c.name.length)), span(c.summary));
      }
    }
    out.line();
    out.line(span('Tips: ', 'muted'), span('Tab', 'keyword'), span(' autocompletes · ', 'muted'), span('↑/↓', 'keyword'), span(' history · ', 'muted'), span('Ctrl+C', 'keyword'), span(' cancels · pipes ', 'muted'), span('|', 'keyword'), span(' and redirects ', 'muted'), span('> >> <', 'keyword'), span(' work too.', 'muted'));
    out.line(span('      ', 'muted'), span('Ctrl+R', 'keyword'), span(' searches history · set variables with ', 'muted'), span('NAME=value', 'keyword'), span(' and read them as ', 'muted'), span('$NAME', 'keyword'), span('.', 'muted'));
  },
};

export const clear: CommandSpec = {
  name: 'clear',
  aliases: ['cls'],
  category: 'essentials',
  summary: 'Clear the screen (history is kept)',
  usage: 'clear',
  examples: ['clear'],
  completion: 'none',
  run(ctx) {
    ctx.shell.host.clear();
  },
};

export const history: CommandSpec = {
  name: 'history',
  category: 'essentials',
  summary: 'Show previously entered commands with indexes',
  usage: 'history [-c] [count]',
  details: ['-c clears the saved history.', 'Re-run entries with !n (e.g. !3) or !! for the last command.'],
  examples: ['history', 'history 5', '!!'],
  completion: 'none',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, { boolean: { c: 'clear', clear: 'clear' } });
    if (flags.has('clear')) {
      ctx.shell.clearHistory();
      ctx.out.print('History cleared.', 'success');
      return;
    }
    const entries = ctx.shell.history;
    let start = 0;
    if (positional[0] !== undefined) {
      const n = Number(positional[0]);
      if (!Number.isInteger(n) || n < 0) throw new UsageError(`numeric argument required: '${positional[0]}'`);
      start = Math.max(0, entries.length - n);
    }
    const width = String(entries.length).length;
    for (let i = start; i < entries.length; i++) {
      const entry = entries[i] as string;
      ctx.out.line(span(String(i + 1).padStart(width + 2), 'muted'), '  ', { text: entry, command: entry });
    }
  },
};

function interpretEscapes(text: string): string {
  return text.replace(/\\(n|t|\\|e|a)/g, (_m, c: string) => ({ n: '\n', t: '\t', '\\': '\\', e: '', a: '' })[c] ?? c);
}

export const echo: CommandSpec = {
  name: 'echo',
  category: 'essentials',
  summary: 'Print text (supports "quoted strings", $VARS and -e escapes)',
  usage: 'echo [-n] [-e] [text...]',
  examples: ['echo "Hello, fox!"', "echo 'single $quotes stay literal'", 'echo $USER lives in $HOME', 'echo "note" > note.txt'],
  completion: 'none',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, { boolean: { n: 'n', e: 'e' }, stopAtPositional: true });
    let text = positional.join(' ');
    if (flags.has('e')) text = interpretEscapes(text);
    ctx.out.print(text);
  },
};

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function strftime(format: string, date: Date, utc = false): string {
  const get = {
    Y: utc ? date.getUTCFullYear() : date.getFullYear(),
    m: (utc ? date.getUTCMonth() : date.getMonth()) + 1,
    d: utc ? date.getUTCDate() : date.getDate(),
    H: utc ? date.getUTCHours() : date.getHours(),
    M: utc ? date.getUTCMinutes() : date.getMinutes(),
    S: utc ? date.getUTCSeconds() : date.getSeconds(),
    w: utc ? date.getUTCDay() : date.getDay(),
  };
  const two = (n: number) => String(n).padStart(2, '0');
  const offsetMin = utc ? 0 : -date.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const tz = `${sign}${two(Math.floor(Math.abs(offsetMin) / 60))}${two(Math.abs(offsetMin) % 60)}`;
  return format.replace(/%([YmdHMSAaBbjsZzpI%])/g, (_m, c: string) => {
    switch (c) {
      case 'Y': return String(get.Y);
      case 'm': return two(get.m);
      case 'd': return two(get.d);
      case 'H': return two(get.H);
      case 'I': return two(get.H % 12 || 12);
      case 'p': return get.H < 12 ? 'AM' : 'PM';
      case 'M': return two(get.M);
      case 'S': return two(get.S);
      case 'A': return DAY_NAMES[get.w] ?? '';
      case 'a': return (DAY_NAMES[get.w] ?? '').slice(0, 3);
      case 'B': return MONTH_NAMES[get.m - 1] ?? '';
      case 'b': return (MONTH_NAMES[get.m - 1] ?? '').slice(0, 3);
      case 'j': {
        const start = Date.UTC(get.Y, 0, 1);
        const today = Date.UTC(get.Y, get.m - 1, get.d);
        return String(Math.floor((today - start) / 86400000) + 1).padStart(3, '0');
      }
      case 's': return String(Math.floor(date.getTime() / 1000));
      case 'Z': return utc ? 'UTC' : Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'local';
      case 'z': return tz;
      case '%': return '%';
      default: return c;
    }
  });
}

export const date: CommandSpec = {
  name: 'date',
  category: 'essentials',
  summary: 'Display the current date and time',
  usage: 'date [-u] [--iso] [+FORMAT]',
  details: ['FORMAT supports %Y %m %d %H %M %S %I %p %A %a %B %b %j %s %Z %z %%.'],
  examples: ['date', 'date -u', 'date --iso', 'date "+%A, %d %B %Y"'],
  completion: 'none',
  run(ctx) {
    const { flags, positional } = parseFlags(ctx.args, { boolean: { u: 'utc', utc: 'utc', iso: 'iso', I: 'iso' } });
    const now = new Date(ctx.now());
    const utc = flags.has('utc');
    if (flags.has('iso')) {
      ctx.out.print(utc ? now.toISOString() : strftime('%Y-%m-%dT%H:%M:%S%z', now));
      return;
    }
    const format = positional.find((p) => p.startsWith('+'));
    if (positional.length > 0 && !format) throw new UsageError(`invalid date format '${positional[0]}' (formats start with '+')`);
    ctx.out.print(strftime(format ? format.slice(1) : '%a %d %b %Y %H:%M:%S %Z', now, utc));
  },
};

export const whoami: CommandSpec = {
  name: 'whoami',
  category: 'system',
  summary: 'Show the virtual FOXTERM user identity',
  usage: 'whoami',
  completion: 'none',
  run(ctx) {
    ctx.out.print(ctx.shell.user);
    if (!ctx.captured) {
      ctx.out.line(span(`uid=1000(${ctx.shell.user}) gid=1000(${ctx.shell.user}) groups=1000(${ctx.shell.user}),27(skulk),42(developers)`, 'muted'));
      ctx.out.line(span('A curious virtual fox. Home: ', 'muted'), { text: '~', tone: 'dir', command: 'cd ~' }, span(' · Shell: /bin/foxsh', 'muted'));
    }
  },
};

export const uname: CommandSpec = {
  name: 'uname',
  category: 'system',
  summary: 'Show simulated FOXTERM system information',
  usage: 'uname [-a|-s|-n|-r|-v|-m|-o]',
  examples: ['uname', 'uname -a', 'uname -sr'],
  completion: 'none',
  run(ctx) {
    const { flags } = parseFlags(ctx.args, {
      boolean: { a: 'all', all: 'all', s: 's', n: 'n', r: 'r', v: 'v', m: 'm', o: 'o' },
    });
    const fields: Array<[string, string]> = [
      ['s', 'FoxOS'],
      ['n', ctx.shell.hostname],
      ['r', `${APP_VERSION}-${APP_CODENAME.toLowerCase()}`],
      ['v', `#1 SMP PREEMPT_VIRTUAL ${BUILD_DATE}`],
      ['m', 'wasm-vulpine'],
      ['o', 'Browser/Sandbox'],
    ];
    const selected = flags.has('all') ? fields : fields.filter(([k]) => flags.has(k));
    ctx.out.print((selected.length ? selected : fields.slice(0, 1)).map(([, v]) => v).join(' '));
  },
};

export const uptime: CommandSpec = {
  name: 'uptime',
  category: 'system',
  summary: 'Display simulated session uptime',
  usage: 'uptime [-p]',
  examples: ['uptime', 'uptime -p'],
  completion: 'none',
  run(ctx) {
    const { flags } = parseFlags(ctx.args, { boolean: { p: 'pretty', pretty: 'pretty' } });
    const elapsed = ctx.now() - ctx.shell.startedAt;
    if (flags.has('pretty')) {
      ctx.out.print(`up ${formatDuration(elapsed)}`);
      return;
    }
    const clock = strftime('%H:%M:%S', new Date(ctx.now()));
    const commands = ctx.shell.stats.commandsRun;
    const load = [0.42 + (commands % 7) / 20, 0.21 + (commands % 5) / 30, 0.07 + (commands % 3) / 50].map((n) => n.toFixed(2));
    ctx.out.print(` ${clock} up ${formatDuration(elapsed)},  1 fox,  load average: ${load.join(', ')}`);
  },
};

export const version: CommandSpec = {
  name: 'version',
  aliases: ['ver'],
  category: 'system',
  summary: 'Display the FOXTERM version',
  usage: 'version',
  completion: 'none',
  run(ctx) {
    ctx.out.line(span(`${APP_NAME} v${APP_VERSION}`, 'accent', { bold: true }), span(` (${APP_CODENAME}) — ${APP_TAGLINE}`));
    if (!ctx.captured) {
      ctx.out.line(span(`foxsh 1.0 · ${ctx.shell.registry.size} commands · built ${BUILD_DATE} with React, TypeScript, Vite, Tailwind CSS, Framer Motion & Zustand`, 'muted'));
    }
  },
};

export const exit: CommandSpec = {
  name: 'exit',
  aliases: ['logout', 'quit'],
  category: 'essentials',
  summary: 'End the session and return to the welcome screen',
  usage: 'exit',
  completion: 'none',
  async run(ctx) {
    const elapsed = formatDuration(ctx.now() - ctx.shell.startedAt);
    ctx.out.line(span('Session ended. ', 'accent', { bold: true }), span(`${ctx.shell.stats.commandsRun} commands in ${elapsed}. Your files are saved — see you soon, fox! 🦊`));
    await ctx.sleep(700);
    ctx.ui.endSession();
  },
};

export const theme: CommandSpec = {
  name: 'theme',
  category: 'system',
  summary: 'List or switch terminal themes',
  usage: 'theme [name | toggle | next]',
  examples: ['theme', 'theme daylight', 'theme toggle', 'theme mozkit'],
  completion: ['ember', 'daylight', 'midnight', 'forest', 'mozkit', 'toggle', 'next'],
  run(ctx) {
    const themes = ctx.ui.listThemes();
    const current = ctx.ui.getTheme();
    const arg = ctx.args[0];
    if (!arg) {
      ctx.out.line(span('Available themes ', 'muted'), span('(click to apply)', 'muted'));
      for (const t of themes) {
        const active = t.id === current;
        ctx.out.line(span(active ? ' ● ' : ' ○ ', active ? 'accent' : 'muted'), { text: pad(t.id, 10), tone: active ? 'accent' : 'default', command: `theme ${t.id}`, bold: active }, span(`${pad(t.mode, 6)} ${t.description}`, 'muted'));
      }
      return;
    }
    let target = arg.toLowerCase();
    if (target === 'toggle') {
      const mode = themes.find((t) => t.id === current)?.mode;
      target = mode === 'light' ? 'ember' : 'daylight';
    } else if (target === 'next') {
      const idx = themes.findIndex((t) => t.id === current);
      target = themes[(idx + 1) % themes.length]?.id ?? 'ember';
    }
    if (!ctx.ui.setTheme(target)) {
      const ideas = suggest(target, themes.map((t) => t.id));
      throw new UsageError(`unknown theme '${arg}'${ideas.length ? ` — did you mean ${ideas.join(', ')}?` : ''}`);
    }
    const info = themes.find((t) => t.id === target);
    ctx.out.line(span('✓ ', 'success'), 'Theme set to ', span(info?.name ?? target, 'accent', { bold: true }), span(` (${info?.mode ?? ''})`, 'muted'));
  },
};

export const alias: CommandSpec = {
  name: 'alias',
  category: 'shell',
  summary: 'List or define command aliases',
  usage: "alias [name='command ...']",
  examples: ['alias', "alias gs='git status'", "alias docs='cd ~/documents && ls'"],
  completion: 'none',
  run(ctx) {
    if (ctx.args.length === 0) {
      const entries = Object.entries(ctx.shell.aliases).sort(([a], [b]) => a.localeCompare(b));
      if (entries.length === 0) ctx.out.print('No aliases defined.', 'muted');
      for (const [name, value] of entries) ctx.out.line(span('alias ', 'muted'), span(name, 'accent'), `='${value}'`);
      return;
    }
    for (const arg of ctx.args) {
      const eq = arg.indexOf('=');
      if (eq === -1) {
        const value = ctx.shell.aliases[arg];
        if (value === undefined) throw new UsageError(`${arg}: not found`);
        ctx.out.line(span('alias ', 'muted'), span(arg, 'accent'), `='${value}'`);
        continue;
      }
      const name = arg.slice(0, eq);
      const value = arg.slice(eq + 1);
      if (!/^[A-Za-z0-9_.-]+$/.test(name)) throw new UsageError(`invalid alias name '${name}'`);
      if (value.trim() === '') throw new UsageError('alias value cannot be empty');
      ctx.shell.setAlias(name, value);
      ctx.out.line(span('✓ ', 'success'), 'alias ', span(name, 'accent'), ` → ${value}`);
    }
  },
};

export const unalias: CommandSpec = {
  name: 'unalias',
  category: 'shell',
  summary: 'Remove a command alias',
  usage: 'unalias <name>',
  examples: ['unalias ll'],
  completion: 'none',
  run(ctx) {
    if (ctx.args.length === 0) throw new UsageError('missing alias name');
    for (const name of ctx.args) {
      if (!(name in ctx.shell.aliases)) throw new UsageError(`${name}: not found`);
      ctx.shell.setAlias(name, null);
    }
  },
};

export const env: CommandSpec = {
  name: 'env',
  aliases: ['printenv'],
  category: 'shell',
  summary: 'Print virtual environment variables',
  usage: 'env',
  completion: 'none',
  run(ctx) {
    for (const [k, v] of Object.entries(ctx.shell.env)) {
      if (k === '?') continue;
      ctx.out.line(span(k, 'info'), '=', span(v, 'string'));
    }
  },
};

export const fontsize: CommandSpec = {
  name: 'fontsize',
  category: 'system',
  summary: 'Show or change the terminal font size (11–24px)',
  usage: 'fontsize [px | + | -]',
  examples: ['fontsize', 'fontsize 16', 'fontsize +'],
  completion: ['+', '-', '12', '14', '16', '18', '20'],
  run(ctx) {
    const current = ctx.ui.getFontSize();
    const arg = ctx.args[0];
    if (!arg) {
      ctx.out.print(`Font size: ${current}px`);
      return;
    }
    let next = arg === '+' ? current + 1 : arg === '-' ? current - 1 : Number(arg);
    if (!Number.isFinite(next)) throw new UsageError(`invalid size '${arg}'`);
    next = Math.round(next);
    if (next < 11 || next > 24) throw new UsageError('font size must be between 11 and 24');
    ctx.ui.setFontSize(next);
    ctx.out.line(span('✓ ', 'success'), `Font size set to ${next}px`);
  },
};

export const shortcuts: CommandSpec = {
  name: 'shortcuts',
  aliases: ['keys'],
  category: 'essentials',
  summary: 'List keyboard shortcuts',
  usage: 'shortcuts',
  completion: 'none',
  run(ctx) {
    const rows: Array<[string, string]> = [
      ['Enter', 'Run command'],
      ['Tab', 'Autocomplete commands and paths'],
      ['→ / End', 'Accept the inline history suggestion'],
      ['↑ / ↓', 'Browse command history'],
      ['Ctrl+R', 'Search history (again for older matches)'],
      ['Ctrl+A / Ctrl+E', 'Jump to start / end of line'],
      ['Ctrl+C', 'Cancel running command / clear the line'],
      ['Ctrl+L', 'Clear the screen'],
      ['Ctrl+U', 'Delete to start of line'],
      ['Ctrl+B', 'Toggle the sidebar'],
      ['Alt+= / Alt+-', 'Increase / decrease font size'],
      ['Esc', 'Stop the guided demo / close dialogs'],
      ['F1', 'Open the shortcuts dialog'],
    ];
    for (const [key, desc] of rows) ctx.out.line('  ', span(pad(key, 16), 'keyword'), span(desc));
  },
};

export const sidebar: CommandSpec = {
  name: 'sidebar',
  category: 'system',
  summary: 'Open or close the sidebar',
  usage: 'sidebar [open|close|toggle]',
  completion: ['open', 'close', 'toggle'],
  run(ctx) {
    const arg = ctx.args[0] ?? 'toggle';
    if (!['open', 'close', 'toggle'].includes(arg)) throw new UsageError(`expected open, close or toggle — got '${arg}'`);
    ctx.ui.toggleSidebar(arg === 'toggle' ? undefined : arg === 'open');
  },
};

export const dateTimeLine = (ts: number): Span => span(formatDateTime(ts), 'muted');

export const essentialCommands: CommandSpec[] = [help, clear, history, echo, date, whoami, uname, uptime, version, exit, theme, alias, unalias, env, fontsize, shortcuts, sidebar];

export function helpLine(name: string): Span[] {
  return line(span('See ', 'muted'), cmd(`help ${name}`), span('.', 'muted'));
}
