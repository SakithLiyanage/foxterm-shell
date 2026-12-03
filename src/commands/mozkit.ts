import { UsageError } from '../core/flags';
import { highlight } from '../core/highlight';
import { cmd, link, span } from '../core/output';
import type { CommandSpec } from '../core/registry';
import type { MozkitResult, MozkitWidget } from '../core/types';
import { loadProfiles } from '../mozkit/loader';
import { MOZKIT_LOGO_LINES, MOZKIT_REPO_URL, SLIIT_MOZILLA_URL, mozkitBreadcrumb } from '../mozkit/logo';
import { MOZKIT_SCRIPT_DIR } from '../mozkit/profiles';

export const mozkit: CommandSpec = {
  name: 'mozkit',
  aliases: ['mk'],
  category: 'mozkit',
  summary: 'Open the MozKit-inspired keyboard-driven setup script selector',
  usage: 'mozkit [list | show <profile> | run <profile> | about]',
  details: [
    'Inspired by SLIIT Mozilla’s MozKit (declarative TOML setup scripts + keyboard-native TUI).',
    'Navigate with ↑/↓ or j/k, search with /, select with Enter (confirm 3× like MozKit), go back with Esc.',
    `Scripts are loaded live from ${MOZKIT_SCRIPT_DIR} — edit or add a .toml file to see it appear!`,
    'Honest simulation: FOXTERM never installs packages or modifies your operating system.',
  ],
  examples: ['mozkit', 'mozkit list', 'mozkit show web-dev', 'mozkit run python-dev', 'mozkit about'],
  completion: ['list', 'show', 'run', 'about'],
  async run(ctx) {
    const sub = (ctx.args[0] ?? '').toLowerCase();
    const { profiles, warnings } = loadProfiles(ctx.fs);

    if (sub === 'about') {
      for (const row of MOZKIT_LOGO_LINES) {
        ctx.out.line(span('//// ', 'muted'), span(row, 'mozkit', { bold: true }));
      }
      ctx.out.line(span(mozkitBreadcrumb('about'), 'muted'));
      ctx.out.line();
      ctx.out.line(
        'FOXTERM’s ',
        span('mozkit', 'mozkit', { bold: true }),
        ' module is an original tribute to ',
        span('MozKit', 'accent', { bold: true }),
        ' by the ',
        link('Mozilla Campus Club of SLIIT', SLIIT_MOZILLA_URL),
        '.',
      );
      ctx.out.line(
        span('Official repository (MPL-2.0): ', 'muted'),
        link(MOZKIT_REPO_URL, MOZKIT_REPO_URL),
      );
      ctx.out.line(
        span('The real MozKit is a Go + Charm Bubbletea v2 keyboard-native setup runner powered by declarative TOML scripts. FOXTERM emulates its workflow safely in the browser (simulation only — nothing is installed on your machine).', 'muted'),
      );
      return;
    }

    if (sub === 'list') {
      ctx.out.line(span(mozkitBreadcrumb('scripts'), 'muted'));
      for (const w of warnings) ctx.out.line(span(`warning: ${w}`, 'warning'));
      ctx.out.line();
      for (const p of profiles) {
        ctx.out.line(
          '  ',
          cmd(`mozkit run ${p.id}`, p.title),
          span(`  (${p.id}.toml · ${p.actions.length} steps)`, 'muted'),
        );
        ctx.out.line('    ', span(p.description, 'muted'));
      }
      ctx.out.line();
      ctx.out.line(span('Run ', 'muted'), cmd('mozkit'), span(' for the interactive keyboard UI, or ', 'muted'), cmd(`mozkit show ${profiles[0]?.id ?? 'web-dev'}`), span(' to inspect its TOML.', 'muted'));
      return;
    }

    if (sub === 'show') {
      const id = ctx.args[1];
      if (!id) throw new UsageError(`missing profile id (try: mozkit show ${profiles[0]?.id ?? 'web-dev'})`);
      const match = profiles.find((p) => p.id === id || p.id === id.replace(/\.toml$/, ''));
      if (!match) throw new UsageError(`unknown profile '${id}' — run 'mozkit list' to see available profiles`);
      ctx.out.line(span(`# ${match.source}`, 'muted'));
      ctx.out.lines(highlight(match.toml, match.source));
      return;
    }

    let initialProfileId: string | undefined;
    if (sub === 'run') {
      const id = ctx.args[1];
      if (!id) throw new UsageError(`missing profile id (try: mozkit run ${profiles[0]?.id ?? 'web-dev'})`);
      const match = profiles.find((p) => p.id === id || p.id === id.replace(/\.toml$/, ''));
      if (!match) throw new UsageError(`unknown profile '${id}' — run 'mozkit list' to see available profiles`);
      initialProfileId = match.id;
    } else if (sub !== '') {
      throw new UsageError(`unknown subcommand '${sub}' (expected list, show, run or about)`);
    }

    if (ctx.captured) {
      for (const p of profiles) ctx.out.print(`${p.id}\t${p.title}`);
      return;
    }

    const widget: MozkitWidget = {
      type: 'mozkit',
      profiles,
      warnings,
      initialProfileId,
    };

    const { handle, result } = ctx.out.interactive<MozkitWidget, MozkitResult>(widget);
    const outcome = await result;
    const finished: MozkitResult = outcome ?? {
      outcome: 'cancelled',
      stepsCompleted: 0,
      stepsTotal: 0,
    };
    handle.update({ ...widget, finished }, { active: false });

    if (finished.outcome === 'completed' && finished.profileTitle) {
      ctx.out.line(
        span('✓ ', 'success', { bold: true }),
        'MozKit simulation finished: ',
        span(finished.profileTitle, 'mozkit', { bold: true }),
        span(` (${finished.stepsCompleted}/${finished.stepsTotal} simulated steps — no real packages were installed).`, 'muted'),
      );
    } else if (finished.outcome === 'cancelled') {
      ctx.out.line(span('MozKit simulation cancelled.', 'warning'));
    } else {
      ctx.out.line(span('Exited MozKit.', 'muted'));
    }
  },
};
