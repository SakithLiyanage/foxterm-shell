import { motion } from 'framer-motion';
import { Bot, Sparkles } from 'lucide-react';
import type { MoxyWidget } from '../core/types';

interface MoxyCardProps {
  widget: MoxyWidget;
  onRunCommand: (command: string) => void;
}

export function MoxyCard({ widget, onRunCommand }: MoxyCardProps) {
  const displayed = widget.status === 'done' ? widget.text : widget.text.slice(0, widget.visibleChars);
  const active = widget.status === 'thinking' || widget.status === 'typing';

  return (
    <motion.div
      role="region"
      aria-label="MoxyAI response"
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className={`ft-glass my-1.5 max-w-3xl rounded-2xl border px-4 py-3.5 ${active ? 'ft-gradient-border ft-fast' : 'ft-gradient-border'}`}
      style={{ borderColor: 'var(--accent-border)' }}
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <motion.span
            animate={active ? { rotate: [0, -8, 8, 0] } : { rotate: 0 }}
            transition={active ? { duration: 1.4, repeat: Infinity } : undefined}
            className="inline-flex h-6 w-6 items-center justify-center rounded-lg"
            style={{ background: 'linear-gradient(135deg, var(--accent-soft), transparent)', color: 'var(--accent)', boxShadow: active ? 'var(--glow)' : undefined }}
          >
            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
          </motion.span>
          <span className="ft-gradient-text font-bold">MoxyAI</span>
          <span
            className="rounded-full border px-2 py-0.5 text-[10px]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            local simulated assistant · no external AI model
          </span>
        </div>

        {widget.status === 'thinking' && (
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="inline-flex items-center gap-1 text-[11px] font-medium"
            style={{ color: 'var(--tone-warning)' }}
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            thinking
          </motion.span>
        )}
      </div>

      {widget.status === 'thinking' ? (
        <div className="flex items-center gap-2.5 py-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
          <span>{widget.thinkingLabel}</span>
          <span className="inline-flex gap-1" aria-hidden="true">
            <span className="thinking-dot h-1.5 w-1.5 rounded-full" style={{ background: 'var(--accent)', animationDelay: '0ms' }} />
            <span className="thinking-dot h-1.5 w-1.5 rounded-full" style={{ background: 'var(--accent-2)', animationDelay: '180ms' }} />
            <span className="thinking-dot h-1.5 w-1.5 rounded-full" style={{ background: 'var(--accent-3)', animationDelay: '360ms' }} />
          </span>
        </div>
      ) : (
        <div className="whitespace-pre-wrap break-words leading-relaxed" style={{ color: 'var(--text-primary)' }}>
          {displayed}
          {widget.status === 'typing' && (
            <span
              aria-hidden="true"
              className="cursor-blink ft-cursor-glow ml-0.5 inline-block h-[1em] w-2 align-text-bottom"
              style={{ background: 'var(--accent)' }}
            />
          )}
        </div>
      )}

      {widget.status === 'done' && widget.suggestions.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-2.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <span className="mr-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Try next:
          </span>
          {widget.suggestions.map((suggestion, i) => (
            <motion.button
              key={suggestion}
              type="button"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.05, type: 'spring', stiffness: 420, damping: 28 }}
              whileHover={{ y: -1.5, scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => onRunCommand(suggestion)}
              className="font-mono-term cursor-pointer rounded-lg border px-2.5 py-0.5 text-[11px] transition-shadow hover:shadow-sm"
              style={{
                background: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--accent)',
              }}
            >
              $ {suggestion}
            </motion.button>
          ))}
        </motion.div>
      )}
    </motion.div>
  );
}
