import { useEffect, useState } from 'react';
import { formatDuration } from '../core/format';
import type { Shell } from '../core/shell';
import { HOME } from '../fs/defaultFs';
import { prettyPath } from '../fs/path';

interface StatusBarProps {
  shell: Shell;
  cwd: string;
  fsVersion: number;
  statsVersion: number;
  running: boolean;
  demoRunning: boolean;
  onStopDemo: () => void;
}

export function StatusBar({ shell, cwd, fsVersion, statsVersion, running, demoRunning, onStopDemo }: StatusBarProps) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 5000);
    return () => clearInterval(id);
  }, []);

  void fsVersion;
  void statsVersion;
  void tick;

  const usage = shell.fs.usage();
  const uptime = formatDuration(shell.now() - shell.startedAt);

  return (
    <footer
      className="font-mono-term flex h-7 shrink-0 items-center justify-between gap-3 border-t px-3 text-[11px] select-none"
      style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="inline-flex items-center gap-1.5">
          <span
            className={`relative h-2 w-2 rounded-full ${running ? 'ft-ping' : ''}`}
            style={{ background: running ? 'var(--tone-warning)' : 'var(--tone-success)' }}
            aria-hidden="true"
          />
          <span style={{ color: 'var(--text-secondary)' }}>{running ? 'running' : 'ready'}</span>
        </span>
        <span className="hidden truncate sm:inline" style={{ color: 'var(--tone-dir)' }}>
          {prettyPath(cwd, HOME)}
        </span>
        <span className="hidden md:inline">
          virtual sandbox · {usage.files} files
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-3 tabular-nums">
        {demoRunning && (
          <button
            type="button"
            onClick={onStopDemo}
            className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            Demo running · Stop
          </button>
        )}
        <span>{shell.stats.commandsRun} cmds</span>
        <span className="hidden sm:inline">up {uptime}</span>
      </div>
    </footer>
  );
}
