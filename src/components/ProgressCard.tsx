import { motion } from 'framer-motion';
import { CheckCircle2, Download, XCircle } from 'lucide-react';
import { formatBytes, formatEta } from '../core/format';
import type { ProgressWidget } from '../core/types';

interface ProgressCardProps {
  widget: ProgressWidget;
}

export function ProgressCard({ widget }: ProgressCardProps) {
  const ratio = widget.totalBytes > 0 ? Math.min(1, widget.receivedBytes / widget.totalBytes) : 0;
  const pct = Math.round(ratio * 100);
  const barWidth = 28;
  const filled = Math.round(ratio * barWidth);
  const asciiBar = `${'█'.repeat(filled)}${'░'.repeat(barWidth - filled)}`;
  const running = widget.status === 'running';

  const statusTone =
    widget.status === 'done'
      ? 'var(--tone-success)'
      : widget.status === 'cancelled' || widget.status === 'error'
        ? 'var(--tone-error)'
        : 'var(--accent)';

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
      className={`ft-glass my-1.5 max-w-2xl rounded-xl border px-4 py-3 ${running ? 'ft-gradient-border ft-fast' : ''}`}
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-medium">
          {widget.status === 'done' ? (
            <motion.span initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 450, damping: 18 }}>
              <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: statusTone }} aria-hidden="true" />
            </motion.span>
          ) : widget.status === 'cancelled' ? (
            <XCircle className="h-4 w-4 shrink-0" style={{ color: statusTone }} aria-hidden="true" />
          ) : (
            <motion.span animate={{ y: [0, 2, 0] }} transition={{ duration: 0.9, repeat: Infinity }}>
              <Download className="h-4 w-4 shrink-0" style={{ color: statusTone }} aria-hidden="true" />
            </motion.span>
          )}
          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            {widget.filename}
          </span>
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
            style={{ background: 'var(--bg-elevated)', color: 'var(--tone-warning)' }}
          >
            Simulated
          </span>
        </div>

        <span className="font-mono-term text-sm font-bold tabular-nums" style={{ color: statusTone }}>
          {pct}%
        </span>
      </div>

      <div
        className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full"
        style={{ background: 'var(--bg-elevated)' }}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Simulated download progress for ${widget.filename}`}
      >
        <motion.div
          className={`h-full rounded-full ${running ? 'ft-stripes ft-sheen' : ''}`}
          style={{
            background: running
              ? 'linear-gradient(90deg, var(--accent), var(--accent-2))'
              : statusTone,
            boxShadow: running ? 'var(--glow)' : undefined,
          }}
          initial={{ width: '0%' }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
        />
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
        <span className="hidden font-mono-term sm:inline" aria-hidden="true">
          [{asciiBar}]
        </span>
        <span>
          {formatBytes(widget.receivedBytes)} / {formatBytes(widget.totalBytes)}
        </span>
        <span>
          {running
            ? `${formatBytes(widget.speedBps)}/s · ETA ${formatEta(widget.etaSeconds)}`
            : widget.status === 'done'
              ? `Saved to ${widget.destination}`
              : 'Cancelled (Ctrl+C)'}
        </span>
      </div>
    </motion.div>
  );
}
