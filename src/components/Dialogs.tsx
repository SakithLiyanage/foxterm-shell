import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Keyboard, X } from 'lucide-react';
import { useEffect } from 'react';

interface ResetModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ResetFsModal({ open, onCancel, onConfirm }: ResetModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-fs-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={onCancel}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="ft-glass-strong w-full max-w-md rounded-2xl border p-5 shadow-2xl"
            style={{ borderColor: 'var(--border-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ background: 'rgba(248, 113, 113, 0.14)', color: 'var(--tone-error)' }}
              >
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="reset-fs-title" className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Restore default virtual filesystem?
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  This replaces all virtual files and folders you created in FOXTERM with the fresh starter layout (
                  <code className="font-mono-term">/home/fox</code> and <code className="font-mono-term">/etc/mozkit</code>
                  ). Your command history is kept. Nothing on your real computer is affected.
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                Cancel
              </button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={onConfirm}
                className="cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                style={{ background: 'var(--tone-error)' }}
              >
                Restore defaults
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: ReadonlyArray<[string, string]> = [
  ['Ctrl + K', 'Open Command Palette'],
  ['Enter', 'Run command'],
  ['Tab', 'Autocomplete commands & paths'],
  ['→ / End', 'Accept inline suggestion'],
  ['↑ / ↓', 'Browse command history'],
  ['Ctrl + R', 'Search command history (press again for older)'],
  ['Ctrl + A / E', 'Jump to start / end of line'],
  ['Ctrl + C', 'Cancel running command or clear line'],
  ['Ctrl + L', 'Clear terminal output'],
  ['Ctrl + U', 'Clear current input line'],
  ['Ctrl + B', 'Toggle inspector sidebar'],
  ['Alt + = / -', 'Increase or decrease font size'],
  ['Esc', 'Stop guided demo / close modal'],
  ['F1', 'Toggle this shortcuts reference'],
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="ft-glass-strong max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border p-5 shadow-2xl"
            style={{ borderColor: 'var(--border-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Keyboard className="h-4 w-4" style={{ color: 'var(--accent)' }} aria-hidden="true" />
                <h2 id="shortcuts-title" className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Keyboard Shortcuts
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close shortcuts dialog"
                className="cursor-pointer rounded p-1 hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="divide-y text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
              {SHORTCUTS.map(([keys, desc]) => (
                <div key={keys} className="flex items-center justify-between py-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  <dt style={{ color: 'var(--text-secondary)' }}>{desc}</dt>
                  <dd
                    className="font-mono-term rounded-md border px-2 py-0.5 text-[11px]"
                    style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}
                  >
                    {keys}
                  </dd>
                </div>
              ))}
            </dl>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
