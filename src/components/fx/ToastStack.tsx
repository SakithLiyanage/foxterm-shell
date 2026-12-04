import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { Toast, ToastTone } from '../../state/store';

interface ToastStackProps {
  toasts: readonly Toast[];
  onDismiss: (id: number) => void;
}

const TONE: Record<ToastTone, { color: string; Icon: typeof Info }> = {
  success: { color: 'var(--tone-success)', Icon: CheckCircle2 },
  info: { color: 'var(--accent)', Icon: Info },
  warning: { color: 'var(--tone-warning)', Icon: AlertTriangle },
  error: { color: 'var(--tone-error)', Icon: XCircle },
};

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="pointer-events-none fixed right-4 bottom-10 z-[70] flex w-[min(320px,calc(100vw-2rem))] flex-col gap-2"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const { color, Icon } = TONE[toast.tone];
          return (
            <motion.div
              key={toast.id}
              layout
              role="status"
              initial={{ opacity: 0, x: 40, scale: 0.96, filter: 'blur(6px)' }}
              animate={{ opacity: 1, x: 0, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, x: 40, scale: 0.94, transition: { duration: 0.18 } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="ft-glass-strong pointer-events-auto relative overflow-hidden rounded-xl border px-3 py-2.5 shadow-2xl"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <div className="flex items-start gap-2.5">
                <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color }} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {toast.title}
                  </div>
                  {toast.description && (
                    <div className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {toast.description}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="cursor-pointer rounded p-0.5 transition-colors hover:bg-[var(--bg-hover)]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <motion.div
                className="absolute bottom-0 left-0 h-[2px]"
                style={{ background: color }}
                initial={{ width: '100%' }}
                animate={{ width: '0%' }}
                transition={{ duration: 3.2, ease: 'linear' }}
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
