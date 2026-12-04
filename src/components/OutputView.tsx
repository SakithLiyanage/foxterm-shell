import { motion } from 'framer-motion';
import { Check, CheckCircle2, Copy, RotateCw, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { linesToPlain } from '../core/output';
import type { CommandEchoBlock, Line, OutputBlock, Span, Tone } from '../core/types';
import { EditorPanel } from './EditorPanel';
import { MoxyCard } from './MoxyCard';
import { MozkitPanel } from './MozkitPanel';
import { ProgressCard } from './ProgressCard';
import { WelcomeCard } from './WelcomeCard';

interface OutputViewProps {
  blocks: readonly OutputBlock[];
  onRunCommand: (command: string) => void;
  onResolveInteractive: (blockId: string, result: unknown) => void;
  onCopySuccess?: (label: string) => void;
}

const TONE_COLOR: Record<Tone, string> = {
  default: 'var(--text-primary)',
  muted: 'var(--text-muted)',
  accent: 'var(--accent)',
  success: 'var(--tone-success)',
  warning: 'var(--tone-warning)',
  error: 'var(--tone-error)',
  info: 'var(--tone-info)',
  dir: 'var(--tone-dir)',
  file: 'var(--tone-file)',
  exec: 'var(--tone-exec)',
  string: 'var(--tone-string)',
  number: 'var(--tone-number)',
  keyword: 'var(--tone-keyword)',
  mozkit: 'var(--tone-mozkit)',
};

function RenderSpan({ item, onRunCommand }: { item: Span; onRunCommand: (cmd: string) => void }) {
  const color = TONE_COLOR[item.tone ?? 'default'];
  const weight = item.bold ? 600 : undefined;

  if (item.href) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        className="underline decoration-dotted underline-offset-2 transition-opacity hover:decoration-solid hover:opacity-90"
        style={{ color, fontWeight: weight }}
      >
        {item.text}
      </a>
    );
  }

  if (item.command) {
    return (
      <button
        type="button"
        onClick={() => onRunCommand(item.command as string)}
        title={`Run: ${item.command}`}
        className="inline cursor-pointer rounded px-0.5 text-left underline decoration-dotted underline-offset-2 transition-colors hover:bg-[var(--bg-hover)] hover:decoration-solid"
        style={{ color, fontWeight: weight }}
      >
        {item.text}
      </button>
    );
  }

  return <span style={{ color, fontWeight: weight }}>{item.text}</span>;
}

function RenderLine({ line, onRunCommand }: { line: Line; onRunCommand: (cmd: string) => void }) {
  if (line.length === 0) return <div className="h-[1.35em]" aria-hidden="true" />;
  return (
    <div className="whitespace-pre-wrap break-words leading-[1.52]">
      {line.map((item, idx) => (
        <RenderSpan key={idx} item={item} onRunCommand={onRunCommand} />
      ))}
    </div>
  );
}

type Group =
  | { kind: 'standalone'; block: OutputBlock }
  | { kind: 'commandGroup'; command: CommandEchoBlock; outputs: OutputBlock[] };

function groupBlocks(blocks: readonly OutputBlock[]): Group[] {
  const groups: Group[] = [];
  for (const block of blocks) {
    if (block.kind === 'command') {
      groups.push({ kind: 'commandGroup', command: block, outputs: [] });
      continue;
    }
    const last = groups[groups.length - 1];
    if (last && last.kind === 'commandGroup') {
      last.outputs.push(block);
    } else {
      groups.push({ kind: 'standalone', block });
    }
  }
  return groups;
}

