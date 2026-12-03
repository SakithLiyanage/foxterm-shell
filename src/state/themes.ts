import type { ThemeInfo } from '../core/types';

export interface ThemeDefinition extends ThemeInfo {
  swatches: [string, string, string];
}

export const THEMES: readonly ThemeDefinition[] = [
  {
    id: 'ember',
    name: 'Ember Fox',
    mode: 'dark',
    description: 'Near-black slate with a warm fox-orange accent',
    swatches: ['#0b0d10', '#161b22', '#f97316'],
  },
  {
    id: 'daylight',
    name: 'Daylight Paper',
    mode: 'light',
    description: 'Crisp warm paper with high-contrast ink and copper',
    swatches: ['#faf8f5', '#ffffff', '#ea580c'],
  },
  {
    id: 'mozkit',
    name: 'MozKit Pulse',
    mode: 'dark',
    description: 'Carbon terminal accented with SLIIT MozKit #ff4b0c orange',
    swatches: ['#09090b', '#141418', '#ff4b0c'],
  },
  {
    id: 'midnight',
    name: 'Midnight Ink',
    mode: 'dark',
    description: 'Deep navy slate with amber-gold and sky highlights',
    swatches: ['#0a0f1c', '#121a2d', '#f59e0b'],
  },
  {
    id: 'forest',
    name: 'Pine Den',
    mode: 'dark',
    description: 'Quiet dark moss with emerald and warm rust accents',
    swatches: ['#0b120e', '#131f18', '#fb923c'],
  },
];

export const DEFAULT_THEME_ID = 'ember';

export function isValidTheme(id: string): boolean {
  return THEMES.some((t) => t.id === id);
}
