/**
 * In-memory virtual filesystem. Completely isolated from the real computer:
 * it is a plain JS tree that is serialised to localStorage by the app.
 */
import { basename, dirname, globToRegExp, isWithin, normalize, splitPath, validateName } from './path';

export interface FileNode {
  type: 'file';
  content: string;
  created: number;
  modified: number;
}

export interface DirNode {
  type: 'dir';
  children: Record<string, FsNode>;
  created: number;
  modified: number;
}

export type FsNode = FileNode | DirNode;

export type FsErrorCode = 'ENOENT' | 'EEXIST' | 'ENOTDIR' | 'EISDIR' | 'ENOTEMPTY' | 'EINVAL' | 'EPERM' | 'EFBIG';

const MESSAGES: Record<FsErrorCode, string> = {
  ENOENT: 'No such file or directory',
  EEXIST: 'File exists',
  ENOTDIR: 'Not a directory',
  EISDIR: 'Is a directory',
  ENOTEMPTY: 'Directory not empty',
  EINVAL: 'Invalid argument',
  EPERM: 'Operation not permitted',
  EFBIG: 'File too large',
};

export class FsError extends Error {
  readonly code: FsErrorCode;
  readonly path: string;
  constructor(code: FsErrorCode, path: string, detail?: string) {
    super(detail ?? MESSAGES[code]);
    this.name = 'FsError';
    this.code = code;
    this.path = path;
  }
}

export interface StatResult {
  path: string;
  name: string;
  type: 'file' | 'dir';
  size: number;
  created: number;
  modified: number;
  childCount: number;
}

export interface DirEntry {
  name: string;
  path: string;
  node: FsNode;
}

export interface SerializedFs {
  version: 1;
  root: DirNode;
}

export const MAX_FILE_BYTES = 256 * 1024;
export const MAX_TOTAL_BYTES = 2 * 1024 * 1024;
export const MAX_NODES = 5000;

const encoder = new TextEncoder();
export function byteLength(text: string): number {
  return encoder.encode(text).length;
}

function cloneNode(node: FsNode, now: number): FsNode {
  if (node.type === 'file') return { type: 'file', content: node.content, created: now, modified: now };
  const children: Record<string, FsNode> = {};
  for (const [name, child] of Object.entries(node.children)) children[name] = cloneNode(child, now);
  return { type: 'dir', children, created: now, modified: now };
}

function isValidNode(value: unknown, depth = 0): value is FsNode {
  if (depth > 64 || typeof value !== 'object' || value === null) return false;
  const node = value as Record<string, unknown>;
  if (typeof node.created !== 'number' || typeof node.modified !== 'number') return false;
  if (node.type === 'file') return typeof node.content === 'string';
  if (node.type !== 'dir' || typeof node.children !== 'object' || node.children === null) return false;
  for (const [name, child] of Object.entries(node.children as Record<string, unknown>)) {
    if (validateName(name) !== null) return false;
    if (!isValidNode(child, depth + 1)) return false;
  }
  return true;
}

export class VirtualFS {
  private root: DirNode;
  private readonly clock: () => number;

  constructor(root?: DirNode, clock: () => number = () => Date.now()) {
    this.clock = clock;
    const now = clock();
    this.root = root ?? { type: 'dir', children: {}, created: now, modified: now };
  }

  static fromJSON(data: unknown, clock?: () => number): VirtualFS {
    if (typeof data !== 'object' || data === null) throw new Error('invalid filesystem snapshot');
    const snapshot = data as Partial<SerializedFs>;
    if (snapshot.version !== 1 || !isValidNode(snapshot.root) || snapshot.root.type !== 'dir') {
      throw new Error('invalid filesystem snapshot');
    }
    return new VirtualFS(structuredCloneSafe(snapshot.root), clock);
  }

  toJSON(): SerializedFs {
    return { version: 1, root: structuredCloneSafe(this.root) };
  }

  // ── lookup ────────────────────────────────────────────────────────────

  getNode(path: string): FsNode | null {
    let node: FsNode = this.root;
    for (const part of splitPath(path)) {
      if (node.type !== 'dir' || !Object.hasOwn(node.children, part)) return null;
      node = node.children[part] as FsNode;
    }
    return node;
  }

  exists(path: string): boolean {
    return this.getNode(path) !== null;
  }

  isDir(path: string): boolean {
    return this.getNode(path)?.type === 'dir';
  }

  isFile(path: string): boolean {
    return this.getNode(path)?.type === 'file';
  }

  private requireNode(path: string): FsNode {
    const parts = splitPath(path);
    let node: FsNode = this.root;
    let walked = '';
    for (const part of parts) {
      walked += '/' + part;
      if (node.type !== 'dir') throw new FsError('ENOTDIR', walked);
      if (!Object.hasOwn(node.children, part)) throw new FsError('ENOENT', normalize(path));
      node = node.children[part] as FsNode;
    }
    return node;
  }