function formatMs(ms?: number): string | null {
  if (ms === undefined) return null;
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function renderOutputBlock(
  block: OutputBlock,
  onRunCommand: (cmd: string) => void,
  onResolveInteractive: (blockId: string, result: unknown) => void,
) {
  if (block.kind === 'text') {
    return (
      <div key={block.id} className="space-y-0.5">
        {block.lines.map((l, idx) => (
          <RenderLine key={idx} line={l} onRunCommand={onRunCommand} />
        ))}
      </div>
    );
  }
  if (block.kind === 'widget') {
    const w = block.widget;
    if (w.type === 'banner') return <WelcomeCard key={block.id} version={w.version} onRunCommand={onRunCommand} />;
    if (w.type === 'progress') return <ProgressCard key={block.id} widget={w} />;
    if (w.type === 'moxy') return <MoxyCard key={block.id} widget={w} onRunCommand={onRunCommand} />;
    if (w.type === 'mozkit') {
      return (
        <MozkitPanel
          key={block.id}
          widget={w}
          active={Boolean(block.active)}
          onFinish={(result) => onResolveInteractive(block.id, result)}
        />
      );
    }
    if (w.type === 'editor') {
      return (
        <EditorPanel
          key={block.id}
          widget={w}
          active={Boolean(block.active)}
          onFinish={(result) => onResolveInteractive(block.id, result)}
        />
      );
    }
  }
  return null;
}

function CommandGroupCard({
  command,
  outputs,
  onRunCommand,
  onResolveInteractive,
  onCopySuccess,
}: {
  command: CommandEchoBlock;
  outputs: OutputBlock[];
  onRunCommand: (cmd: string) => void;
  onResolveInteractive: (blockId: string, result: unknown) => void;
  onCopySuccess?: (label: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const failed = command.exitCode !== undefined && command.exitCode !== 0;
  const duration = formatMs(command.durationMs);

  const handleCopy = () => {
    const text = [
      `${command.user}@${command.host}:${command.cwd}$ ${command.input}`,
      ...outputs
        .filter((b): b is Extract<OutputBlock, { kind: 'text' }> => b.kind === 'text')
        .map((b) => linesToPlain(b.lines)),
    ].join('\n');
    void navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    onCopySuccess?.(command.input);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className="group relative rounded-xl border px-3.5 py-2.5 transition-colors"
      style={{
        background: 'color-mix(in srgb, var(--bg-surface) 64%, transparent)',
        borderColor: failed ? 'color-mix(in srgb, var(--tone-error) 35%, var(--border-subtle))' : 'var(--border-subtle)',
      }}
    >
      {/* Left accent rail */}
      <span
        aria-hidden="true"
        className="absolute top-2.5 bottom-2.5 left-0 w-[2px] rounded-r-full transition-opacity"
        style={{
          background: failed
            ? 'var(--tone-error)'
            : command.exitCode === undefined
              ? 'var(--tone-warning)'
              : 'linear-gradient(180deg, var(--accent), var(--accent-2))',
          opacity: failed || command.exitCode === undefined ? 0.9 : 0.45,
        }}
      />

      {/* Header row: prompt + command + metadata + hover actions */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5">
          <span className="shrink-0 select-none">
            <span className="font-semibold" style={{ color: 'var(--accent)' }}>
              {command.user}@{command.host}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>:</span>
            <span className="font-medium" style={{ color: 'var(--tone-dir)' }}>
              {command.cwd}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>$</span>
          </span>
          <span className="break-all font-medium" style={{ color: 'var(--text-primary)' }}>
            {command.input}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 text-[10px]">
          {duration && (
            <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {duration}
            </span>
          )}
          {command.exitCode !== undefined && (
            <span
              className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium"
              style={
                failed
                  ? { background: 'rgba(248, 113, 113, 0.14)', color: 'var(--tone-error)' }
                  : { background: 'rgba(52, 211, 153, 0.12)', color: 'var(--tone-success)' }
              }
            >
              {failed ? (
                <>
                  <XCircle className="h-2.5 w-2.5" aria-hidden="true" />
                  {command.exitCode}
                </>
              ) : (
                <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
              )}
            </span>
          )}

          {command.input.trim() !== '' && (
            <div className="flex items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
              <button
                type="button"
                onClick={handleCopy}
                title="Copy command & output"
                aria-label="Copy block"
                className="cursor-pointer rounded p-1 transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: copied ? 'var(--tone-success)' : 'var(--text-muted)' }}
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => onRunCommand(command.input)}
                title={`Re-run: ${command.input}`}
                aria-label="Re-run command"
                className="cursor-pointer rounded p-1 transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--text-muted)' }}
              >
                <RotateCw className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Block output */}
      {outputs.length > 0 && (
        <div className="mt-2 space-y-1.5 border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
          {outputs.map((child) => renderOutputBlock(child, onRunCommand, onResolveInteractive))}
        </div>
      )}
    </motion.section>
  );
}

export function OutputView({ blocks, onRunCommand, onResolveInteractive, onCopySuccess }: OutputViewProps) {
  const groups = useMemo(() => groupBlocks(blocks), [blocks]);

  return (
    <div className="font-mono-term space-y-2.5 select-text">
      {groups.map((group) => {
        if (group.kind === 'standalone') {
          return renderOutputBlock(group.block, onRunCommand, onResolveInteractive);
        }
        return (
          <CommandGroupCard
            key={group.command.id}
            command={group.command}
            outputs={group.outputs}
            onRunCommand={onRunCommand}
            onResolveInteractive={onResolveInteractive}
            onCopySuccess={onCopySuccess}
          />
        );
      })}
    </div>
  );
}
