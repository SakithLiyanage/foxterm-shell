import { create } from 'zustand';
import { createRegistry } from '../commands';
import { Shell } from '../core/shell';
import type { Line, NewOutputBlock, OutputBlock, ShellHost, UiBridge, WidgetBlock, WidgetData } from '../core/types';
import { createDefaultFs } from '../fs/defaultFs';
import { APP_VERSION } from '../version';
import {
  loadAliases,
  loadCwd,
  loadFs,
  loadHistory,
  loadPrefs,
  loadStats,
  loadVars,
  saveAliases,
  saveCwd,
  saveFs,
  saveHistory,
  savePrefs,
  saveStats,
  saveVars,
  type MotionPref,
  type UserPrefs,
} from './persistence';
import { isValidTheme, THEMES } from './themes';
import { triggerTranscriptDownload } from './transcript';

export type SidebarTab = 'files' | 'commands' | 'themes' | 'mozkit';

export type ToastTone = 'success' | 'info' | 'warning' | 'error';

export interface Toast {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
}

let nextToastId = 1;

const DEMO_SCRIPT: readonly string[] = [
  'neofetch',
  'ls -la',
  'cat documents/todo.md',
  'calc "sqrt(144) + 2^8"',
  'download --size 14MB fox.zip',
  'moxyai hello',
  'mozkit list',
];

let nextBlockId = 1;
const makeId = () => `blk-${nextBlockId++}`;

export interface TerminalStore {
  shell: Shell;
  blocks: OutputBlock[];
  cwd: string;
  history: string[];
  running: boolean;
  demoRunning: boolean;
  sessionEnded: boolean;
  maximized: boolean;
  fsVersion: number;
  statsVersion: number;

  theme: string;
  fontSize: number;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  motion: MotionPref;

  resetModalOpen: boolean;
  shortcutsModalOpen: boolean;
  paletteOpen: boolean;
  toasts: Toast[];
  /** Whether the cinematic boot sequence is currently playing. */
  booting: boolean;

  /** Programmatic input draft (e.g. clicking a template command). */
  draftInput: string | null;

  runCommand: (input: string) => Promise<number>;
  cancelRunning: () => void;
  clearOutput: () => void;
  resumeSession: () => void;

  setTheme: (id: string) => boolean;
  setFontSize: (px: number) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: (open?: boolean) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  toggleMaximized: () => void;

  openResetModal: () => void;
  closeResetModal: () => void;
  confirmFsReset: () => void;

  openShortcutsModal: () => void;
  closeShortcutsModal: () => void;

  setMotion: (motion: MotionPref) => void;
  setPaletteOpen: (open: boolean) => void;
  pushToast: (toast: Omit<Toast, 'id'>) => void;
  dismissToast: (id: number) => void;
  finishBoot: () => void;

  exportTranscript: () => string | null;
  startDemo: () => void;
  stopDemo: () => void;
  setDraftInput: (value: string | null) => void;
  resolveInteractive: (blockId: string, result: unknown) => void;
}

function initialBlocks(): OutputBlock[] {
  return [{ id: makeId(), kind: 'widget', widget: { type: 'banner', version: APP_VERSION } }];
}

