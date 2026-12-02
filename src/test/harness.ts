import { createRegistry } from '../commands';
import { linesToPlain } from '../core/output';
import { CancelledError, Shell } from '../core/shell';
import type { Line, NewOutputBlock, OutputBlock, ShellHost, UiBridge, WidgetBlock, WidgetData } from '../core/types';
import { createDefaultFs } from '../fs/defaultFs';
import { THEMES } from '../state/themes';

export interface TestShellHarness {
  shell: Shell;
  blocks: OutputBlock[];
  theme: () => string;
  fontSize: () => number;
  ended: () => boolean;
  resetRequested: () => boolean;
  /** Plain text of blocks produced since the last call (or all blocks). */
  run: (input: string, signal?: AbortSignal) => Promise<{ code: number; output: string; blocks: OutputBlock[] }>;
}

export function createTestShell(options: { now?: () => number; random?: () => number; instantSleep?: boolean } = {}): TestShellHarness {
  let idSeq = 1;
  const blocks: OutputBlock[] = [];
  let currentTheme = 'ember';
  let currentFontSize = 14;
  let sessionEnded = false;
  let resetReq = false;

  const ui: UiBridge = {
    listThemes: () => THEMES.map(({ id, name, mode, description }) => ({ id, name, mode, description })),
    getTheme: () => currentTheme,
    setTheme: (id) => {
      if (!THEMES.some((t) => t.id === id)) return false;
      currentTheme = id;
      return true;
    },
    getFontSize: () => currentFontSize,
    setFontSize: (px) => {
      currentFontSize = px;
    },
    endSession: () => {
      sessionEnded = true;
    },
    exportTranscript: () => 'foxterm-transcript-test.txt',
    requestFsReset: () => {
      resetReq = true;
    },
    startDemo: () => {},
    toggleSidebar: () => {},
  };

  const host: ShellHost = {
    append(block: NewOutputBlock): string {
      const id = `t-${idSeq++}`;
      blocks.push({ ...block, id } as OutputBlock);
      return id;
    },
    appendLines(blockId: string, lines: Line[]): void {
      const b = blocks.find((x) => x.id === blockId);
      if (b && b.kind === 'text') b.lines.push(...lines);
    },
    patchWidget(blockId: string, widget: WidgetData, extra?: Partial<Pick<WidgetBlock, 'active'>>): void {
      const idx = blocks.findIndex((x) => x.id === blockId);
      const existing = blocks[idx];
      if (existing && existing.kind === 'widget') {
        blocks[idx] = { ...existing, widget, ...extra };
      }
    },
    patchCommand(blockId, patch): void {
      const idx = blocks.findIndex((x) => x.id === blockId);
      const existing = blocks[idx];
      if (existing && existing.kind === 'command') {
        blocks[idx] = { ...existing, ...patch };
      }
    },
    clear(): void {
      blocks.length = 0;
    },
    ui,
  };

  const now = options.now ?? (() => Date.UTC(2026, 11, 10, 12, 0, 0));
  const fs = createDefaultFs(now);
  const sleep =
    options.instantSleep === false
      ? undefined
      : async (_ms: number, signal: AbortSignal) => {
          if (signal.aborted) throw new CancelledError();
          await Promise.resolve();
          if (signal.aborted) throw new CancelledError();
        };

  const shell = new Shell({
    fs,
    host,
    registry: createRegistry(),
    now,
    startedAt: now() - 65_000,
    random: options.random ?? (() => 0.4),
    sleep,
  });

  return {
    shell,
    blocks,
    theme: () => currentTheme,
    fontSize: () => currentFontSize,
    ended: () => sessionEnded,
    resetRequested: () => resetReq,
    async run(input: string, signal?: AbortSignal) {
      const start = blocks.length;
      const code = await shell.run(input, signal);
      const added = blocks.slice(start);
      const output = added
        .filter((b): b is Extract<OutputBlock, { kind: 'text' }> => b.kind === 'text')
        .map((b) => linesToPlain(b.lines))
        .join('\n');
      return { code, output, blocks: added };
    },
  };
}
