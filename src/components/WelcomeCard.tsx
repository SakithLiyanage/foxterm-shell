import { motion } from 'framer-motion';
import { Sparkles, Terminal } from 'lucide-react';
import { FOX_HEAD, FOXTERM_WORDMARK } from '../core/art';
import { APP_NAME, APP_TAGLINE, APP_VERSION } from '../version';

interface WelcomeCardProps {
  version?: string;
  onRunCommand: (command: string) => void;
  sessionEnded?: boolean;
  onResume?: () => void;
}

const STARTERS: ReadonlyArray<{ cmd: string; label: string; highlight?: boolean }> = [
  { cmd: 'help', label: 'list commands' },
  { cmd: 'neofetch', label: 'system card' },
  { cmd: 'ls -la', label: 'explore files' },
  { cmd: 'download fox.zip', label: 'simulated download' },
  { cmd: 'moxyai hello', label: 'meet MoxyAI' },
  { cmd: 'mozkit', label: 'MozKit selector', highlight: true },
  { cmd: 'demo', label: 'guided tour' },
];

export function WelcomeCard({ version = APP_VERSION, onRunCommand, sessionEnded = false, onResume }: WelcomeCardProps) {
  return (
    <motion.section
      aria-label="FOXTERM Welcome"
      initial={{ opacity: 0, y: 12, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      className="ft-gradient-border ft-glass my-2 rounded-2xl border p-4 sm:p-6"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:gap-7">
        <motion.pre
          aria-hidden="true"
          className="font-mono-term shrink-0 select-none text-[11px] leading-[1.2] sm:text-xs"
          style={{ color: 'var(--accent)', filter: 'drop-shadow(0 0 12px var(--accent-soft))' }}
          initial={{ opacity: 0, scale: 0.9, rotate: -3 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          whileHover={{ scale: 1.05, rotate: 2 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        >
          {FOX_HEAD.join('\n')}
        </motion.pre>

        <div className="min-w-0 flex-1 space-y-3">
          <motion.pre
            aria-hidden="true"
            className="ft-shimmer-text font-mono-term hidden select-none overflow-x-auto text-[9px] leading-[1.15] sm:block"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            {FOXTERM_WORDMARK.join('\n')}
          </motion.pre>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="ft-shimmer-text font-mono-term text-base font-bold tracking-tight sm:hidden">
              {APP_NAME}
            </h1>
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                background: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent)',
              }}
            >
              <Terminal className="h-3 w-3" aria-hidden="true" />
              v{version}
            </span>
            <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              {APP_TAGLINE}
            </span>
            <span
              className="font-mono-term hidden rounded-full border px-2 py-0.5 text-[10px] sm:inline-flex"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              Ctrl+K palette
            </span>
          </div>

          <p className="max-w-2xl text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Built for the SLIIT Mozilla Custom Terminal Challenge. Everything here — virtual files, downloads, MoxyAI
            and MozKit setup profiles — runs safely inside your browser sandbox.
          </p>

          {sessionEnded && onResume ? (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <motion.button
                type="button"
                whileHover={{ scale: 1.03, y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={onResume}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-lg"
                style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-2))', boxShadow: 'var(--glow)' }}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Start a fresh prompt
              </motion.button>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Your virtual files and command history are safely preserved.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label="Starter commands">
              {STARTERS.map((item, idx) => (
                <motion.button
                  key={item.cmd}
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.04 * idx, type: 'spring', stiffness: 420, damping: 28 }}
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => onRunCommand(item.cmd)}
                  className="font-mono-term inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-shadow hover:shadow-md"
                  style={
                    item.highlight
                      ? {
                          background: 'var(--accent-soft)',
                          borderColor: 'var(--accent-border)',
                          color: 'var(--tone-mozkit)',
                          boxShadow: '0 0 18px rgba(255, 75, 12, 0.16)',
                        }
                      : {
                          background: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }
                  }
                >
                  <span style={{ color: item.highlight ? 'var(--tone-mozkit)' : 'var(--accent)' }}>$</span>
                  <span>{item.cmd}</span>
                  <span className="hidden text-[10px] sm:inline" style={{ color: 'var(--text-muted)' }}>
                    · {item.label}
                  </span>
                </motion.button>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
}
