/**
 * Simulated file download command with progress bar, percentage, transfer
 * speed, ETA, Ctrl+C cancellation and honest simulation disclosure.
 * Never performs a real network download; creates a small virtual manifest
 * file in the virtual filesystem when complete.
 */
import { parseFlags, UsageError } from '../core/flags';
import { formatBytes, formatDateTime, parseSize } from '../core/format';
import { cmd, span } from '../core/output';
import type { CommandSpec } from '../core/registry';
import type { ProgressWidget } from '../core/types';
import { basename, prettyPath } from '../fs/path';

interface Preset {
  filename: string;
  bytes: number;
  source: string;
}

const PRESETS: Record<string, Preset> = {
  'fox.zip': { filename: 'fox.zip', bytes: 18 * 1024 * 1024, source: 'sim://cdn.foxterm.local/packages/fox.zip' },
  'mozkit-demo.tar.gz': { filename: 'mozkit-demo.tar.gz', bytes: 24 * 1024 * 1024, source: 'sim://cdn.foxterm.local/mozkit/mozkit-demo.tar.gz' },
  'theme-pack.zip': { filename: 'theme-pack.zip', bytes: 8.4 * 1024 * 1024, source: 'sim://cdn.foxterm.local/themes/theme-pack.zip' },
};

function sanitizeFilename(input: string): string {
  const cleaned = input.replace(/^https?:\/\//i, '').replace(/[?#].*$/, '');
  const base = cleaned.split('/').filter(Boolean).pop() ?? 'download.bin';
  const safe = base.replace(/[^A-Za-z0-9._-]/g, '_');
  return safe || 'download.bin';
}

function defaultSizeFor(filename: string, rand: () => number): number {
  const ext = filename.toLowerCase().split('.').pop() ?? '';
  if (['iso', 'dmg', 'mp4', 'mkv'].includes(ext)) return Math.round((45 + rand() * 35) * 1024 * 1024);
  if (['zip', 'gz', 'tar', '7z', 'pdf'].includes(ext)) return Math.round((10 + rand() * 18) * 1024 * 1024);
  return Math.round((3 + rand() * 9) * 1024 * 1024);
}

export const download: CommandSpec = {
  name: 'download',
  aliases: ['dl', 'fetch', 'wget'],
  category: 'essentials',
  summary: 'Simulate a file download with progress bar, speed and ETA',
  usage: 'download [--size 15MB] [-o path] [--no-save] <filename|url>',
  details: [
    'Simulation only: no real network transfer happens.',
    'Saves a small virtual receipt file in ~/downloads/ (or the path given to -o).',
    'Press Ctrl+C at any time to cancel a running download.',
  ],
  examples: ['download fox.zip', 'download --size 42MB mozkit-demo.tar.gz', 'download -o ./notes.pdf report.pdf'],
  completion: Object.keys(PRESETS),
  async run(ctx) {
    const { flags, options, positional } = parseFlags(ctx.args, {
      boolean: { 'no-save': 'noSave', n: 'noSave' },
      string: { s: 'size', size: 'size', o: 'output', output: 'output' },
    });
    const rawTarget = positional[0];
    if (!rawTarget) {
      throw new UsageError('missing filename or URL (try: download fox.zip)');
    }

    const preset = PRESETS[rawTarget];
    const filename = preset ? preset.filename : sanitizeFilename(rawTarget);
    const source = preset
      ? preset.source
      : /^https?:\/\//i.test(rawTarget)
        ? `sim://${rawTarget.replace(/^https?:\/\//i, '')}`
        : `sim://mirror.foxterm.local/files/${filename}`;

    let totalBytes = preset ? preset.bytes : defaultSizeFor(filename, ctx.random);
    if (options.size !== undefined) {
      const parsed = parseSize(options.size);
      if (parsed === null || parsed > 2 * 1024 * 1024 * 1024) {
        throw new UsageError(`invalid --size '${options.size}' (examples: 500KB, 12MB, 1.5GB)`);
      }
      totalBytes = parsed;
    }

    const destAbs = options.output
      ? ctx.resolve(options.output)
      : ctx.fs.isDir(`${ctx.shell.home}/downloads`)
        ? `${ctx.shell.home}/downloads/${filename}`
        : ctx.resolve(filename);
    const destDisplay = prettyPath(destAbs, ctx.shell.home);

    ctx.out.line(
      span('[simulation] ', 'warning', { bold: true }),
      span('Fetching '),
      span(filename, 'accent', { bold: true }),
      span(` (${formatBytes(totalBytes)}) from ${source}`, 'muted'),
    );

    const state: ProgressWidget = {
      type: 'progress',
      filename,
      source,
      destination: destDisplay,
      totalBytes,
      receivedBytes: 0,
      speedBps: 0,
      etaSeconds: 0,
      status: 'running',
    };
    const handle = ctx.out.widget({ ...state });

    const steps = 22;
    const baseStepMs = 95;
    let received = 0;

    try {
      for (let step = 1; step <= steps; step++) {
        const jitter = 0.65 + ctx.random() * 0.7;
        const stepMs = Math.round(baseStepMs * jitter);
        await ctx.sleep(stepMs);

        const remaining = totalBytes - received;
        const chunk =
          step === steps
            ? remaining
            : Math.min(remaining, Math.max(1, Math.round((totalBytes / steps) * (0.7 + ctx.random() * 0.6))));
        received += chunk;

        const speedBps = Math.max(1, Math.round((chunk / Math.max(stepMs, 1)) * 1000));
        const etaSeconds = received >= totalBytes ? 0 : (totalBytes - received) / speedBps;
        handle.update({
          ...state,
          receivedBytes: received,
          speedBps,
          etaSeconds,
          status: step === steps ? 'done' : 'running',
        });
      }
    } catch (err) {
      handle.update({ ...state, receivedBytes: received, speedBps: 0, etaSeconds: 0, status: 'cancelled' });
      throw err;
    }

    if (!flags.has('noSave')) {
      const receipt = [
        `# FOXTERM Simulated Download`,
        `filename = "${basename(destAbs)}"`,
        `source = "${source}"`,
        `simulated_size = "${formatBytes(totalBytes)}"`,
        `completed_at = "${formatDateTime(ctx.now())}"`,
        ``,
        `Note: This file is a lightweight virtual receipt created by FOXTERM's`,
        `download simulator. No real network download occurred.`,
        ``,
      ].join('\n');
      try {
        ctx.fs.writeFile(destAbs, receipt);
        ctx.shell.notifyFsChanged();
        ctx.out.line(
          span('✓ ', 'success', { bold: true }),
          'Simulated download complete → saved virtual file to ',
          cmd(`cat ${destDisplay}`, destDisplay),
        );
      } catch (err) {
        ctx.out.line(
          span('✓ ', 'success', { bold: true }),
          `Simulated download complete (could not save virtual file: ${err instanceof Error ? err.message : String(err)})`,
        );
      }
    } else {
      ctx.out.line(span('✓ ', 'success', { bold: true }), 'Simulated download complete (--no-save: no virtual file written).');
    }
  },
};
