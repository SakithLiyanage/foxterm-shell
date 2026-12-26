import { FOX_HEAD, FOX_SITTING } from '../core/art';
import { formatBytes, formatDuration, pad } from '../core/format';
import { cmd, span } from '../core/output';
import type { CommandSpec } from '../core/registry';
import { UsageError } from '../core/flags';
import type { Span } from '../core/types';
import { APP_CODENAME, APP_NAME, APP_TAGLINE, APP_VERSION } from '../version';

export const neofetch: CommandSpec = {
  name: 'neofetch',
  aliases: ['fetchinfo', 'sysinfo'],
  category: 'system',
  summary: 'Display FOXTERM system summary with ASCII fox art',
  usage: 'neofetch',
  examples: ['neofetch'],
  completion: 'none',
  run(ctx) {
    const usage = ctx.fs.usage();
    const themeId = ctx.ui.getTheme();
    const themeInfo = ctx.ui.listThemes().find((t) => t.id === themeId);
    const elapsed = formatDuration(ctx.now() - ctx.shell.startedAt);
    const fontSize = ctx.ui.getFontSize();

    const info: Array<[string, string]> = [
      ['OS', `FoxOS ${APP_VERSION} (${APP_CODENAME}) — virtual`],
      ['Host', `${APP_NAME} Browser Sandbox`],
      ['Kernel', 'foxsh 1.0 (TypeScript/React)'],
      ['Uptime', elapsed],
      ['Commands', `${ctx.shell.registry.size} built-in · ${ctx.shell.stats.commandsRun} run`],
      ['Filesystem', `${usage.files} files, ${usage.dirs} dirs (${formatBytes(usage.bytes)})`],
      ['Theme', `${themeInfo?.name ?? themeId} (${themeInfo?.mode ?? 'dark'})`],
      ['Typography', `JetBrains Mono @ ${fontSize}px`],
      ['Assistant', 'MoxyAI (offline, playful, honest)'],
      ['MozKit', 'SLIIT Mozilla TOML-inspired setup UI'],
    ];

    const header = `${ctx.shell.user}@${ctx.shell.hostname}`;
    const divider = '─'.repeat(header.length);
    const rightRows: Array<Array<Span | string>> = [
      [span(ctx.shell.user, 'accent', { bold: true }), span('@', 'muted'), span(ctx.shell.hostname, 'accent', { bold: true })],
      [span(divider, 'muted')],
      ...info.map(([k, v]) => [span(pad(`${k}:`, 12), 'accent', { bold: true }), span(v)]),
      [],
      [
        span('███', 'accent'),
        ' ',
        span('███', 'success'),
        ' ',
        span('███', 'info'),
        ' ',
        span('███', 'warning'),
        ' ',
        span('███', 'keyword'),
        ' ',
        span('███', 'mozkit'),
      ],
    ];

    const artWidth = Math.max(...FOX_HEAD.map((l) => l.length)) + 3;
    const totalRows = Math.max(FOX_HEAD.length, rightRows.length);
    for (let i = 0; i < totalRows; i++) {
      const artLine = FOX_HEAD[i] ?? '';
      const right = rightRows[i] ?? [];
      ctx.out.line(span(pad(artLine, artWidth), 'accent', { bold: i < 2 }), ...right);
    }
  },
};

export const stats: CommandSpec = {
  name: 'stats',
  category: 'system',
  summary: 'Show session statistics and top used commands',
  usage: 'stats',
  examples: ['stats'],
  completion: 'none',
  run(ctx) {
    const usage = ctx.fs.usage();
    const { commandsRun, errors, perCommand } = ctx.shell.stats;
    const elapsed = formatDuration(ctx.now() - ctx.shell.startedAt);
    const top = Object.entries(perCommand)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    ctx.out.line(span('Session statistics', 'accent', { bold: true }));
    ctx.out.line(span('  Uptime:        ', 'muted'), span(elapsed));
    ctx.out.line(span('  Commands run:  ', 'muted'), span(String(commandsRun), 'number'));
    ctx.out.line(span('  Errors:        ', 'muted'), span(String(errors), errors > 0 ? 'warning' : 'success'));
    ctx.out.line(span('  History size:  ', 'muted'), span(String(ctx.shell.history.length), 'number'));
    ctx.out.line(
      span('  Virtual disk:  ', 'muted'),
      span(`${usage.files} files, ${usage.dirs} dirs (${formatBytes(usage.bytes)} / 2.0 MB)`),
    );
    if (top.length > 0) {
      ctx.out.line();
      ctx.out.line(span('  Most used commands:', 'muted'));
      for (const [name, count] of top) {
        const bar = '▪'.repeat(Math.min(18, count));
        ctx.out.line('    ', cmd(name, pad(name, 12)), span(bar, 'accent'), span(` ${count}`, 'muted'));
      }
    }
  },
};

