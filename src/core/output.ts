import type { Line, Span, Tone } from './types';

export function span(text: string, tone?: Tone, extra: Partial<Omit<Span, 'text' | 'tone'>> = {}): Span {
  return tone ? { text, tone, ...extra } : { text, ...extra };
}

export function cmd(command: string, label = command): Span {
  return { text: label, tone: 'accent', command };
}

export function link(text: string, href: string): Span {
  return { text, tone: 'info', href };
}

/** Build a line from strings and spans. */
export function line(...parts: Array<Span | string>): Line {
  return parts.map((p) => (typeof p === 'string' ? { text: p } : p));
}

/** Split multi-line text into lines with a single tone. */
export function textToLines(text: string, tone?: Tone): Line[] {
  const rows = text.replace(/\r\n?/g, '\n').split('\n');
  return rows.map((row) => (row === '' ? [] : [span(row, tone)]));
}

export function lineToPlain(l: Line): string {
  return l.map((s) => s.text).join('');
}

export function linesToPlain(lines: Line[]): string {
  return lines.map(lineToPlain).join('\n');
}
