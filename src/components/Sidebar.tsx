import { motion } from 'framer-motion';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Folder,
  FolderOpen,
  Palette,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatBytes } from '../core/format';
import { CATEGORY_LABELS, type CommandCategory } from '../core/registry';
import type { Shell } from '../core/shell';
import { loadProfiles } from '../mozkit/loader';
import { MOZKIT_REPO_URL, SLIIT_MOZILLA_URL } from '../mozkit/logo';
import type { MotionPref } from '../state/persistence';
import type { SidebarTab } from '../state/store';
import { THEMES } from '../state/themes';

interface SidebarProps {
  shell: Shell;
  cwd: string;
  fsVersion: number;
  statsVersion: number;
  theme: string;
  fontSize: number;
  motionPref: MotionPref;
  tab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  onClose: () => void;
  onRunCommand: (command: string) => void;
  onSelectTheme: (id: string) => void;
  onFontSizeChange: (px: number) => void;
  onMotionChange: (pref: MotionPref) => void;
  onRequestReset: () => void;
  onExport: () => void;
  onStartDemo: () => void;
}

const TABS: ReadonlyArray<{ id: SidebarTab; label: string; Icon: typeof Folder }> = [
  { id: 'files', label: 'Files', Icon: Folder },
  { id: 'commands', label: 'Docs', Icon: BookOpen },
  { id: 'themes', label: 'Look', Icon: Palette },
  { id: 'mozkit', label: 'MozKit', Icon: Wrench },
];

export function Sidebar({
  shell,
  cwd,
  fsVersion,
  statsVersion,
  theme,
  fontSize,
  motionPref,
  tab,
  onTabChange,
  onClose,
  onRunCommand,
  onSelectTheme,
  onFontSizeChange,
  onMotionChange,
  onRequestReset,
  onExport,
  onStartDemo,
}: SidebarProps) {
  return (
    <aside
      aria-label="FOXTERM workspace inspector"
      className="ft-glass flex h-full w-72 shrink-0 flex-col border-l sm:w-80"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      {/* Tabs with shared-layout spring pill */}
      <div className="flex items-center justify-between border-b px-2 py-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
        <div role="tablist" aria-label="Sidebar panels" className="flex items-center gap-1">
          {TABS.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onTabChange(id)}
                className="relative inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors"
                style={{ color: active ? 'var(--accent)' : 'var(--text-secondary)' }}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-lg border"
                    style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent-border)' }}
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sidebar"
          className="cursor-pointer rounded p-1 transition-colors hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-muted)' }}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Tab content */}
      <div className="term-scroll flex-1 overflow-y-auto p-3 text-xs">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15 }}
        >
          {tab === 'files' && (
            <FilesPanel
              shell={shell}
              cwd={cwd}
              fsVersion={fsVersion}
              onRunCommand={onRunCommand}
              onRequestReset={onRequestReset}
            />
          )}
          {tab === 'commands' && <CommandsPanel shell={shell} onRunCommand={onRunCommand} />}
          {tab === 'themes' && (
            <AppearancePanel
              shell={shell}
              statsVersion={statsVersion}
              theme={theme}
              fontSize={fontSize}
              motionPref={motionPref}
              onSelectTheme={onSelectTheme}
              onFontSizeChange={onFontSizeChange}
              onMotionChange={onMotionChange}
              onExport={onExport}
              onStartDemo={onStartDemo}
            />
          )}
          {tab === 'mozkit' && <MozkitSidebarPanel shell={shell} fsVersion={fsVersion} onRunCommand={onRunCommand} />}
        </motion.div>
      </div>
    </aside>
  );
}