export function createTerminalStore() {
  let activeController: AbortController | null = null;
  let demoController: AbortController | null = null;

  return create<TerminalStore>((set, get) => {
    const prefs = loadPrefs();
    const isNarrow = typeof window !== 'undefined' && window.innerWidth < 1024;
    const initialSidebarOpen = isNarrow ? false : prefs.sidebarOpen;

    const persistPrefs = (patch: Partial<UserPrefs>) => {
      const s = get();
      savePrefs({
        theme: patch.theme ?? s.theme,
        fontSize: patch.fontSize ?? s.fontSize,
        sidebarOpen: patch.sidebarOpen ?? s.sidebarOpen,
        motion: patch.motion ?? s.motion,
      });
    };

    const shouldBoot = (() => {
      if (import.meta.env.MODE === 'test' || typeof window === 'undefined') return false;
      if (new URLSearchParams(window.location.search).has('noboot')) return false;
      try {
        return window.sessionStorage.getItem('foxterm:booted') !== '1';
      } catch {
        return true;
      }
    })();

    const uiBridge: UiBridge = {
      listThemes: () => THEMES.map(({ id, name, mode, description }) => ({ id, name, mode, description })),
      getTheme: () => get().theme,
      setTheme: (id) => get().setTheme(id),
      getFontSize: () => get().fontSize,
      setFontSize: (px) => get().setFontSize(px),
      endSession: () => set({ sessionEnded: true }),
      exportTranscript: () => get().exportTranscript(),
      requestFsReset: () => set({ resetModalOpen: true }),
      startDemo: () => get().startDemo(),
      toggleSidebar: (open) => get().toggleSidebar(open),
    };

    const host: ShellHost = {
      append(block: NewOutputBlock): string {
        const id = makeId();
        const full = { ...block, id } as OutputBlock;
        set((s) => ({ blocks: [...s.blocks.slice(-400), full] }));
        return id;
      },
      appendLines(blockId: string, lines: Line[]): void {
        set((s) => ({
          blocks: s.blocks.map((b) => (b.id === blockId && b.kind === 'text' ? { ...b, lines: [...b.lines, ...lines] } : b)),
        }));
      },
      patchWidget(blockId: string, widget: WidgetData, extra?: Partial<Pick<WidgetBlock, 'active'>>): void {
        set((s) => ({
          blocks: s.blocks.map((b) => (b.id === blockId && b.kind === 'widget' ? { ...b, widget, ...extra } : b)),
        }));
      },
      patchCommand(blockId, patch): void {
        set((s) => ({
          blocks: s.blocks.map((b) => (b.id === blockId && b.kind === 'command' ? { ...b, ...patch } : b)),
        }));
      },
      clear(): void {
        set({ blocks: [] });
      },
      ui: uiBridge,
    };

    const registry = createRegistry();
    const fs = loadFs();
    const shell = new Shell({
      fs,
      host,
      registry,
      history: loadHistory(),
      cwd: loadCwd(),
      aliases: loadAliases(),
      vars: loadVars(),
      stats: loadStats(),
      onChange(change) {
        if (change.fs) {
          saveFs(shell.fs);
          set((s) => ({ fsVersion: s.fsVersion + 1 }));
        }
        if (change.history) {
          saveHistory(shell.history);
          set({ history: [...shell.history] });
        }
        if (change.cwd) {
          saveCwd(shell.cwd);
          set({ cwd: shell.cwd });
        }
        if (change.aliases) saveAliases(shell.aliases);
        if (change.vars) saveVars(shell.vars);
        if (change.stats) {
          saveStats(shell.stats);
          set((s) => ({ statsVersion: s.statsVersion + 1 }));
        }
      },
    });

    const runCommand = async (input: string): Promise<number> => {
      if (get().running) return 0;
      const controller = new AbortController();
      activeController = controller;
      set({ running: true, sessionEnded: false });
      try {
        return await shell.run(input, controller.signal);
      } finally {
        if (activeController === controller) activeController = null;
        set({ running: false, cwd: shell.cwd, history: [...shell.history] });
      }
    };

    return {
      shell,
      blocks: initialBlocks(),
      cwd: shell.cwd,
      history: [...shell.history],
      running: false,
      demoRunning: false,
      sessionEnded: false,
      maximized: false,
      fsVersion: 0,
      statsVersion: 0,

      theme: prefs.theme,
      fontSize: prefs.fontSize,
      sidebarOpen: initialSidebarOpen,
      sidebarTab: 'files',
      motion: prefs.motion,

      resetModalOpen: false,
      shortcutsModalOpen: false,
      paletteOpen: false,
      toasts: [],
      booting: shouldBoot,
      draftInput: null,

      runCommand,

      cancelRunning() {
        const wasDemo = get().demoRunning;
        demoController?.abort();
        demoController = null;
        activeController?.abort();
        set(wasDemo ? { demoRunning: false, draftInput: '' } : { demoRunning: false });
      },

      clearOutput() {
        host.clear();
      },

      resumeSession() {
        set({ sessionEnded: false, blocks: initialBlocks() });
      },

      setTheme(id: string) {
        if (!isValidTheme(id)) return false;
        const changed = get().theme !== id;
        set({ theme: id });
        persistPrefs({ theme: id });
        if (changed) {
          const info = THEMES.find((t) => t.id === id);
          get().pushToast({ tone: 'info', title: `Theme: ${info?.name ?? id}`, description: info?.description });
        }
        return true;
      },

      setFontSize(px: number) {
        const clamped = Math.max(11, Math.min(24, Math.round(px)));
        set({ fontSize: clamped });
        persistPrefs({ fontSize: clamped });
      },

      setSidebarOpen(open: boolean) {
        set({ sidebarOpen: open });
        persistPrefs({ sidebarOpen: open });
      },

      toggleSidebar(open?: boolean) {
        const next = open ?? !get().sidebarOpen;
        set({ sidebarOpen: next });
        persistPrefs({ sidebarOpen: next });
      },

      setSidebarTab(tab: SidebarTab) {
        set({ sidebarTab: tab, sidebarOpen: true });
      },

      toggleMaximized() {
        set((s) => ({ maximized: !s.maximized }));
      },

      openResetModal: () => set({ resetModalOpen: true }),
      closeResetModal: () => set({ resetModalOpen: false }),

      confirmFsReset() {
        const fresh = createDefaultFs();
        shell.replaceFs(fresh);
        set({ resetModalOpen: false });
        host.append({
          kind: 'text',
          lines: [[{ text: '✓ ', tone: 'success', bold: true }, { text: 'Virtual filesystem restored to default layout.' }]],
        });
        get().pushToast({ tone: 'success', title: 'Filesystem restored', description: 'Starter layout is back in /home/fox.' });
      },

      openShortcutsModal: () => set({ shortcutsModalOpen: true }),
      closeShortcutsModal: () => set({ shortcutsModalOpen: false }),

      setMotion(motion: MotionPref) {
        set({ motion });
        persistPrefs({ motion });
      },

      setPaletteOpen: (open: boolean) => set({ paletteOpen: open }),

      pushToast(toast) {
        const id = nextToastId++;
        set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
        setTimeout(() => get().dismissToast(id), 3200);
      },

      dismissToast(id: number) {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      },

      finishBoot() {
        try {
          window.sessionStorage.setItem('foxterm:booted', '1');
        } catch {
          // sessionStorage unavailable (sandboxed iframe) — ignore
        }
        set({ booting: false });
      },

      exportTranscript: () => {
        const filename = triggerTranscriptDownload(get().blocks);
        if (filename) get().pushToast({ tone: 'info', title: 'Transcript exported', description: filename });
        return filename;
      },

      startDemo() {
        if (get().demoRunning) return;
        const controller = new AbortController();
        demoController = controller;
        set({ demoRunning: true, sessionEnded: false });

        void (async () => {
          const wait = (ms: number) =>
            new Promise<void>((resolve, reject) => {
              if (controller.signal.aborted) {
                reject(new Error('aborted'));
                return;
              }
              const t = setTimeout(resolve, ms);
              controller.signal.addEventListener(
                'abort',
                () => {
                  clearTimeout(t);
                  reject(new Error('aborted'));
                },
                { once: true },
              );
            });

          try {
            host.append({
              kind: 'text',
              lines: [
                [
                  { text: '▶ Guided Demo Mode ', tone: 'accent', bold: true },
                  { text: '— showcasing FOXTERM commands automatically. Press Esc or Ctrl+C to stop.', tone: 'muted' },
                ],
              ],
            });
            for (const step of DEMO_SCRIPT) {
              if (controller.signal.aborted) break;
              await wait(500);
              // Wait if a command is still finishing
              while (get().running && !controller.signal.aborted) await wait(120);
              if (controller.signal.aborted) break;
              // Typewriter effect into the real prompt
              for (let i = 1; i <= step.length; i++) {
                set({ draftInput: step.slice(0, i) });
                await wait(28 + Math.round(Math.random() * 30));
              }
              await wait(260);
              set({ draftInput: '' });
              await runCommand(step);
            }
            if (!controller.signal.aborted) {
              host.append({
                kind: 'text',
                lines: [
                  [
                    { text: '✓ Demo complete! ', tone: 'success', bold: true },
                    { text: 'Try typing ' },
                    { text: 'mozkit', tone: 'mozkit', command: 'mozkit', bold: true },
                    { text: ' to experience the interactive keyboard setup selector.' },
                  ],
                ],
              });
            }
          } catch {
            // Cancelled cleanly
          } finally {
            if (demoController === controller) demoController = null;
            set({ demoRunning: false });
          }
        })();
      },

      stopDemo() {
        demoController?.abort();
        demoController = null;
        activeController?.abort();
        set({ demoRunning: false, draftInput: '' });
      },

      setDraftInput: (value) => set({ draftInput: value }),

      resolveInteractive(blockId: string, result: unknown) {
        shell.resolveInteractive(blockId, result);
      },
    };
  });
}

export const useTerminalStore = createTerminalStore();
