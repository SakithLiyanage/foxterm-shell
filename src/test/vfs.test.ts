import { describe, expect, it } from 'vitest';
import { createDefaultFs, HOME } from '../fs/defaultFs';
import { normalize, prettyPath, resolvePath } from '../fs/path';
import { FsError, VirtualFS } from '../fs/vfs';
import { loadCwd, loadFs, loadHistory, saveCwd, saveFs, saveHistory } from '../state/persistence';

function makeMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => {
      data.delete(k);
    },
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

describe('virtual filesystem & paths', () => {
  it('resolves absolute, relative, .. and ~ pretty paths', () => {
    expect(normalize('/home/fox/../fox/./documents//notes.txt')).toBe('/home/fox/documents/notes.txt');
    expect(resolvePath('/home/fox/documents', '../projects')).toBe('/home/fox/projects');
    expect(resolvePath('/home/fox', '/etc/motd')).toBe('/etc/motd');
    expect(prettyPath('/home/fox/documents', HOME)).toBe('~/documents');
    expect(prettyPath('/etc', HOME)).toBe('/etc');
  });

  it('creates starter structure with sample files', () => {
    const fs = createDefaultFs();
    expect(fs.isDir('/home/fox')).toBe(true);
    expect(fs.isDir('/home/fox/documents')).toBe(true);
    expect(fs.isDir('/home/fox/projects')).toBe(true);
    expect(fs.isDir('/home/fox/downloads')).toBe(true);
    expect(fs.isDir('/etc')).toBe(true);
    expect(fs.readFile('/home/fox/README.md')).toContain('FOXTERM');
  });

  it('supports mkdir -p, touch timestamp update, write/append, cp, mv, rm and rmdir', () => {
    let time = 1_000_000;
    const fs = createDefaultFs(() => (time += 5000));

    fs.mkdir('/home/fox/a/b/c', { parents: true });
    expect(fs.isDir('/home/fox/a/b/c')).toBe(true);

    expect(fs.touch('/home/fox/a/note.txt')).toBe('created');
    const firstMod = fs.stat('/home/fox/a/note.txt').modified;
    expect(fs.touch('/home/fox/a/note.txt')).toBe('updated');
    expect(fs.stat('/home/fox/a/note.txt').modified).toBeGreaterThan(firstMod);

    fs.writeFile('/home/fox/a/note.txt', 'hello ');
    fs.writeFile('/home/fox/a/note.txt', 'world', { append: true });
    expect(fs.readFile('/home/fox/a/note.txt')).toBe('hello world');

    fs.copy('/home/fox/a/note.txt', '/home/fox/a/copy.txt');
    expect(fs.readFile('/home/fox/a/copy.txt')).toBe('hello world');

    fs.move('/home/fox/a/copy.txt', '/home/fox/a/b/moved.txt');
    expect(fs.exists('/home/fox/a/copy.txt')).toBe(false);
    expect(fs.readFile('/home/fox/a/b/moved.txt')).toBe('hello world');

    expect(() => fs.rmdir('/home/fox/a/b')).toThrow(FsError); // non-empty
    fs.rmdir('/home/fox/a/b/c');
    expect(fs.exists('/home/fox/a/b/c')).toBe(false);

    expect(() => fs.remove('/home/fox/a')).toThrow(FsError); // dir without recursive
    fs.remove('/home/fox/a', { recursive: true });
    expect(fs.exists('/home/fox/a')).toBe(false);
  });

  it('prevents invalid operations like removing / or moving a dir into itself', () => {
    const fs = createDefaultFs();
    expect(() => fs.remove('/', { recursive: true })).toThrow(FsError);
    expect(() => fs.move('/home/fox/projects', '/home/fox/projects/nested')).toThrow(FsError);
    expect(() => fs.readFile('/home/fox/documents')).toThrow(FsError);
  });

  it('persists and reloads filesystem, cwd and history safely', () => {
    const storage = makeMemoryStorage();
    const fs = createDefaultFs();
    fs.writeFile('/home/fox/persisted.txt', 'kept across reload');

    expect(saveFs(fs, storage)).toBe(true);
    expect(saveCwd('/home/fox/documents', storage)).toBe(true);
    expect(saveHistory(['ls', 'pwd'], storage)).toBe(true);

    const restored = loadFs(storage);
    expect(restored.readFile('/home/fox/persisted.txt')).toBe('kept across reload');
    expect(loadCwd(storage)).toBe('/home/fox/documents');
    expect(loadHistory(storage)).toEqual(['ls', 'pwd']);

    // Corrupted JSON falls back cleanly
    storage.setItem('foxterm:v1:fs', '{not valid json');
    expect(loadFs(storage).isDir('/home/fox')).toBe(true);
    expect(() => VirtualFS.fromJSON({ version: 99 })).toThrow();
  });
});
