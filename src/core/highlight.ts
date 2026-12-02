/**
 * Minimal, safe syntax highlighter for `cat` output. It only produces Span
 * objects (rendered as React text nodes) — never HTML strings.
 */
import type { Line, Span, Tone } from './types';

type Lang = 'js' | 'py' | 'json' | 'toml' | 'md' | 'sh' | 'plain';

const KEYWORDS: Record<Exclude<Lang, 'plain' | 'md' | 'json'>, Set<string>> = {
  js: new Set(['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'import', 'export', 'from', 'default', 'class', 'new', 'async', 'await', 'type', 'interface', 'true', 'false', 'null', 'undefined']),
  py: new Set(['def', 'return', 'if', 'elif', 'else', 'for', 'while', 'import', 'from', 'as', 'class', 'with', 'try', 'except', 'True', 'False', 'None', 'and', 'or', 'not', 'in', 'is', 'lambda', 'print']),
  toml: new Set(['true', 'false']),
  sh: new Set(['export', 'alias', 'if', 'then', 'fi', 'echo', 'for', 'do', 'done']),
};

export function detectLanguage(path: string): Lang {
  const ext = path.toLowerCase().split('.').pop() ?? '';
  if (['js', 'ts', 'tsx', 'jsx', 'mjs'].includes(ext)) return 'js';
  if (ext === 'py') return 'py';
  if (ext === 'json') return 'json';
  if (ext === 'toml') return 'toml';
  if (ext === 'md') return 'md';
  if (['sh', 'bash', 'zsh'].includes(ext) || path.endsWith('rc')) return 'sh';
  return 'plain';
}

const TOKEN = /("(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|`[^`]*`?|\b\d+(?:\.\d+)?\b|[A-Za-z_][A-Za-z0-9_]*|\s+|.)/g;

function highlightCodeLine(text: string, lang: Exclude<Lang, 'plain' | 'md'>): Line {
  const commentMarker = lang === 'js' ? '//' : '#';
  let code = text;
  let comment = '';
  const idx = findComment(text, commentMarker);
  if (idx !== -1 && lang !== 'json') {
    code = text.slice(0, idx);
    comment = text.slice(idx);
  }
  const spans: Span[] = [];
  const keywords = lang === 'json' ? new Set(['true', 'false', 'null']) : KEYWORDS[lang];
  const tokens = code.match(TOKEN) ?? [];
  tokens.forEach((tok, i) => {
    let tone: Tone | undefined;
    if (/^["'`]/.test(tok)) {
      const next = tokens.slice(i + 1).find((t) => t.trim() !== '');
      tone = (lang === 'json' || lang === 'toml') && next === ':' ? 'keyword' : 'string';
    } else if (/^\d/.test(tok)) tone = 'number';
    else if (keywords.has(tok)) tone = 'keyword';
    else if (lang === 'toml' && /^[A-Za-z_]/.test(tok) && /^\s*=/.test(tokens.slice(i + 1).join(''))) tone = 'info';
    else if (lang === 'toml' && /^\[/.test(tok)) tone = 'accent';
    pushSpan(spans, tok, tone);
  });
  if (comment) spans.push({ text: comment, tone: 'muted' });
  return spans;
}

function findComment(text: string, marker: string): number {
  let quote: string | null = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if (text.startsWith(marker, i)) return i;
  }
  return -1;
}

function pushSpan(spans: Span[], text: string, tone?: Tone) {
  const last = spans[spans.length - 1];
  if (last && last.tone === tone) last.text += text;
  else spans.push(tone ? { text, tone } : { text });
}

function highlightMarkdownLine(text: string): Line {
  if (/^#{1,6}\s/.test(text)) return [{ text, tone: 'accent', bold: true }];
  if (/^\s*[-*]\s\[[ x]\]/.test(text)) {
    const done = /\[x\]/.test(text);
    return [{ text, tone: done ? 'success' : 'default' }];
  }
  if (/^\s*([-*]|\d+\.)\s/.test(text)) {
    const m = /^(\s*(?:[-*]|\d+\.)\s)(.*)$/.exec(text);
    return [{ text: m?.[1] ?? '', tone: 'accent' }, { text: m?.[2] ?? '' }];
  }
  const spans: Span[] = [];
  for (const part of text.split(/(`[^`]+`)/)) {
    if (!part) continue;
    spans.push(part.startsWith('`') ? { text: part, tone: 'string' } : { text: part });
  }
  return spans;
}

export function highlight(content: string, path: string): Line[] {
  const lang = detectLanguage(path);
  const rows = content.replace(/\r\n?/g, '\n').split('\n');
  if (rows.length > 0 && rows[rows.length - 1] === '') rows.pop();
  return rows.map((row) => {
    if (row === '') return [];
    if (lang === 'plain') return [{ text: row }];
    if (lang === 'md') return highlightMarkdownLine(row);
    return highlightCodeLine(row, lang);
  });
}
