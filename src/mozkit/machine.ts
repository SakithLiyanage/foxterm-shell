/**
 * Pure, framework-free state machine for the interactive MozKit selector.
 * Keyboard model follows MozKit's footer: ↑/k up, ↓/j down, enter select,
 * / search, esc back, ctrl+c quit — plus MozKit's "press ENTER 3 times to
 * continue" confirmation before a script runs.
 */
import type { MozkitProfile, MozkitResult } from '../core/types';

export type MozkitScreen = 'list' | 'confirm' | 'running' | 'summary' | 'closed';

export interface MozkitState {
  profiles: MozkitProfile[];
  screen: MozkitScreen;
  index: number;
  query: string;
  searching: boolean;
  profileId: string | null;
  enterCount: number;
  /** Number of completed actions while running / in the summary. */
  step: number;
  notice: string | null;
  completedRuns: number;
  result: MozkitResult | null;
}

export const ENTER_PRESSES_REQUIRED = 3;

export type MozkitEvent =
  | { type: 'key'; key: string; ctrl?: boolean }
  | { type: 'tick' };

export function createMozkitState(profiles: MozkitProfile[], initialProfileId?: string): MozkitState {
  const base: MozkitState = {
    profiles,
    screen: 'list',
    index: 0,
    query: '',
    searching: false,
    profileId: null,
    enterCount: 0,
    step: 0,
    notice: null,
    completedRuns: 0,
    result: null,
  };
  if (initialProfileId) {
    const idx = profiles.findIndex((p) => p.id === initialProfileId);
    if (idx !== -1) return { ...base, index: idx, screen: 'confirm', profileId: initialProfileId };
  }
  return base;
}

export function filterProfiles(profiles: MozkitProfile[], query: string): MozkitProfile[] {
  const q = query.trim().toLowerCase();
  if (!q) return profiles;
  return profiles.filter((p) => p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || p.id.includes(q));
}

export function selectedProfile(state: MozkitState): MozkitProfile | null {
  if (state.profileId) return state.profiles.find((p) => p.id === state.profileId) ?? null;
  return filterProfiles(state.profiles, state.query)[state.index] ?? null;
}

function close(state: MozkitState, outcome: MozkitResult['outcome']): MozkitState {
  const profile = state.profileId ? state.profiles.find((p) => p.id === state.profileId) : undefined;
  return {
    ...state,
    screen: 'closed',
    searching: false,
    result: {
      outcome,
      profileId: profile?.id,
      profileTitle: profile?.title,
      stepsCompleted: state.step,
      stepsTotal: profile?.actions.length ?? 0,
    },
  };
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function listKey(state: MozkitState, key: string): MozkitState {
  const visible = filterProfiles(state.profiles, state.query);
  const last = Math.max(visible.length - 1, 0);

  if (state.searching) {
    if (key === 'Escape') return { ...state, searching: false, query: '', index: 0 };
    if (key === 'Enter') return { ...state, searching: false };
    if (key === 'Backspace') return { ...state, query: state.query.slice(0, -1), index: 0 };
    if (key === 'ArrowUp') return { ...state, index: clamp(state.index - 1, 0, last) };
    if (key === 'ArrowDown') return { ...state, index: clamp(state.index + 1, 0, last) };
    if (key.length === 1) return { ...state, query: state.query + key, index: 0 };
    return state;
  }

  switch (key) {
    case 'ArrowUp':
    case 'k':
      return { ...state, index: clamp(state.index - 1, 0, last), notice: null };
    case 'ArrowDown':
    case 'j':
      return { ...state, index: clamp(state.index + 1, 0, last), notice: null };
    case 'Home':
    case 'g':
      return { ...state, index: 0 };
    case 'End':
    case 'G':
      return { ...state, index: last };
    case '/':
      return { ...state, searching: true, notice: null };
    case 'Enter': {
      const profile = visible[state.index];
      if (!profile) return { ...state, notice: 'No script matches your search.' };
      return { ...state, screen: 'confirm', profileId: profile.id, enterCount: 0, step: 0, notice: null };
    }
    case 'Escape':
    case 'q':
      if (state.query) return { ...state, query: '', index: 0 };
      return close(state, 'quit');
    default:
      return state;
  }
}

export function mozkitReducer(state: MozkitState, event: MozkitEvent): MozkitState {
  if (state.screen === 'closed') return state;

  if (event.type === 'tick') {
    if (state.screen !== 'running') return state;
    const profile = selectedProfile(state);
    const total = profile?.actions.length ?? 0;
    const step = state.step + 1;
    if (step >= total) return { ...state, step: total, screen: 'summary', completedRuns: state.completedRuns + 1, notice: null };
    return { ...state, step };
  }

  const { key, ctrl } = event;
  if (ctrl && (key === 'c' || key === 'C')) {
    return close(state, state.screen === 'running' ? 'cancelled' : state.screen === 'summary' ? 'completed' : 'quit');
  }

  switch (state.screen) {
    case 'list':
      return listKey(state, key);
    case 'confirm':
      if (key === 'Enter') {
        const enterCount = state.enterCount + 1;
        if (enterCount >= ENTER_PRESSES_REQUIRED) return { ...state, enterCount, screen: 'running', step: 0 };
        return { ...state, enterCount };
      }
      if (key === 'Escape' || key === 'q' || key === 'Backspace') {
        return { ...state, screen: 'list', profileId: null, enterCount: 0, notice: null };
      }
      return state;
    case 'running':
      if (key === 'Escape' || key === 'q') {
        return { ...state, notice: 'Scripts cannot be stopped midway (just like MozKit). Ctrl+C aborts this simulation.' };
      }
      return state;
    case 'summary':
      if (key === 'Enter' || key === 'Escape' || key === 'Backspace') {
        return { ...state, screen: 'list', profileId: null, enterCount: 0, step: 0, notice: null };
      }
      if (key === 'q') return close(state, 'completed');
      return state;
    default:
      return state;
  }
}
