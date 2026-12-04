import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { FOX_HEAD } from '../../core/art';
import { APP_NAME, APP_TAGLINE, APP_VERSION } from '../../version';

interface BootSequenceProps {
  onDone: () => void;
}

const BOOT_LINES: ReadonlyArray<[string, string]> = [
  ['FoxBIOS v1.0', 'vulpine firmware online'],
  ['Mounting virtual filesystem', 'ok'],
  ['Loading foxsh parser + command registry', 'ok'],
  ['Waking MoxyAI (offline, no cloud)', 'ok'],
  ['Indexing /etc/mozkit/scripts/*.toml', 'ok'],
  ['Starting FOXTERM interface', 'ready'],
];

const STEP_MS = 230;

/**
 * Short cinematic boot screen shown once per browser session.
 * Any key press or click skips it immediately.
 */
export function BootSequence({ onDone }: BootSequenceProps) {
  const [visible, setVisible] = useState(0);

  useEffect(() => {
    if (visible < BOOT_LINES.length) {
      const t = setTimeout(() => setVisible((v) => v + 1), STEP_MS);
      return () => clearTimeout(t);
    }
    const t = setTimeout(onDone, 520);
    return () => clearTimeout(t);
  }, [visible, onDone]);

  useEffect(() => {
    const skip = () => onDone();
    window.addEventListener('keydown', skip, { once: true });
    window.addEventListener('pointerdown', skip, { once: true });
    return () => {
      window.removeEventListener('keydown', skip);
      window.removeEventListener('pointerdown', skip);
    };
  }, [onDone]);

  const progress = Math.min(1, visible / BOOT_LINES.length);

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label="FOXTERM is booting"
      className="ft-scanlines fixed inset-0 z-[60] flex items-center justify-center p-6"
      style={{ background: 'var(--bg-page)' }}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.04, filter: 'blur(12px)' }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="font-mono-term w-full max-w-xl">
        <div className="mb-6 flex items-center gap-5">
          <motion.pre
            aria-hidden="true"
            className="select-none text-[10px] leading-[1.15] sm:text-xs"
            style={{ color: 'var(--accent)', filter: 'drop-shadow(0 0 14px var(--accent-soft))' }}
            initial={{ opacity: 0, scale: 0.85, rotate: -4 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 160, damping: 14 }}
          >
            {FOX_HEAD.join('\n')}
          </motion.pre>
          <div>
            <motion.div
              className="ft-shimmer-text text-2xl font-bold tracking-[0.2em] sm:text-3xl"
              initial={{ opacity: 0, y: 8, letterSpacing: '0.6em' }}
              animate={{ opacity: 1, y: 0, letterSpacing: '0.2em' }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            >
              {APP_NAME}
            </motion.div>
            <motion.div
              className="mt-1 text-xs"
              style={{ color: 'var(--text-muted)' }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.25 }}
            >
              v{APP_VERSION} · {APP_TAGLINE}
            </motion.div>
          </div>
        </div>

        <div className="space-y-1 text-[12px]">
          {BOOT_LINES.slice(0, visible).map(([label, status], i) => (
            <motion.div
              key={label}
              className="flex items-center gap-2"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25 }}
            >
              <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                [{(i * 0.0437).toFixed(4)}]
              </span>
              <span className="flex-1 truncate" style={{ color: 'var(--text-secondary)' }}>
                {label}
              </span>
              <motion.span
                className="font-semibold"
                style={{ color: status === 'ready' ? 'var(--accent)' : 'var(--tone-success)' }}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 380, damping: 18, delay: 0.08 }}
              >
                {status}
              </motion.span>
            </motion.div>
          ))}
        </div>

        <div className="mt-6 h-1 w-full overflow-hidden rounded-full" style={{ background: 'var(--bg-elevated)' }}>
          <motion.div
            className="ft-sheen h-full rounded-full"
            style={{ background: 'linear-gradient(90deg, var(--accent), var(--accent-2))', boxShadow: 'var(--glow)' }}
            initial={{ width: '0%' }}
            animate={{ width: `${progress * 100}%` }}
            transition={{ type: 'spring', stiffness: 90, damping: 20 }}
          />
        </div>
        <div className="mt-2 text-right text-[10px]" style={{ color: 'var(--text-muted)' }}>
          press any key to skip
        </div>
      </div>
    </motion.div>
  );
}