  private requireDir(path: string): DirNode {
    const node = this.requireNode(path);
    if (node.type !== 'dir') throw new FsError('ENOTDIR', normalize(path));
    return node;
  }

  /** Returns the parent directory node of `path`, validating it exists. */
  private requireParent(path: string): { parent: DirNode; name: string } {
    const abs = normalize(path);
    if (abs === '/') throw new FsError('EPERM', abs, 'Operation not permitted on the root directory');
    const name = basename(abs);
    const nameError = validateName(name);
    if (nameError) throw new FsError('EINVAL', abs, nameError);
    const parentPath = dirname(abs);
    const parentNode = this.getNode(parentPath);
    if (!parentNode) throw new FsError('ENOENT', parentPath);
    if (parentNode.type !== 'dir') throw new FsError('ENOTDIR', parentPath);
    return { parent: parentNode, name };
  }

  stat(path: string): StatResult {
    const abs = normalize(path);
    const node = this.requireNode(abs);
    return {
      path: abs,
      name: basename(abs),
      type: node.type,
      size: this.sizeOf(node),
      created: node.created,
      modified: node.modified,
      childCount: node.type === 'dir' ? Object.keys(node.children).length : 0,
    };
  }

  readdir(path: string): DirEntry[] {
    const abs = normalize(path);
    const dir = this.requireDir(abs);
    return Object.keys(dir.children)
      .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
      .map((name) => ({ name, path: abs === '/' ? `/${name}` : `${abs}/${name}`, node: dir.children[name] as FsNode }));
  }

  readFile(path: string): string {
    const abs = normalize(path);
    const node = this.requireNode(abs);
    if (node.type === 'dir') throw new FsError('EISDIR', abs);
    return node.content;
  }

  // ── mutation ──────────────────────────────────────────────────────────

  writeFile(path: string, content: string, options: { append?: boolean } = {}): void {
    const abs = normalize(path);
    const { parent, name } = this.requireParent(abs);
    const existing = Object.hasOwn(parent.children, name) ? parent.children[name] : undefined;
    if (existing?.type === 'dir') throw new FsError('EISDIR', abs);
    const next = options.append && existing?.type === 'file' ? existing.content + content : content;
    const size = byteLength(next);
    if (size > MAX_FILE_BYTES) throw new FsError('EFBIG', abs, `File too large (limit ${MAX_FILE_BYTES / 1024} KB)`);
    const previous = existing?.type === 'file' ? byteLength(existing.content) : 0;
    this.ensureCapacity(size - previous, existing ? 0 : 1, abs);
    const now = this.clock();
    if (existing?.type === 'file') {
      existing.content = next;
      existing.modified = now;
    } else {
      parent.children[name] = { type: 'file', content: next, created: now, modified: now };
    }
    parent.modified = now;
  }

  /** Create an empty file or update the timestamp of an existing node. */
  touch(path: string): 'created' | 'updated' {
    const abs = normalize(path);
    const { parent, name } = this.requireParent(abs);
    const now = this.clock();
    const existing = Object.hasOwn(parent.children, name) ? parent.children[name] : undefined;
    if (existing) {
      existing.modified = now;
      return 'updated';
    }
    this.ensureCapacity(0, 1, abs);
    parent.children[name] = { type: 'file', content: '', created: now, modified: now };
    parent.modified = now;
    return 'created';
  }

  mkdir(path: string, options: { parents?: boolean } = {}): string[] {
    const abs = normalize(path);
    const created: string[] = [];
    if (options.parents) {
      let walked = '';
      for (const part of splitPath(abs)) {
        walked += '/' + part;
        const node = this.getNode(walked);
        if (node?.type === 'file') throw new FsError('ENOTDIR', walked);
        if (!node) {
          this.createDir(walked);
          created.push(walked);
        }
      }
      return created;
    }
    if (this.exists(abs)) throw new FsError('EEXIST', abs);
    this.createDir(abs);
    return [abs];
  }

  private createDir(abs: string): void {
    const { parent, name } = this.requireParent(abs);
    this.ensureCapacity(0, 1, abs);
    const now = this.clock();
    parent.children[name] = { type: 'dir', children: {}, created: now, modified: now };
    parent.modified = now;
  }

  remove(path: string, options: { recursive?: boolean } = {}): void {
    const abs = normalize(path);
    if (abs === '/') throw new FsError('EPERM', abs, "refusing to remove '/' — even foxes need somewhere to live");
    const node = this.requireNode(abs);
    if (node.type === 'dir' && !options.recursive) throw new FsError('EISDIR', abs);
    const { parent, name } = this.requireParent(abs);
    delete parent.children[name];
    parent.modified = this.clock();
  }

  rmdir(path: string): void {
    const abs = normalize(path);
    const node = this.requireNode(abs);
    if (node.type !== 'dir') throw new FsError('ENOTDIR', abs);
    if (Object.keys(node.children).length > 0) throw new FsError('ENOTEMPTY', abs);
    this.remove(abs, { recursive: true });
  }

