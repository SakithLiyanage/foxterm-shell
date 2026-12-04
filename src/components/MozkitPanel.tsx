import { motion } from 'framer-motion';
import { CheckCircle2, ChevronRight, Code2, ExternalLink, Search, Terminal } from 'lucide-react';
import { useEffect, useReducer, useRef, useState } from 'react';
import type { MozkitResult, MozkitWidget } from '../core/types';
import { MOZKIT_LOGO_LINES, MOZKIT_REPO_URL, SLIIT_MOZILLA_URL, mozkitBreadcrumb } from '../mozkit/logo';
import {
  createMozkitState,
  ENTER_PRESSES_REQUIRED,
  filterProfiles,
  mozkitReducer,
  selectedProfile,
} from '../mozkit/machine';

interface MozkitPanelProps {
  widget: MozkitWidget;
  active: boolean;
  onFinish: (result: MozkitResult) => void;
}

const KEY_HINTS: ReadonlyArray<[string, string]> = [
  ['↑/k', 'up'],
  ['↓/j', 'down'],
  ['enter', 'select'],
  ['/', 'search'],
  ['esc', 'back'],
  ['ctrl+c', 'quit'],
];

export function MozkitPanel({ widget, active, onFinish }: MozkitPanelProps) {
  const [state, dispatch] = useReducer(
    mozkitReducer,
    { profiles: widget.profiles, initialProfileId: widget.initialProfileId },
    (init) => createMozkitState(init.profiles, init.initialProfileId),
  );
  const [showToml, setShowToml] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const reportedRef = useRef(false);

  useEffect(() => {
    if (active) containerRef.current?.focus();
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.altKey) return;
      if (event.ctrlKey && event.key.toLowerCase() !== 'c') return;
      const handled =
        event.ctrlKey ||
        ['ArrowUp', 'ArrowDown', 'Enter', 'Escape', 'Backspace', 'Home', 'End', '/', 'j', 'k', 'q', 'g', 'G'].includes(
          event.key,
        ) ||
        (state.searching && event.key.length === 1);
      if (!handled) return;
      event.preventDefault();
      event.stopPropagation();
      dispatch({ type: 'key', key: event.key, ctrl: event.ctrlKey });
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [active, state.searching]);

  useEffect(() => {
    if (!active || state.screen !== 'running') return;
    const timer = setTimeout(() => dispatch({ type: 'tick' }), 420);
    return () => clearTimeout(timer);
  }, [active, state.screen, state.step]);

  useEffect(() => {
    if (state.screen === 'closed' && state.result && !reportedRef.current) {
      reportedRef.current = true;
      onFinish(state.result);
    }
  }, [state.screen, state.result, onFinish]);

  const visible = filterProfiles(state.profiles, state.query);
  const profile = selectedProfile(state);
  const crumb =
    state.screen === 'list'
      ? mozkitBreadcrumb()
      : mozkitBreadcrumb(profile?.id ? `${profile.id}.toml` : '');

  if (!active || widget.finished) {
    const fin = widget.finished ?? state.result;
    return (
      <div
        className="ft-glass my-2 max-w-3xl rounded-xl border px-4 py-3 text-xs"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-3.5 w-3.5" style={{ color: 'var(--tone-mozkit)' }} aria-hidden="true" />
            <span className="font-mono-term font-semibold" style={{ color: 'var(--tone-mozkit)' }}>
              MOZKIT
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              {fin?.outcome === 'completed' && fin.profileTitle
                ? `Simulated "${fin.profileTitle}" (${fin.stepsCompleted}/${fin.stepsTotal} steps)`
                : fin?.outcome === 'cancelled'
                  ? 'Simulation cancelled'
                  : 'Session closed'}
            </span>
          </div>
          <a
            href={MOZKIT_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline-offset-2 hover:underline"
            style={{ color: 'var(--tone-info)' }}
          >
            SLIIT Mozilla MozKit
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      ref={containerRef}
      tabIndex={0}
      role="region"
      aria-label="MozKit interactive setup selector"
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 340, damping: 28 }}
      className="ft-glass-strong ft-gradient-border my-2 max-w-3xl rounded-2xl border p-4 outline-none sm:p-5"
      style={{
        borderColor: 'var(--tone-mozkit)',
        boxShadow: '0 16px 48px rgba(255, 75, 12, 0.14)',
      }}
    >
      {/* MozKit-inspired header */}
      <div className="mb-3 overflow-x-auto border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="mb-1 flex items-center justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
          <span className="font-mono-term">//// sliitmozilla.org</span>
          <span
            className="rounded-full px-2 py-0.5 font-semibold uppercase tracking-wide"
            style={{ background: 'var(--bg-elevated)', color: 'var(--tone-warning)' }}
          >
            Honest Simulation · Nothing Installed
          </span>
        </div>
        <pre
          aria-label="MOZKIT ASCII Logo"
          className="font-mono-term select-none text-[6.5px] leading-[1.15] sm:text-[8.5px]"
          style={{ color: 'var(--tone-mozkit)', filter: 'drop-shadow(0 0 10px rgba(255, 75, 12, 0.25))' }}
        >
          {MOZKIT_LOGO_LINES.map((row) => `//// ${row}`).join('\n')}
        </pre>
        <div className="font-mono-term mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span style={{ color: 'var(--text-muted)' }}>{crumb}</span>
          <a
            href={MOZKIT_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline-offset-2 hover:underline"
            style={{ color: 'var(--tone-info)' }}
          >
            Inspired by Mozilla Campus Club of SLIIT
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>

      {widget.warnings.length > 0 && (
        <div
          className="mb-3 rounded-lg border px-3 py-2 text-xs"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--tone-warning)', color: 'var(--tone-warning)' }}
        >
          {widget.warnings.map((w, i) => (
            <div key={i}>{w}</div>
          ))}
        </div>
      )}

      {/* LIST SCREEN */}
      {state.screen === 'list' && (
        <motion.div
          key="mozkit-list"
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.16 }}
          className="space-y-2.5"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Select a declarative TOML setup profile (loaded from <code className="font-mono-term">/etc/mozkit/scripts</code>)
              </div>
              {(state.searching || state.query) && (
                <div
                  className="font-mono-term inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs"
                  style={{ background: 'var(--bg-elevated)', borderColor: 'var(--tone-mozkit)', color: 'var(--text-primary)' }}
                >
                  <Search className="h-3 w-3" style={{ color: 'var(--tone-mozkit)' }} aria-hidden="true" />
                  <span>/{state.query}</span>
                  {state.searching && (
                    <span className="cursor-blink inline-block h-3 w-1.5" style={{ background: 'var(--tone-mozkit)' }} />
                  )}
                </div>
              )}
            </div>

            <ul role="listbox" aria-label="MozKit setup profiles" className="space-y-1">
              {visible.length === 0 ? (
                <li className="rounded-lg px-3 py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  No profiles match “{state.query}”. Press Esc to clear filter.
                </li>
              ) : (
                visible.map((p, idx) => {
                  const isSelected = idx === state.index;
                  return (
                    <li
                      key={p.id}
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        const delta = idx - state.index;
                        const key = delta > 0 ? 'ArrowDown' : 'ArrowUp';
                        for (let i = 0; i < Math.abs(delta); i++) dispatch({ type: 'key', key });
                        dispatch({ type: 'key', key: 'Enter' });
                      }}
                      className="relative flex cursor-pointer items-start justify-between gap-3 rounded-xl px-3 py-2.5"
                    >
                      {isSelected && (
                        <motion.div
                          layoutId="mozkit-active-option"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-xl border"
                          style={{ background: 'var(--accent-soft)', borderColor: 'var(--tone-mozkit)' }}
                        />
                      )}
                      <div className="relative z-10 min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <ChevronRight
                            className="h-3.5 w-3.5 shrink-0 transition-transform"
                            style={{
                              color: isSelected ? 'var(--tone-mozkit)' : 'transparent',
                              transform: isSelected ? 'translateX(1px)' : undefined,
                            }}
                            aria-hidden="true"
                          />
                          <span style={{ color: isSelected ? 'var(--tone-mozkit)' : 'var(--text-primary)' }}>
                            {p.title}
                          </span>
                        </div>
                        <p className="mt-0.5 pl-5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                          {p.description}
                        </p>
                      </div>
                      <span className="font-mono-term relative z-10 shrink-0 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {p.actions.length} steps
                      </span>
                    </li>
                  );
                })
              )}
            </ul>
          </motion.div>
        )}

        {/* CONFIRM SCREEN */}
        {state.screen === 'confirm' && profile && (
          <motion.div
            key="mozkit-confirm"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.16 }}
            className="space-y-3 text-xs"
          >
            <div>
              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                {profile.title} — ready to simulate {profile.actions.length} declarative actions
              </div>
              <p className="mt-1" style={{ color: 'var(--text-secondary)' }}>
                Just like the real MozKit, scripts confirm before running. Remember: FOXTERM only simulates these steps and
                never modifies your real OS.
              </p>
            </div>

            <motion.div
              key={state.enterCount}
              initial={{ scale: 0.985 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 500, damping: 24 }}
              className="font-mono-term space-y-2 rounded-xl border px-3 py-2.5 font-semibold"
              style={{
                background: 'var(--accent-soft)',
                borderColor: 'var(--tone-mozkit)',
                color: 'var(--tone-mozkit)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Press ENTER {ENTER_PRESSES_REQUIRED} times to continue ({state.enterCount}/{ENTER_PRESSES_REQUIRED}) | Press
                  ESC to go back
                </span>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => dispatch({ type: 'key', key: 'Enter' })}
                  className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white"
                  style={{ background: 'var(--tone-mozkit)' }}
                >
                  Enter ({state.enterCount}/{ENTER_PRESSES_REQUIRED})
                </motion.button>
              </div>
              <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
                {Array.from({ length: ENTER_PRESSES_REQUIRED }).map((_, i) => (
                  <div key={i} className="h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--bg-elevated)' }}>
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: 'var(--tone-mozkit)' }}
                      initial={false}
                      animate={{ width: i < state.enterCount ? '100%' : '0%' }}
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    />
                  </div>
                ))}
              </div>
            </motion.div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-medium" style={{ color: 'var(--text-muted)' }}>
                  Actions ({profile.source}):
                </span>
                <button
                  type="button"
                  onClick={() => setShowToml((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11px] transition-colors hover:bg-[var(--bg-hover)]"
                  style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                >
                  <Code2 className="h-3 w-3" aria-hidden="true" />
                  {showToml ? 'Hide TOML' : 'View TOML'}
                </button>
              </div>

              {showToml ? (
                <pre
                  className="font-mono-term max-h-48 overflow-auto rounded-lg border p-2.5 text-[11px] leading-relaxed"
                  style={{
                    background: 'var(--bg-window)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {profile.toml}
                </pre>
              ) : (
                <ol className="space-y-1 pl-2">
                  {profile.actions.map((action, idx) => (
                    <li key={idx} className="flex items-baseline gap-2">
                      <span className="font-mono-term text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {idx + 1}.
                      </span>
                      <span style={{ color: 'var(--text-primary)' }}>{action.description}</span>
                      <span className="font-mono-term text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        [{action.tool}: {action.arguments.join(' ')}]
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </motion.div>
        )}

        {/* RUNNING / SUMMARY SCREEN */}
        {(state.screen === 'running' || state.screen === 'summary') && profile && (
          <motion.div
            key="mozkit-run"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
            className="space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold" style={{ color: 'var(--tone-mozkit)' }}>
                {state.screen === 'running' ? `Running simulation: ${profile.title}...` : `Completed: ${profile.title}`}
              </span>
              <span className="font-mono-term text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {state.step}/{profile.actions.length} steps
              </span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--bg-elevated)' }}>
              <motion.div
                className={`h-full rounded-full ${state.screen === 'running' ? 'ft-sheen' : ''}`}
                style={{ background: state.screen === 'summary' ? 'var(--tone-success)' : 'var(--tone-mozkit)' }}
                initial={{ width: '0%' }}
                animate={{ width: `${(state.step / Math.max(1, profile.actions.length)) * 100}%` }}
                transition={{ duration: 0.25 }}
              />
            </div>

            <div
              className="font-mono-term max-h-60 space-y-2 overflow-auto rounded-xl border p-3 text-[11px]"
              style={{ background: 'var(--bg-window)', borderColor: 'var(--border-subtle)' }}
            >
              {profile.actions
                .slice(0, Math.min(profile.actions.length, state.step + (state.screen === 'running' ? 1 : 0)))
                .map((action, idx) => {
                  const done = idx < state.step;
                  return (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2 }}
                      className="flex gap-2.5"
                    >
                      <span className="select-none tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {String(idx + 1).padStart(2, ' ')} │
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="font-semibold" style={{ color: 'var(--tone-mozkit)' }}>
                          # {action.description}
                        </div>
                        <div style={{ color: 'var(--text-primary)' }}>
                          $ [sim:{action.tool}] {action.arguments.join(' ')}
                        </div>
                        <div style={{ color: done ? 'var(--tone-success)' : 'var(--text-muted)' }}>
                          {done ? '✓ simulated OK (no system changes)' : '… simulating step'}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
            </div>

            {state.screen === 'summary' && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 380, damping: 26 }}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: 'var(--tone-success)',
                }}
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--tone-success)' }} aria-hidden="true" />
                  <span style={{ color: 'var(--text-primary)' }}>
                    All {profile.actions.length} steps simulated cleanly. Nothing on your device was altered.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'key', key: 'Escape' })}
                    className="cursor-pointer rounded-lg border px-2.5 py-1 text-[11px]"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  >
                    Back to list
                  </button>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'key', key: 'q' })}
                    className="cursor-pointer rounded-lg px-3 py-1 text-[11px] font-semibold text-white"
                    style={{ background: 'var(--tone-mozkit)' }}
                  >
                    Done (q)
                  </button>
                </div>
              </motion.div>
            )}
          </motion.div>
        )}

      {state.notice && (
        <div className="mt-2 text-[11px]" style={{ color: 'var(--tone-warning)' }}>
          {state.notice}
        </div>
      )}

      <div
        className="font-mono-term mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px]"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {KEY_HINTS.map(([key, label]) => (
            <span key={key}>
              <strong style={{ color: 'var(--text-secondary)' }}>{key}</strong>: {label}
            </span>
          ))}
        </div>
        <a
          href={SLIIT_MOZILLA_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="underline-offset-2 hover:underline"
          style={{ color: 'var(--text-muted)' }}
        >
          SLIIT Mozilla · MPL-2.0
        </a>
      </div>
    </motion.div>
  );
}