function FilesPanel({
  shell,
  cwd,
  fsVersion,
  onRunCommand,
  onRequestReset,
}: {
  shell: Shell;
  cwd: string;
  fsVersion: number;
  onRunCommand: (cmd: string) => void;
  onRequestReset: () => void;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    '/': true,
    '/home': true,
    '/home/fox': true,
    '/home/fox/documents': true,
    '/home/fox/projects': true,
    '/etc': false,
    '/etc/mozkit': false,
  });

  const usage = useMemo(() => {
    void fsVersion;
    return shell.fs.usage();
  }, [shell, fsVersion]);

  const toggle = (path: string) => setExpanded((prev) => ({ ...prev, [path]: !prev[path] }));

  const renderDir = (path: string, depth: number) => {
    if (!shell.fs.isDir(path)) return null;
    const entries = shell.fs.readdir(path);
    return entries.map((entry) => {
      const isDir = entry.node.type === 'dir';
      const isOpen = Boolean(expanded[entry.path]);
      const isCurrent = entry.path === cwd;
      const quote = /\s/.test(entry.path) ? `"${entry.path}"` : entry.path;

      return (
        <div key={entry.path}>
          <div
            className="group flex items-center gap-1 rounded-md py-1 pr-1.5 transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              paddingLeft: `${depth * 12 + 4}px`,
              background: isCurrent ? 'var(--accent-soft)' : undefined,
            }}
          >
            {isDir ? (
              <button
                type="button"
                onClick={() => toggle(entry.path)}
                aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${entry.name}`}
                className="cursor-pointer p-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              </button>
            ) : (
              <span className="inline-block w-4 shrink-0" />
            )}

            <button
              type="button"
              onClick={() => {
                if (isDir) {
                  setExpanded((prev) => ({ ...prev, [entry.path]: true }));
                  onRunCommand(`cd ${quote} && ls`);
                } else {
                  onRunCommand(`cat ${quote}`);
                }
              }}
              className="font-mono-term flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 truncate text-left text-[11px]"
              style={{ color: isCurrent ? 'var(--accent)' : isDir ? 'var(--tone-dir)' : 'var(--text-primary)' }}
              title={isDir ? `cd ${entry.path}` : `cat ${entry.path}`}
            >
              {isDir ? (
                isOpen ? (
                  <FolderOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Folder className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )
              ) : (
                <FileText className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
              )}
              <span className="truncate">{entry.name}</span>
            </button>
          </div>
          {isDir && isOpen && renderDir(entry.path, depth + 1)}
        </div>
      );
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            Virtual Filesystem
          </div>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {usage.files} files · {usage.dirs} dirs · {formatBytes(usage.bytes)}
          </div>
        </div>
        <button
          type="button"
          onClick={onRequestReset}
          title="Restore default virtual filesystem"
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors hover:bg-[var(--bg-hover)]"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Reset
        </button>
      </div>

      <div className="rounded-lg border p-1.5" style={{ background: 'var(--bg-window)', borderColor: 'var(--border-subtle)' }}>
        <div className="font-mono-term px-1.5 pb-1 text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          / (browser sandbox only)
        </div>
        {renderDir('/', 0)}
      </div>
    </div>
  );
}

function CommandsPanel({ shell, onRunCommand }: { shell: Shell; onRunCommand: (cmd: string) => void }) {
  const [query, setQuery] = useState('');
  const commands = useMemo(() => shell.registry.list(), [shell]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        (c.aliases?.some((a) => a.toLowerCase().includes(q)) ?? false),
    );
  }, [commands, query]);

  const categories: CommandCategory[] = ['essentials', 'files', 'text', 'system', 'assistant', 'mozkit', 'fun'];

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter commands…"
          aria-label="Filter command reference"
          className="w-full rounded-lg border py-1.5 pr-2.5 pl-8 text-xs outline-none"
          style={{
            background: 'var(--bg-window)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="py-6 text-center" style={{ color: 'var(--text-muted)' }}>
          No commands match “{query}”.
        </div>
      ) : (
        <div className="space-y-3">
          {categories.map((cat) => {
            const list = filtered.filter((c) => c.category === cat);
            if (list.length === 0) return null;
            return (
              <div key={cat} className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  {CATEGORY_LABELS[cat]}
                </div>
                {list.map((spec) => (
                  <div
                    key={spec.name}
                    className="rounded-lg border p-2"
                    style={{ background: 'var(--bg-window)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onRunCommand(`help ${spec.name}`)}
                        className="font-mono-term cursor-pointer font-semibold hover:underline"
                        style={{ color: 'var(--accent)' }}
                      >
                        {spec.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRunCommand(spec.examples?.[0] ?? spec.name)}
                        className="font-mono-term cursor-pointer rounded px-1.5 py-0.5 text-[10px] transition-colors hover:bg-[var(--bg-hover)]"
                        style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                        title={`Run: ${spec.examples?.[0] ?? spec.name}`}
                      >
                        Run
                      </button>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                      {spec.summary}
                    </p>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AppearancePanel({
  shell,
  statsVersion,
  theme,
  fontSize,
  motionPref,
  onSelectTheme,
  onFontSizeChange,
  onMotionChange,
  onExport,
  onStartDemo,
}: {
  shell: Shell;
  statsVersion: number;
  theme: string;
  fontSize: number;
  motionPref: MotionPref;
  onSelectTheme: (id: string) => void;
  onFontSizeChange: (px: number) => void;
  onMotionChange: (pref: MotionPref) => void;
  onExport: () => void;
  onStartDemo: () => void;
}) {
  void statsVersion;
  const { commandsRun, errors } = shell.stats;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
          Terminal Themes
        </div>
        <div className="space-y-1.5">
          {THEMES.map((t) => {
            const active = t.id === theme;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTheme(t.id)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors"
                style={
                  active
                    ? { background: 'var(--accent-soft)', borderColor: 'var(--accent-border)' }
                    : { background: 'var(--bg-window)', borderColor: 'var(--border-subtle)' }
                }
              >
                <div className="min-w-0">
                  <div className="font-medium" style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}>
                    {t.name}
                  </div>
                  <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {t.mode} · {t.description}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1" aria-hidden="true">
                  {t.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="h-3.5 w-3.5 rounded-full border border-white/15"
                      style={{ background: hex }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor="foxterm-fontsize-slider" className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            Font size
          </label>
          <span className="font-mono-term text-[11px] tabular-nums" style={{ color: 'var(--accent)' }}>
            {fontSize}px
          </span>
        </div>
        <input
          id="foxterm-fontsize-slider"
          type="range"
          min={11}
          max={24}
          value={fontSize}
          onChange={(e) => onFontSizeChange(Number(e.target.value))}
          className="w-full accent-[var(--accent)]"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
            <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} aria-hidden="true" />
            Animations
          </span>
          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {motionPref}
          </span>
        </div>
        <div
          className="grid grid-cols-3 gap-1 rounded-lg border p-1"
          style={{ background: 'var(--bg-window)', borderColor: 'var(--border-subtle)' }}
          role="group"
          aria-label="Animation preference"
        >
          {(['system', 'full', 'reduced'] as const).map((mode) => {
            const active = motionPref === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onMotionChange(mode)}
                className="cursor-pointer rounded-md py-1 text-[11px] font-medium capitalize transition-colors"
                style={
                  active
                    ? { background: 'var(--accent-soft)', color: 'var(--accent)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                {mode}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2 rounded-lg border p-2.5" style={{ background: 'var(--bg-window)', borderColor: 'var(--border-subtle)' }}>
        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
          Session Overview
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Commands</div>
            <div className="font-mono-term text-sm font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {commandsRun}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Errors</div>
            <div className="font-mono-term text-sm font-semibold tabular-nums" style={{ color: errors > 0 ? 'var(--tone-warning)' : 'var(--tone-success)' }}>
              {errors}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onExport}
          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export .txt
        </button>
        <button
          type="button"
          onClick={onStartDemo}
          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-semibold transition-opacity hover:opacity-90"
          style={{ background: 'var(--accent)', color: '#fff' }}
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          Guided Demo
        </button>
      </div>
    </div>
  );
}

function MozkitSidebarPanel({
  shell,
  fsVersion,
  onRunCommand,
}: {
  shell: Shell;
  fsVersion: number;
  onRunCommand: (cmd: string) => void;
}) {
  const { profiles } = useMemo(() => {
    void fsVersion;
    return loadProfiles(shell.fs);
  }, [shell, fsVersion]);

  return (
    <div className="space-y-3">
      <div
        className="rounded-lg border p-3"
        style={{ background: 'var(--bg-window)', borderColor: 'var(--tone-mozkit)' }}
      >
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4" style={{ color: 'var(--tone-mozkit)' }} aria-hidden="true" />
          <span className="font-mono-term text-xs font-bold" style={{ color: 'var(--tone-mozkit)' }}>
            MozKit-Inspired Runner
          </span>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Keyboard-driven setup selector inspired by SLIIT Mozilla’s MozKit (declarative TOML profiles, arrow/vim
          navigation, and 3× Enter confirm). Simulation only — never modifies your OS.
        </p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onRunCommand('mozkit')}
            className="cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold"
            style={{ background: 'var(--tone-mozkit)', color: '#fff' }}
          >
            Launch mozkit
          </button>
          <button
            type="button"
            onClick={() => onRunCommand('mozkit about')}
            className="cursor-pointer rounded-md border px-2.5 py-1 text-[11px]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            About
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          TOML Profiles (/etc/mozkit/scripts)
        </div>
        {profiles.map((p) => (
          <div
            key={p.id}
            className="rounded-lg border p-2.5"
            style={{ background: 'var(--bg-window)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                {p.title}
              </span>
              <span className="font-mono-term text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {p.actions.length} steps
              </span>
            </div>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              {p.description}
            </p>
            <div className="mt-2 flex gap-1.5">
              <button
                type="button"
                onClick={() => onRunCommand(`mozkit run ${p.id}`)}
                className="font-mono-term cursor-pointer rounded px-2 py-0.5 text-[10px] font-medium"
                style={{ background: 'var(--accent-soft)', color: 'var(--tone-mozkit)' }}
              >
                Simulate
              </button>
              <button
                type="button"
                onClick={() => onRunCommand(`mozkit show ${p.id}`)}
                className="font-mono-term cursor-pointer rounded px-2 py-0.5 text-[10px]"
                style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
              >
                Inspect TOML
              </button>
              <button
                type="button"
                onClick={() => onRunCommand(`edit ${p.source}`)}
                className="font-mono-term cursor-pointer rounded px-2 py-0.5 text-[10px]"
                style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
              >
                Edit
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-1 border-t pt-2.5 text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
        <a
          href={MOZKIT_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 hover:underline"
          style={{ color: 'var(--tone-info)' }}
        >
          Mozilla-Campus-Club-of-SLIIT/mozkit
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
        <div style={{ color: 'var(--text-muted)' }}>
          Attribution:{' '}
          <a href={SLIIT_MOZILLA_URL} target="_blank" rel="noopener noreferrer" className="hover:underline">
            Mozilla Campus Club of SLIIT
          </a>{' '}
          (MPL-2.0)
        </div>
      </div>
    </div>
  );
}