  /**
   * Resolve the final destination for cp/mv: copying into an existing
   * directory places the source inside it with the same name.
   */
  private destinationFor(src: string, dest: string): string {
    const destNode = this.getNode(dest);
    if (destNode?.type === 'dir') return normalize(`${dest}/${basename(src)}`);
    return normalize(dest);
  }

  copy(src: string, dest: string, options: { recursive?: boolean } = {}): string {
    const from = normalize(src);
    const node = this.requireNode(from);
    if (node.type === 'dir' && !options.recursive) {
      throw new FsError('EISDIR', from, `-r not specified; omitting directory`);
    }
    const target = this.destinationFor(from, dest);
    if (target === from) throw new FsError('EINVAL', target, `'${from}' and '${target}' are the same file`);
    if (node.type === 'dir' && isWithin(target, from)) {
      throw new FsError('EINVAL', target, 'cannot copy a directory into itself');
    }
    const existing = this.getNode(target);
    if (existing?.type === 'dir') throw new FsError('EISDIR', target, 'cannot overwrite directory');
    if (existing && node.type === 'dir') throw new FsError('ENOTDIR', target, 'cannot overwrite non-directory with directory');
    const { parent, name } = this.requireParent(target);
    const now = this.clock();
    const clone = cloneNode(node, now);
    this.ensureCapacity(this.sizeOf(clone) - (existing ? this.sizeOf(existing) : 0), this.countNodes(clone), target);
    parent.children[name] = clone;
    parent.modified = now;
    return target;
  }

  move(src: string, dest: string): string {
    const from = normalize(src);
    if (from === '/') throw new FsError('EPERM', from, "cannot move '/'");
    const node = this.requireNode(from);
    const target = this.destinationFor(from, dest);
    if (target === from) return target;
    if (node.type === 'dir' && isWithin(target, from)) {
      throw new FsError('EINVAL', target, 'cannot move a directory into itself');
    }
    const existing = this.getNode(target);
    if (existing?.type === 'dir') throw new FsError('EISDIR', target, 'cannot overwrite directory');
    if (existing && node.type === 'dir') throw new FsError('ENOTDIR', target, 'cannot overwrite non-directory with directory');
    const { parent: destParent, name: destName } = this.requireParent(target);
    const { parent: srcParent, name: srcName } = this.requireParent(from);
    const now = this.clock();
    delete srcParent.children[srcName];
    destParent.children[destName] = node;
    srcParent.modified = now;
    destParent.modified = now;
    return target;
  }

  /** Expand a glob (wildcards allowed in the last path segment). */
  glob(absPattern: string): string[] {
    const abs = normalize(absPattern);
    const dir = dirname(abs);
    const pattern = basename(abs);
    const node = this.getNode(dir);
    if (!node || node.type !== 'dir') return [];
    const regex = globToRegExp(pattern);
    const showHidden = pattern.startsWith('.');
    return Object.keys(node.children)
      .filter((name) => regex.test(name) && (showHidden || !name.startsWith('.')))
      .sort((a, b) => a.localeCompare(b))
      .map((name) => (dir === '/' ? `/${name}` : `${dir}/${name}`));
  }

  /** Depth-first walk. Visitor returns false to skip descending. */
  walk(path: string, visit: (entryPath: string, node: FsNode, depth: number) => boolean | void, depth = 0): void {
    const abs = normalize(path);
    const node = this.requireNode(abs);
    const descend = visit(abs, node, depth);
    if (node.type === 'dir' && descend !== false) {
      for (const entry of this.readdir(abs)) this.walk(entry.path, visit, depth + 1);
    }
  }

  usage(): { files: number; dirs: number; bytes: number } {
    let files = 0;
    let dirs = 0;
    let bytes = 0;
    this.walk('/', (_p, node) => {
      if (node.type === 'dir') dirs++;
      else {
        files++;
        bytes += byteLength(node.content);
      }
    });
    return { files, dirs, bytes };
  }

  sizeOf(node: FsNode): number {
    if (node.type === 'file') return byteLength(node.content);
    let total = 0;
    for (const child of Object.values(node.children)) total += this.sizeOf(child);
    return total;
  }

  private countNodes(node: FsNode): number {
    if (node.type === 'file') return 1;
    let total = 1;
    for (const child of Object.values(node.children)) total += this.countNodes(child);
    return total;
  }

  private ensureCapacity(extraBytes: number, extraNodes: number, path: string): void {
    if (extraBytes <= 0 && extraNodes <= 0) return;
    const usage = this.usage();
    if (usage.bytes + extraBytes > MAX_TOTAL_BYTES) {
      throw new FsError('EFBIG', path, 'virtual disk is full (2 MB limit) — try `reset` or remove some files');
    }
    if (usage.files + usage.dirs + extraNodes > MAX_NODES) {
      throw new FsError('EFBIG', path, `too many files (limit ${MAX_NODES})`);
    }
  }
}

function structuredCloneSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
