/**
 * Safe localStorage persistence for FOXTERM.
 * Every read/write is guarded so private-browsing quota errors or corrupted
 * data never crash the terminal.
 */
import type { ShellStats } from '../core/shell';
import { createDefaultFs, HOME } from '../fs/defaultFs';
import { VirtualFS, type SerializedFs } from '../fs/vfs';
import { DEFAULT_THEME_ID, isValidTheme } from './themes';

export const STORAGE_KEYS = {
  fs: 'foxterm:v1:fs',
  history: 'foxterm:v1:history',
  cwd: 'foxterm:v1:cwd',
  aliases: 'foxterm:v1:aliases',
  vars: 'foxterm:v1:vars',
  stats: 'foxterm:v1:stats',
  prefs: 'foxterm:v1:prefs',
} as const;

export type MotionPref = 'system' | 'full' | 'reduced';

export interface UserPrefs {
  theme: string;
  fontSize: number;
  sidebarOpen: boolean;
  motion: MotionPref;
}

export const DEFAULT_PREFS: UserPrefs = {
  theme: DEFAULT_THEME_ID,
  fontSize: 14,
  sidebarOpen: true,
  motion: 'system',
};

function getStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readJson<T>(key: string, storage?: Storage): T | null {
  const s = getStorage(storage);
  if (!s) return null;
  try {
    const raw = s.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown, storage?: Storage): boolean {
  const s = getStorage(storage);
  if (!s) return false;
  try {
    s.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadFs(storage?: Storage, clock?: () => number): VirtualFS {
  const saved = readJson<SerializedFs>(STORAGE_KEYS.fs, storage);
  if (saved) {
    try {
      return VirtualFS.fromJSON(saved, clock);
    } catch {
      // Fall through to fresh starter filesystem
    }
  }
  return createDefaultFs(clock);
}

export function saveFs(fs: VirtualFS, storage?: Storage): boolean {
  return writeJson(STORAGE_KEYS.fs, fs.toJSON(), storage);
}

export function loadHistory(storage?: Storage): string[] {
  const saved = readJson<unknown>(STORAGE_KEYS.history, storage);
  if (Array.isArray(saved) && saved.every((x): x is string => typeof x === 'string')) {
    return saved.slice(-500);
  }
  return [];
}

export function saveHistory(history: string[], storage?: Storage): boolean {
  return writeJson(STORAGE_KEYS.history, history, storage);
}

export function loadCwd(storage?: Storage): string {
  const saved = readJson<unknown>(STORAGE_KEYS.cwd, storage);
  return typeof saved === 'string' && saved.startsWith('/') ? saved : HOME;
}

export function saveCwd(cwd: string, storage?: Storage): boolean {
  return writeJson(STORAGE_KEYS.cwd, cwd, storage);
}

export function loadAliases(storage?: Storage): Record<string, string> | undefined {
  const saved = readJson<unknown>(STORAGE_KEYS.aliases, storage);
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(saved as Record<string, unknown>)) {
      if (typeof v === 'string') out[k] = v;
    }
    return out;
  }
  return undefined;
}

export function saveAliases(aliases: Record<string, string>, storage?: Storage): boolean {
  return writeJson(STORAGE_KEYS.aliases, aliases, storage);
}

export function loadVars(storage?: Storage): Record<string, string> {
  const saved = readJson<unknown>(STORAGE_KEYS.vars, storage);
  const out: Record<string, string> = {};
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    for (const [k, v] of Object.entries(saved as Record<string, unknown>)) {
      if (typeof v === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) out[k] = v;
    }
  }
  return out;
}

export function saveVars(vars: Record<string, string>, storage?: Storage): boolean {
  return writeJson(STORAGE_KEYS.vars, vars, storage);
}

export function loadStats(storage?: Storage): ShellStats | undefined {
  const saved = readJson<Partial<ShellStats>>(STORAGE_KEYS.stats, storage);
  if (saved && typeof saved.commandsRun === 'number' && typeof saved.errors === 'number' && typeof saved.perCommand === 'object' && saved.perCommand !== null) {
    return { commandsRun: saved.commandsRun, errors: saved.errors, perCommand: saved.perCommand };
  }
  return undefined;
}

export function saveStats(stats: ShellStats, storage?: Storage): boolean {
  return writeJson(STORAGE_KEYS.stats, stats, storage);
}

export function loadPrefs(storage?: Storage): UserPrefs {
  const saved = readJson<Partial<UserPrefs>>(STORAGE_KEYS.prefs, storage);
  if (!saved) return { ...DEFAULT_PREFS };
  return {
    theme: typeof saved.theme === 'string' && isValidTheme(saved.theme) ? saved.theme : DEFAULT_PREFS.theme,
    fontSize: typeof saved.fontSize === 'number' && saved.fontSize >= 11 && saved.fontSize <= 24 ? Math.round(saved.fontSize) : DEFAULT_PREFS.fontSize,
    sidebarOpen: typeof saved.sidebarOpen === 'boolean' ? saved.sidebarOpen : DEFAULT_PREFS.sidebarOpen,
    motion: saved.motion === 'full' || saved.motion === 'reduced' || saved.motion === 'system' ? saved.motion : DEFAULT_PREFS.motion,
  };
}

export function savePrefs(prefs: UserPrefs, storage?: Storage): boolean {
  return writeJson(STORAGE_KEYS.prefs, prefs, storage);
}
