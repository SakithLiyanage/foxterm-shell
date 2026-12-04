import { FileEdit, Save, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatBytes } from '../core/format';
import type { EditorResult, EditorWidget } from '../core/types';

interface EditorPanelProps {
  widget: EditorWidget;
  active: boolean;
  onFinish: (result: EditorResult) => void;
}

const encoder = new TextEncoder();

export function EditorPanel({ widget, active, onFinish }: EditorPanelProps) {
  const [content, setContent] = useState(widget.initialContent);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const reportedRef = useRef(false);

  const dirty = content !== widget.initialContent;
  const lineCount = content === '' ? 1 : content.replace(/\r\n?/g, '\n').split('\n').length;
  const bytes = encoder.encode(content).length;

  useEffect(() => {
    if (active) {
      textareaRef.current?.focus();
    }
  }, [active]);

  const finish = (saved: boolean) => {
    if (reportedRef.current) return;
    reportedRef.current = true;
    onFinish({ saved, content, bytes, lines: lineCount });
  };

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        event.stopPropagation();
        finish(true);
        return;
      }
      if ((event.ctrlKey && event.key.toLowerCase() === 'x') || event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        finish(false);
        return;
      }
      if (event.ctrlKey && event.key.toLowerCase() === 'c') {
        event.preventDefault();
        event.stopPropagation();
        finish(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  if (!active || widget.finished) {
    const fin = widget.finished;
    return (
      <div
        className="my-1.5 flex max-w-3xl flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <FileEdit className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <span className="font-mono-term font-semibold" style={{ color: 'var(--text-primary)' }}>
            {widget.displayPath}
          </span>
          <span style={{ color: fin?.saved ? 'var(--tone-success)' : 'var(--text-muted)' }}>
            {fin?.saved
              ? `Saved (${fin.lines} lines, ${formatBytes(fin.bytes)})`
              : 'Closed without saving'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label={`FOXTERM editor for ${widget.displayPath}`}
      className="my-2 max-w-3xl overflow-hidden rounded-xl border"
      style={{
        background: 'var(--bg-surface)',
        borderColor: 'var(--accent-border)',
        boxShadow: '0 0 0 1px rgba(249, 115, 22, 0.16)',
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2 text-xs"
        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <FileEdit className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <span className="font-mono-term font-semibold" style={{ color: 'var(--text-primary)' }}>
            {widget.displayPath}
          </span>
          {widget.isNew && (
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-medium"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              new file
            </span>
          )}
          {dirty && (
            <span className="text-[11px]" style={{ color: 'var(--tone-warning)' }}>
              ● modified
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => finish(true)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
            style={{ background: 'var(--accent)' }}
          >
            <Save className="h-3 w-3" aria-hidden="true" />
            Save (Ctrl+S)
          </button>
          <button
            type="button"
            onClick={() => finish(false)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors hover:bg-[var(--bg-hover)]"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
          >
            <X className="h-3 w-3" aria-hidden="true" />
            Cancel (Esc)
          </button>
        </div>
      </div>

      <textarea
        ref={textareaRef}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        aria-label={`Edit content of ${widget.displayPath}`}
        spellCheck={false}
        rows={12}
        className="font-mono-term block w-full resize-y border-0 p-3.5 text-xs leading-relaxed outline-none"
        style={{
          background: 'var(--bg-window)',
          color: 'var(--text-primary)',
          caretColor: 'var(--accent)',
        }}
      />

      <div
        className="font-mono-term flex flex-wrap items-center justify-between gap-2 border-t px-3.5 py-1.5 text-[11px]"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        <span>
          <strong style={{ color: 'var(--text-secondary)' }}>Ctrl+S</strong>: save ·{' '}
          <strong style={{ color: 'var(--text-secondary)' }}>Esc / Ctrl+X</strong>: exit without saving
        </span>
        <span className="tabular-nums">
          {lineCount} {lineCount === 1 ? 'line' : 'lines'} · {formatBytes(bytes)}
        </span>
      </div>
    </div>
  );
}
