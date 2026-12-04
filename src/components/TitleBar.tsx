import {
  Download,
  Keyboard,
  Minus,
  Moon,
  PanelRight,
  Play,
  Plus,
  Search,
  Square,
  Sun,
} from 'lucide-react';
import { prettyPath } from '../fs/path';
import { HOME } from '../fs/defaultFs';
import { THEMES } from '../state/themes';
import { APP_NAME, APP_TAGLINE } from '../version';

interface TitleBarProps {
  cwd: string;
  theme: string;
  fontSize: number;
  sidebarOpen: boolean;
  demoRunning: boolean;
  onExit: () => void;
  onToggleSidebar: () => void;
  onToggleMaximized: () => void;
  onToggleThemeMode: () => void;
  onAdjustFontSize: (delta: number) => void;
  onExport: () => void;
  onToggleDemo: () => void;
  onOpenShortcuts: () => void;
  onOpenPalette: () => void;
}

export function TitleBar({
  cwd,
  theme,
  fontSize,
  sidebarOpen,
  demoRunning,
  onExit,
  onToggleSidebar,
  onToggleMaximized,
  onToggleThemeMode,
  onAdjustFontSize,
  onExport,
  onToggleDemo,
  onOpenShortcuts,
  onOpenPalette,
}: TitleBarProps) {
  const isLight = THEMES.find((t) => t.id === theme)?.mode === 'light';
  const displayCwd = prettyPath(cwd, HOME);

  return (
    <header
      className="ft-hairline flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3.5 select-none"
      style={{ background: 'color-mix(in srgb, var(--bg-surface) 82%, transparent)', borderColor: 'var(--border-subtle)' }}
    >
      {/* macOS-style window controls + brand */}
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex items-center gap-1.5" role="group" aria-label="Window controls">
          <button
            type="button"
            onClick={onExit}
            title="End session (return to welcome screen)"
            aria-label="End session"
            className="h-3 w-3 cursor-pointer rounded-full bg-[#ff5f56] transition-transform hover:scale-110"
          />
          <button
            type="button"
            onClick={onToggleSidebar}
            title="Toggle sidebar (Ctrl+B)"
            aria-label="Toggle sidebar"
            className="h-3 w-3 cursor-pointer rounded-full bg-[#ffbd2e] transition-transform hover:scale-110"
          />
          <button
            type="button"
            onClick={onToggleMaximized}
            title="Toggle full-viewport window"
            aria-label="Toggle full viewport"
            className="h-3 w-3 cursor-pointer rounded-full bg-[#27c93f] transition-transform hover:scale-110"
          />
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[11px] font-bold"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            🦊
          </span>
          <span className="font-mono-term text-xs font-bold tracking-wider" style={{ color: 'var(--text-primary)' }}>
            {APP_NAME}
          </span>
          <span className="hidden text-xs lg:inline" style={{ color: 'var(--text-muted)' }}>
            — {APP_TAGLINE}
          </span>
          <span
            className="font-mono-term hidden truncate rounded px-1.5 py-0.5 text-[11px] md:inline"
            style={{ background: 'var(--bg-elevated)', color: 'var(--tone-dir)' }}
          >
            {displayCwd}
          </span>
        </div>
      </div>

      {/* Action toolbar */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenPalette}
          title="Open Command Palette (Ctrl+K)"
          aria-label="Open Command Palette"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] transition-colors hover:bg-[var(--bg-hover)]"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <Search className="h-3 w-3" style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <span className="hidden md:inline">Commands</span>
          <kbd
            className="font-mono-term hidden rounded border px-1 text-[10px] sm:inline"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            Ctrl+K
          </kbd>
        </button>
        <button
          type="button"
          onClick={onToggleDemo}
          title={demoRunning ? 'Stop guided demo (Esc)' : 'Run guided interactive demo'}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
          style={
            demoRunning
              ? {
                  background: 'var(--accent-soft)',
                  borderColor: 'var(--accent-border)',
                  color: 'var(--accent)',
                }
              : {
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }
          }
        >
          {demoRunning ? <Square className="h-3 w-3" aria-hidden="true" /> : <Play className="h-3 w-3" aria-hidden="true" />}
          <span className="hidden sm:inline">{demoRunning ? 'Stop demo' : 'Demo'}</span>
        </button>

        <div
          className="hidden items-center rounded-md border sm:flex"
          style={{ borderColor: 'var(--border-subtle)' }}
          role="group"
          aria-label="Font size controls"
        >
          <button
            type="button"
            onClick={() => onAdjustFontSize(-1)}
            disabled={fontSize <= 11}
            title="Decrease font size (Alt+-)"
            aria-label="Decrease font size"
            className="cursor-pointer px-1.5 py-1 transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Minus className="h-3 w-3" aria-hidden="true" />
          </button>
          <span className="font-mono-term px-1 text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {fontSize}
          </span>
          <button
            type="button"
            onClick={() => onAdjustFontSize(1)}
            disabled={fontSize >= 24}
            title="Increase font size (Alt+=)"
            aria-label="Increase font size"
            className="cursor-pointer px-1.5 py-1 transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleThemeMode}
          title={isLight ? 'Switch to dark theme' : 'Switch to light theme'}
          aria-label={isLight ? 'Switch to dark theme' : 'Switch to light theme'}
          className="cursor-pointer rounded-md border p-1.5 transition-colors hover:bg-[var(--bg-hover)]"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          {isLight ? <Moon className="h-3.5 w-3.5" aria-hidden="true" /> : <Sun className="h-3.5 w-3.5" aria-hidden="true" />}
        </button>

        <button
          type="button"
          onClick={onExport}
          title="Export terminal transcript (.txt)"
          aria-label="Export transcript"
          className="hidden cursor-pointer rounded-md border p-1.5 transition-colors hover:bg-[var(--bg-hover)] sm:inline-flex"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Keyboard shortcuts (F1)"
          aria-label="Keyboard shortcuts"
          className="hidden cursor-pointer rounded-md border p-1.5 transition-colors hover:bg-[var(--bg-hover)] md:inline-flex"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleSidebar}
          aria-pressed={sidebarOpen}
          title="Toggle inspector sidebar (Ctrl+B)"
          aria-label="Toggle sidebar"
          className="cursor-pointer rounded-md border p-1.5 transition-colors hover:bg-[var(--bg-hover)]"
          style={
            sidebarOpen
              ? {
                  background: 'var(--accent-soft)',
                  borderColor: 'var(--accent-border)',
                  color: 'var(--accent)',
                }
              : {
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }
          }
        >
          <PanelRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