export const exportCmd: CommandSpec = {
  name: 'export',
  category: 'system',
  summary: 'Export the terminal transcript to a text file (or set NAME=value)',
  usage: 'export [NAME=value ...]',
  details: ['With no arguments, downloads the transcript as a .txt file.', 'With NAME=value arguments, sets shell variables (same as set).'],
  examples: ['export', 'export EDITOR=nano'],
  completion: 'none',
  run(ctx) {
    if (ctx.args.length > 0) {
      for (const arg of ctx.args) {
        const eq = arg.indexOf('=');
        if (eq <= 0) throw new UsageError(`expected NAME=value — got '${arg}' (run export alone to save the transcript)`);
        try {
          ctx.shell.setVar(arg.slice(0, eq), arg.slice(eq + 1));
        } catch (error) {
          throw new UsageError(error instanceof Error ? error.message : String(error));
        }
      }
      return;
    }
    const filename = ctx.ui.exportTranscript();
    if (filename) {
      ctx.out.line(span('✓ ', 'success'), `Exported terminal transcript as ${filename}`);
    } else {
      ctx.out.print('Nothing to export yet.', 'muted');
    }
  },
};

export const reset: CommandSpec = {
  name: 'reset',
  category: 'system',
  summary: 'Restore the default virtual filesystem (asks for confirmation)',
  usage: 'reset',
  examples: ['reset'],
  completion: 'none',
  run(ctx) {
    ctx.ui.requestFsReset();
    ctx.out.line(span('Opened filesystem reset confirmation dialog.', 'muted'));
  },
};

export const demo: CommandSpec = {
  name: 'demo',
  category: 'system',
  summary: 'Run a guided interactive tour of FOXTERM features',
  usage: 'demo',
  examples: ['demo'],
  completion: 'none',
  run(ctx) {
    ctx.ui.startDemo();
  },
};

export const banner: CommandSpec = {
  name: 'banner',
  aliases: ['welcome'],
  category: 'system',
  summary: 'Show the FOXTERM welcome banner',
  usage: 'banner',
  completion: 'none',
  run(ctx) {
    ctx.out.widget({ type: 'banner', version: APP_VERSION });
  },
};

const FORTUNES: readonly string[] = [
  'A clever fox checks `pwd` before running `rm -r`.',
  'Everything in FOXTERM is virtual, except the curiosity you brought with you.',
  'Good CLI tools fail loudly, helpfully, and suggest what to type next.',
  'Tab-completion saves thousands of keystrokes — and at least one typo per minute.',
  'Legend says MoxyAI was trained on three jokes and a cup of Ceylon tea.',
  'SLIIT Mozilla tip: declarative TOML beats a 400-line bash script every single day.',
  'Pipes turn tiny commands into superpowers: try `ls -la | grep fox`.',
];

export const fortune: CommandSpec = {
  name: 'fortune',
  category: 'fun',
  summary: 'Print a random developer fortune',
  usage: 'fortune',
  examples: ['fortune'],
  completion: 'none',
  run(ctx) {
    const pick = FORTUNES[Math.floor(ctx.random() * FORTUNES.length)] ?? FORTUNES[0];
    ctx.out.line(span('🦊 ', 'accent'), span(`"${pick}"`, 'string'));
  },
};

export const fox: CommandSpec = {
  name: 'fox',
  category: 'fun',
  summary: 'Say something through a friendly ASCII fox',
  usage: 'fox [message]',
  examples: ['fox "A smarter little terminal!"', 'fox'],
  completion: 'none',
  run(ctx) {
    const message = ctx.args.join(' ').trim() || ctx.stdin?.trim() || `${APP_TAGLINE}.`;
    const border = '─'.repeat(Math.min(54, message.length + 2));
    ctx.out.line(span(`  ┌${border}┐`, 'muted'));
    ctx.out.line(span('  │ ', 'muted'), span(message, 'accent'), span(' │', 'muted'));
    ctx.out.line(span(`  └${border}┘`, 'muted'));
    ctx.out.line(span('      ╲', 'muted'));
    for (const row of FOX_SITTING) ctx.out.line('   ', span(row, 'accent'));
  },
};

export const sudo: CommandSpec = {
  name: 'sudo',
  category: 'fun',
  summary: 'Try to run a command as superfox (easter egg)',
  usage: 'sudo <command>',
  hidden: true,
  completion: 'command',
  run(ctx) {
    const attempted = ctx.args.join(' ') || 'nothing';
    ctx.out.line(span('[sudo] ', 'warning', { bold: true }), `Nice try! User '${ctx.shell.user}' is already the smartest fox in this sandbox.`);
    ctx.out.line(span(`(Refused to elevate '${attempted}' — FOXTERM runs purely in the browser.)`, 'muted'));
    return 1;
  },
};

export const coffee: CommandSpec = {
  name: 'coffee',
  aliases: ['tea'],
  category: 'fun',
  summary: 'Brew a virtual cup of fuel (easter egg)',
  usage: 'coffee',
  hidden: true,
  completion: 'none',
  run(ctx) {
    const isTea = ctx.invokedAs === 'tea';
    ctx.out.line(span('      ( (', 'muted'));
    ctx.out.line(span('       ) )', 'muted'));
    ctx.out.line(span('    ........', 'accent'));
    ctx.out.line(span('    |      |]', 'accent'));
    ctx.out.line(span('    \\      /', 'accent'));
    ctx.out.line(span('     `----\'', 'accent'));
    ctx.out.line(span(isTea ? 'Fresh cup of Ceylon tea ready. Back to hacking!' : 'Fresh virtual espresso brewed. Zero real caffeine, 100% vibes.', 'success'));
  },
};

export const systemCommands: CommandSpec[] = [neofetch, stats, exportCmd, reset, demo, banner, fortune, fox, sudo, coffee];
