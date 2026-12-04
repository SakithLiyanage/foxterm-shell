import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef } from 'react';

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

/** Calls `onTrigger` when the Konami code is typed anywhere. */
export function useKonami(onTrigger: () => void): void {
  const progress = useRef(0);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const expected = KONAMI[progress.current];
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (key === expected) {
        progress.current++;
        if (progress.current === KONAMI.length) {
          progress.current = 0;
          onTrigger();
        }
      } else {
        progress.current = key === KONAMI[0] ? 1 : 0;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onTrigger]);
}

const GLYPHS = ['🦊', '✨', '🧡', '⚡', '🦊', '⭐'];

interface FoxConfettiProps {
  burstId: number;
  onDone: () => void;
}

/** Tasteful one-shot particle burst (easter egg). */
export function FoxConfetti({ burstId, onDone }: FoxConfettiProps) {
  const particles = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => {
        const angle = (Math.PI * 2 * i) / 34 + Math.random() * 0.4;
        const distance = 160 + Math.random() * 260;
        return {
          id: i,
          glyph: GLYPHS[i % GLYPHS.length] as string,
          x: Math.cos(angle) * distance,
          y: Math.sin(angle) * distance - 80,
          rotate: (Math.random() - 0.5) * 540,
          size: 16 + Math.random() * 16,
          delay: Math.random() * 0.12,
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [burstId],
  );

  useEffect(() => {
    const t = setTimeout(onDone, 2200);
    return () => clearTimeout(t);
  }, [burstId, onDone]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[80] flex items-center justify-center" aria-hidden="true">
      {particles.map((p) => (
        <motion.span
          key={`${burstId}-${p.id}`}
          className="absolute select-none"
          style={{ fontSize: p.size }}
          initial={{ x: 0, y: 0, opacity: 0, scale: 0.2, rotate: 0 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 220], opacity: [0, 1, 1, 0], scale: [0.2, 1.1, 1], rotate: p.rotate }}
          transition={{ duration: 1.9, delay: p.delay, ease: [0.16, 1, 0.3, 1], times: [0, 0.35, 1] }}
        >
          {p.glyph}
        </motion.span>
      ))}
      <motion.div
        className="ft-glass-strong font-mono-term rounded-xl border px-4 py-2 text-sm font-semibold"
        style={{ borderColor: 'var(--accent-border)', color: 'var(--accent)' }}
        initial={{ opacity: 0, scale: 0.6, y: 10 }}
        animate={{ opacity: [0, 1, 1, 0], scale: [0.6, 1.05, 1, 0.95], y: 0 }}
        transition={{ duration: 2, times: [0, 0.15, 0.8, 1] }}
      >
        ↑↑↓↓←→←→BA — Super Fox Mode unlocked 🦊
      </motion.div>
    </div>
  );
}
