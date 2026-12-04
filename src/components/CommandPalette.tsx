import { AnimatePresence, motion } from 'framer-motion';
import { CornerDownLeft, Palette, Play, RotateCcw, Search, Sparkles, Terminal, Wrench } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Shell } from '../core/shell';
import { THEMES } from '../state/themes';

interface CommandPaletteProps {
  open: boolean;
  shell: Shell;
  onClose: () => void;
  onRunCommand: (command: string) => void;
  onSelectTheme: (id: string) => void;
  onStartDemo: () => void;
  onRequestReset: () => void;
}

interface PaletteItem {
  id: string;
  label: string;
  detail: string;
  group: 'Quick actions' | 'Commands' | 'Themes';
  badge?: string;
  Icon: typeof Terminal;
  run: () => void;
}

export function CommandPalette({
  open,
  shell,
  onClose,
  onRunCommand,
  onSelectTheme,
  onStartDemo,
  onRequestReset,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const quick: PaletteItem[] = [
      {
        id: 'act-mozkit',
        label: 'Launch MozKit Setup Selector',
        detail: 'Interactive keyboard-native TOML setup runner',
        group: 'Quick actions',
        badge: 'mozkit',
        Icon: Wrench,
        run: () => onRunCommand('mozkit'),
      },
      {
        id: 'act-moxy',
        label: 'Ask MoxyAI',
        detail: 'Greet or ask FOXTERM’s built-in offline assistant',
        group: 'Quick actions',
        badge: 'moxyai',
        Icon: Sparkles,
        run: () => onRunCommand('moxyai hello'),
      },
      {
        id: 'act-demo',
        label: 'Start Guided Demo Mode',
        detail: 'Watch FOXTERM type and run a live feature tour',
        group: 'Quick actions',
        badge: 'demo',
        Icon: Play,
        run: () => onStartDemo(),
      },
      {
        id: 'act-reset',
        label: 'Restore Default Virtual Filesystem',
        detail: 'Reset /home/fox and /etc/mozkit to starter files',
        group: 'Quick actions',
        badge: 'reset',
        Icon: RotateCcw,
        run: () => onRequestReset(),
      },
    ];

    const themes: PaletteItem[] = THEMES.map((t) => ({
      id: `theme-${t.id}`,
      label: `Theme: ${t.name}`,
      detail: `${t.mode} · ${t.description}`,
      group: 'Themes',
      badge: `theme ${t.id}`,
      Icon: Palette,
      run: () => onSelectTheme(t.id),
    }));

    const cmds: PaletteItem[] = shell.registry.list().map((c) => ({
      id: `cmd-${c.name}`,
      label: c.name,
      detail: c.summary,
      group: 'Commands',
      badge: c.examples?.[0] ?? c.name,
      Icon: Terminal,
      run: () => onRunCommand(c.examples?.[0] ?? c.name),
    }));

    return [...quick, ...themes, ...cmds];
  }, [shell, onRunCommand, onSelectTheme, onStartDemo, onRequestReset]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.detail.toLowerCase().includes(q) ||
          (item.badge?.toLowerCase().includes(q) ?? false),
      )
      .slice(0, 18);
  }, [items, query]);

  const safeIndex = Math.min(index, Math.max(0, filtered.length - 1));

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setIndex((i) => Math.min(Math.max(0, filtered.length - 1), i + 1));
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        const chosen = filtered[safeIndex];
        if (chosen) {
          onClose();
          chosen.run();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, safeIndex, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="FOXTERM Command Palette"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-[12vh] backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.96, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -10, scale: 0.96, filter: 'blur(4px)' }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="ft-glass-strong ft-gradient-border w-full max-w-xl overflow-hidden rounded-2xl border shadow-2xl"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <div className="flex items-center gap-2.5 border-b px-4 py-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setIndex(0);
                }}
                placeholder="Type a command, theme, or quick action…"
                aria-label="Search commands and actions"
                className="w-full bg-transparent text-sm outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
              <kbd
                className="font-mono-term rounded border px-1.5 py-0.5 text-[10px]"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                ESC
              </kbd>
            </div>

            <ul
              role="listbox"
              aria-label="Command palette results"
              className="term-scroll max-h-80 overflow-y-auto p-2"
            >
              {filtered.length === 0 ? (
                <li className="px-3 py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  No matches for “{query}”.
                </li>
              ) : (
                filtered.map((item, i) => {
                  const active = i === safeIndex;
                  const Icon = item.Icon;
                  return (
                    <li
                      key={item.id}
                      role="option"
                      aria-selected={active}
                      onMouseEnter={() => setIndex(i)}
                      onClick={() => {
                        onClose();
                        item.run();
                      }}
                      className="relative flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs"
                    >
                      {active && (
                        <motion.div
                          layoutId="palette-active-bg"
                          transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                          className="absolute inset-0 rounded-xl border"
                          style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent-border)' }}
                        />
                      )}
                      <div className="relative z-10 flex min-w-0 items-center gap-2.5">
                        <Icon
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {item.label}
                          </div>
                          <div className="truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            {item.detail}
                          </div>
                        </div>
                      </div>
                      {item.badge && (
                        <span
                          className="font-mono-term relative z-10 shrink-0 rounded-md border px-1.5 py-0.5 text-[10px]"
                          style={{
                            background: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: active ? 'var(--accent)' : 'var(--text-muted)',
                          }}
                        >
                          {item.badge}
                        </span>
                      )}
                    </li>
                  );
                })
              )}
            </ul>

            <div
              className="font-mono-term flex items-center justify-between border-t px-4 py-2 text-[10px]"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <span>↑/↓ navigate · Enter run</span>
              <span className="inline-flex items-center gap-1">
                <CornerDownLeft className="h-3 w-3" aria-hidden="true" />
                {filtered.length} shown
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
