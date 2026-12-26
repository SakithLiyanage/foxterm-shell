import { AnimatePresence, motion } from 'framer-motion';
import { CornerDownLeft, Search, Square } from 'lucide-react';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Shell } from '../core/shell';
import { prettyPath } from '../fs/path';

interface PromptInputProps {
  shell: Shell;
  cwd: string;
  history: readonly string[];
  running: boolean;
  disabled: boolean;
  draftInput: string | null;
  onConsumeDraft: () => void;
  onSubmit: (value: string) => void;
  onCancel: () => void;
  onClear: () => void;
  onToggleSidebar: () => void;
  onAdjustFontSize: (delta: number) => void;
}

export interface PromptInputHandle {
  focus: () => void;
}

export const PromptInput = forwardRef<PromptInputHandle, PromptInputProps>(function PromptInput(
  {
    shell,
    cwd,
    history,
    running,
    disabled,
    draftInput,
    onConsumeDraft,
    onSubmit,
    onCancel,
    onClear,
    onToggleSidebar,
    onAdjustFontSize,
  },
  ref,
) {
  const [value, setValue] = useState('');
  const [histIndex, setHistIndex] = useState<number | null>(null);
  const [savedDraft, setSavedDraft] = useState('');
  const [candidates, setCandidates] = useState<string[]>([]);
  const [focused, setFocused] = useState(true);
  /** Ctrl+R reverse-i-search state: query typed so far and which match is shown. */
  const [search, setSearch] = useState<{ query: string; offset: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
  }));

  useEffect(() => {
    if (draftInput !== null) {
      setValue(draftInput);
      setHistIndex(null);
      setCandidates([]);
      onConsumeDraft();
      inputRef.current?.focus();
    }
  }, [draftInput, onConsumeDraft]);

  const searchMatches = useMemo(() => {
    if (!search) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (let i = history.length - 1; i >= 0; i--) {
      const entry = history[i] as string;
      if (seen.has(entry)) continue;
      seen.add(entry);
      if (search.query === '' || entry.toLowerCase().includes(search.query.toLowerCase())) out.push(entry);
    }
    return out;
  }, [search, history]);
  const searchMatch = search ? (searchMatches[Math.min(search.offset, searchMatches.length - 1)] ?? null) : null;

  const exitSearch = (accept: boolean) => {
    if (accept && searchMatch !== null) setValue(searchMatch);
    setSearch(null);
    setHistIndex(null);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) el.setSelectionRange(el.value.length, el.value.length);
    });
  };

  // Inline ghost suggestion: most recent history item (or command name) starting with current input
  const ghost = useMemo(() => {
    const trimmed = value;
    if (!trimmed || running || disabled || search) return '';
    for (let i = history.length - 1; i >= 0; i--) {
      const entry = history[i];
      if (entry && entry.startsWith(trimmed) && entry.length > trimmed.length) {
        return entry.slice(trimmed.length);
      }
    }
    if (!trimmed.includes(' ')) {
      const match = shell.registry.names().find((n) => n.startsWith(trimmed) && n.length > trimmed.length);
      if (match) return match.slice(trimmed.length);
    }
    return '';
  }, [value, history, running, disabled, shell, search]);

  const submit = (override?: string) => {
    if (running || disabled) return;
    const toRun = override ?? value;
    setSearch(null);
    setValue('');
    setHistIndex(null);
    setSavedDraft('');
    setCandidates([]);
    onSubmit(toRun);
  };

  const triggerTabComplete = () => {
    if (running || disabled) return;
    const pos = inputRef.current?.selectionStart ?? value.length;
    const res = shell.complete(value, pos);
    setValue(res.input);
    setCandidates(res.candidates);
    requestAnimationFrame(() => {
      inputRef.current?.setSelectionRange(res.cursor, res.cursor);
    });
  };

  const browseHistory = (direction: 'up' | 'down') => {
    if (history.length === 0) return;
    setCandidates([]);
    if (direction === 'up') {
      if (histIndex === null) {
        setSavedDraft(value);
        const next = history.length - 1;
        setHistIndex(next);
        setValue(history[next] ?? '');
      } else if (histIndex > 0) {
        const next = histIndex - 1;
        setHistIndex(next);
        setValue(history[next] ?? '');
      }
    } else if (histIndex !== null) {
      if (histIndex < history.length - 1) {
        const next = histIndex + 1;
        setHistIndex(next);
        setValue(history[next] ?? '');
      } else {
        setHistIndex(null);
        setValue(savedDraft);
      }
    }
  };

  const moveCursor = (pos: number) => {
    const el = inputRef.current;
    if (el) el.setSelectionRange(pos, pos);
  };

  const handleSearchKey = (event: KeyboardEvent<HTMLInputElement>): boolean => {
    if (!search) return false;
    const k = event.key.toLowerCase();
    if (event.ctrlKey && k === 'r') {
      event.preventDefault();
      setSearch({ ...search, offset: Math.min(search.offset + 1, Math.max(0, searchMatches.length - 1)) });
      return true;
    }
    if (event.key === 'Escape' || (event.ctrlKey && (k === 'g' || k === 'c'))) {
      event.preventDefault();
      exitSearch(false);
      return true;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (searchMatch !== null) submit(searchMatch);
      else exitSearch(false);
      return true;
    }
    if (['Tab', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'End', 'Home'].includes(event.key) || (event.ctrlKey && (k === 'a' || k === 'e'))) {
      event.preventDefault();
      exitSearch(true);
      return true;
    }
    return false;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (handleSearchKey(event)) return;
    if (event.ctrlKey && !event.altKey && !event.metaKey) {
      const k = event.key.toLowerCase();
      if (k === 'r') {
        event.preventDefault();
        if (running || disabled) return;
        setCandidates([]);
        setSearch({ query: '', offset: 0 });
        return;
      }
      if (k === 'a') {
        event.preventDefault();
        moveCursor(0);
        return;
      }
      if (k === 'e') {
        event.preventDefault();
        moveCursor(value.length);
        return;
      }
      if (k === 'c') {
        event.preventDefault();
        if (running) {
          onCancel();
        } else {
          setValue('');
          setCandidates([]);
          setHistIndex(null);
        }
        return;
      }
      if (k === 'l') {
        event.preventDefault();
        onClear();
        return;
      }
      if (k === 'u') {
        event.preventDefault();
        setValue('');
        setCandidates([]);
        return;
      }
      if (k === 'b') {
        event.preventDefault();
        onToggleSidebar();
        return;
      }
    }

    if (event.altKey && (event.key === '=' || event.key === '+')) {
      event.preventDefault();
      onAdjustFontSize(1);
      return;
    }
    if (event.altKey && event.key === '-') {
      event.preventDefault();
      onAdjustFontSize(-1);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      submit();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      triggerTabComplete();
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      browseHistory('up');
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      browseHistory('down');
      return;
    }
    if ((event.key === 'ArrowRight' || event.key === 'End') && ghost) {
      const el = inputRef.current;
      if (el && el.selectionStart === value.length && el.selectionEnd === value.length) {
        event.preventDefault();
        setValue(value + ghost);
        setCandidates([]);
      }
    }
  };

  const pretty = prettyPath(cwd, shell.home);

  return (
    <div className="space-y-1.5">
      <AnimatePresence>
        {candidates.length > 0 && (
          <motion.div
            role="status"
            aria-label="Autocomplete suggestions"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.14 }}
            className="ft-glass font-mono-term flex flex-wrap gap-1.5 rounded-xl border px-3 py-1.5 text-xs"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Matches:
            </span>
            {candidates.slice(0, 14).map((cand) => (
              <button
                key={cand}
                type="button"
                onClick={() => {
                  const idx = value.lastIndexOf(' ');
                  const prefix = idx === -1 ? '' : value.slice(0, idx + 1);
                  setValue(prefix + cand + (cand.endsWith('/') ? '' : ' '));
                  setCandidates([]);
                  inputRef.current?.focus();
                }}
                className="cursor-pointer rounded-md px-1.5 py-0.5 transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: cand.endsWith('/') ? 'var(--tone-dir)' : 'var(--accent)' }}
              >
                {cand}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {search && (
          <motion.div
            role="status"
            aria-live="polite"
            aria-label="Reverse history search"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.14 }}
            className="ft-glass font-mono-term flex min-w-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs"
            style={{ borderColor: 'var(--accent-border)' }}
          >
            <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden="true" />
            <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
              reverse-i-search
            </span>
            <span className="min-w-0 flex-1 truncate" style={{ color: searchMatch ? 'var(--text-primary)' : 'var(--tone-error)' }}>
              {searchMatch === null ? (
                search.query ? 'no match' : 'type to search history'
              ) : (
                <HighlightedMatch text={searchMatch} query={search.query} />
              )}
            </span>
            {searchMatches.length > 1 && (
              <span className="shrink-0 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {Math.min(search.offset, searchMatches.length - 1) + 1}/{searchMatches.length}
              </span>
            )}
            <span className="hidden shrink-0 sm:inline" style={{ color: 'var(--text-muted)' }}>
              ⏎ run · Tab edit · Ctrl+R older · Esc cancel
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <div
        className="font-mono-term flex items-center gap-1.5 rounded-xl border px-3 py-2 transition-all duration-200"
        style={{
          background: focused ? 'color-mix(in srgb, var(--bg-surface) 82%, transparent)' : 'transparent',
          borderColor: focused ? 'var(--accent-border)' : 'var(--border-subtle)',
          boxShadow: focused ? '0 0 0 1px var(--accent-soft), 0 8px 24px rgba(0,0,0,0.16)' : 'none',
        }}
      >
        <label htmlFor="foxterm-input" className="shrink-0 select-none">
          <span className="font-semibold" style={{ color: 'var(--accent)' }}>
            {shell.user}@{shell.hostname}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>:</span>
          <span className="font-medium" style={{ color: 'var(--tone-dir)' }}>
            {pretty}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>$</span>
        </label>

        <div className="relative min-w-0 flex-1">
          {/* Ghost suggestion overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre"
          >
            <span className="invisible">{search ? search.query : value}</span>
            {ghost && <span style={{ color: 'var(--text-muted)', opacity: 0.65 }}>{ghost}</span>}
            {!running && !disabled && focused && value.length === 0 && !search && (
              <span
                className="cursor-blink ft-cursor-glow inline-block h-[1.1em] w-[0.55em]"
                style={{ background: 'var(--accent)' }}
              />
            )}
          </div>

          <input
            ref={inputRef}
            id="foxterm-input"
            type="text"
            autoFocus
            value={search ? search.query : value}
            disabled={disabled}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              if (search) exitSearch(true);
            }}
            onChange={(e) => {
              if (search) {
                setSearch({ query: e.target.value, offset: 0 });
                return;
              }
              setValue(e.target.value);
              setHistIndex(null);
              setCandidates([]);
            }}
            onKeyDown={handleKeyDown}
            placeholder={running ? 'Running command… press Ctrl+C to cancel' : search ? 'search history…' : ''}
            aria-label="Terminal command input"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            className="w-full bg-transparent outline-none"
            style={{
              color: 'var(--text-primary)',
              caretColor: value.length > 0 || search ? 'var(--accent)' : 'transparent',
            }}
          />
        </div>

        {running ? (
          <button
            type="button"
            onClick={onCancel}
            title="Cancel running command (Ctrl+C)"
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--tone-error)',
              color: 'var(--tone-error)',
            }}
          >
            <Square className="h-3 w-3" aria-hidden="true" />
            Stop
          </button>
        ) : (
          <button
            type="button"
            onClick={() => submit()}
            title="Run command (Enter)"
            aria-label="Run command"
            className="inline-flex shrink-0 cursor-pointer items-center rounded-md border p-1 sm:hidden"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent)',
            }}
          >
            <CornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Compact mobile helper strip */}
      <div className="flex items-center gap-1.5 sm:hidden" role="group" aria-label="Touch terminal keys">
        {[
          { label: 'Tab', action: triggerTabComplete },
          {
            label: 'Search',
            action: () => {
              setSearch({ query: '', offset: 0 });
              inputRef.current?.focus();
            },
          },
          { label: '↑', action: () => browseHistory('up') },
          { label: '↓', action: () => browseHistory('down') },
          { label: 'Ctrl+C', action: () => (running ? onCancel() : setValue('')) },
          { label: 'Clear', action: onClear },
        ].map((btn) => (
          <button
            key={btn.label}
            type="button"
            onClick={btn.action}
            className="font-mono-term cursor-pointer rounded border px-2 py-0.5 text-[11px]"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {btn.label}
          </button>
        ))}
      </div>
    </div>
  );
});

function HighlightedMatch({ text, query }: { text: string; query: string }) {
  const idx = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded-sm px-0.5" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </>
  );
}
