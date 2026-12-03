import { formatBytes } from '../core/format';
import { linesToPlain } from '../core/output';
import type { OutputBlock } from '../core/types';
import { APP_NAME, APP_VERSION } from '../version';

export function formatTranscript(blocks: readonly OutputBlock[]): string {
  const parts: string[] = [
    `${APP_NAME} v${APP_VERSION} — Terminal Transcript`,
    `Exported: ${new Date().toISOString()}`,
    'Note: All files, downloads, MoxyAI replies and MozKit steps in FOXTERM are local simulations.',
    '─'.repeat(72),
    '',
  ];

  for (const block of blocks) {
    if (block.kind === 'command') {
      parts.push(`${block.user}@${block.host}:${block.cwd}$ ${block.input}`);
      continue;
    }
    if (block.kind === 'text') {
      parts.push(linesToPlain(block.lines));
      continue;
    }
    const w = block.widget;
    if (w.type === 'banner') {
      parts.push(`[${APP_NAME} v${w.version} Welcome Banner]`);
    } else if (w.type === 'progress') {
      const pct = w.totalBytes > 0 ? Math.round((w.receivedBytes / w.totalBytes) * 100) : 0;
      parts.push(`[download ${w.status}] ${w.filename} (${formatBytes(w.receivedBytes)} / ${formatBytes(w.totalBytes)}, ${pct}%) -> ${w.destination}`);
    } else if (w.type === 'moxy') {
      parts.push(`[MoxyAI (${w.status})]`);
      parts.push(w.text);
    } else if (w.type === 'mozkit') {
      const summary = w.finished
        ? `${w.finished.outcome}${w.finished.profileTitle ? ` — ${w.finished.profileTitle} (${w.finished.stepsCompleted}/${w.finished.stepsTotal})` : ''}`
        : 'interactive session';
      parts.push(`[MozKit] ${summary}`);
    } else if (w.type === 'editor') {
      parts.push(`[edit] ${w.displayPath} — ${w.finished?.saved ? `saved (${w.finished.lines} lines)` : 'closed'}`);
    }
  }

  return parts.join('\n') + '\n';
}

export function triggerTranscriptDownload(blocks: readonly OutputBlock[]): string | null {
  if (blocks.length === 0) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `foxterm-transcript-${stamp}.txt`;
  const text = formatTranscript(blocks);

  if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return filename;
}
