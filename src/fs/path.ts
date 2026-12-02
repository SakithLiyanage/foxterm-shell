/** POSIX-style path helpers for the virtual filesystem (always '/' separated). */

export const ROOT = '/';

/** Normalise an absolute path: collapse '//', resolve '.' and '..'. */
export function normalize(path: string): string {
  const parts: string[] = [];
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      parts.pop();
      continue;
    }
    parts.push(segment);
  }
  return '/' + parts.join('/');
}

/** Resolve `target` relative to `cwd` (target may be absolute). */
export function resolvePath(cwd: string, target: string): string {
  if (target.startsWith('/')) return normalize(target);
  return normalize(`${cwd}/${target}`);
}

export function splitPath(path: string): string[] {
  return normalize(path).split('/').filter(Boolean);
}

export function dirname(path: string): string {
  const parts = splitPath(path);
  parts.pop();
  return '/' + parts.join('/');
}

export function basename(path: string): string {
  const parts = splitPath(path);
  return parts[parts.length - 1] ?? '/';
}

export function joinPath(...segments: string[]): string {
  return normalize(segments.join('/'));
}

/** Display a path with the home directory abbreviated to `~`. */
export function prettyPath(path: string, home: string): string {
  if (path === home) return '~';
  if (path.startsWith(home + '/')) return '~' + path.slice(home.length);
  return path;
}

/** True if `child` equals or is nested inside `parent`. */
export function isWithin(child: string, parent: string): boolean {
  const c = normalize(child);
  const p = normalize(parent);
  if (p === '/') return true;
  return c === p || c.startsWith(p + '/');
}

const INVALID_NAME = /[\u0000/]/;

export function validateName(name: string): string | null {
  if (name.length === 0) return 'name cannot be empty';
  if (name === '.' || name === '..' || name === '__proto__') return `'${name}' is reserved`;
  if (name.length > 128) return 'name is longer than 128 characters';
  if (INVALID_NAME.test(name)) return 'name contains an invalid character';
  return null;
}

/** Convert a simple glob (`*`, `?`) into an anchored RegExp. */
export function globToRegExp(pattern: string): RegExp {
  let source = '^';
  for (const ch of pattern) {
    if (ch === '*') source += '[^/]*';
    else if (ch === '?') source += '[^/]';
    else source += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(source + '$');
}
