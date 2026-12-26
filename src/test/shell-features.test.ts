import { describe, expect, it } from 'vitest';
import { parse, ParseError, splitList } from '../core/parser';
import { loadVars, saveVars, STORAGE_KEYS } from '../state/persistence';
import { createTestShell } from './harness';

describe('parser: input redirection and list splitting', () => {
  it('parses `< file` as the command input', () => {
    const [item] = parse('wc -l < notes.txt > out.txt');
    const command = item?.pipeline.commands[0];
    expect(command?.argv.map((w) => w.value)).toEqual(['wc', '-l']);
    expect(command?.input).toBe('notes.txt');
    expect(command?.redirects).toEqual([{ op: '>', target: 'out.txt' }]);
  });

  it('rejects `<` without a file name or command', () => {
    expect(() => parse('cat <')).toThrow(ParseError);
    expect(() => parse('< notes.txt')).toThrow(/redirection without a command/);
  });

  it('splits at top-level connectors only, keeping quotes and comments intact', () => {
    expect(splitList('a=1; echo "x;y" && b || c # d; e')).toEqual([
      { text: 'a=1', connector: null },
      { text: ' echo "x;y" ', connector: ';' },
      { text: ' b ', connector: '&&' },
      { text: ' c ', connector: '||' },
    ]);
    expect(splitList("echo 'a && b' \\; c")).toEqual([{ text: "echo 'a && b' \\; c", connector: null }]);
    expect(splitList('ls ;')).toEqual([{ text: 'ls ', connector: null }]);
  });
});

describe('shell variables', () => {
  it('assigns with NAME=value and expands in later pipelines on the same line', async () => {
    const t = createTestShell();
    expect((await t.run('NAME=fox; echo "hi $NAME"')).output).toBe('hi fox');
    expect((await t.run('A=1 B=two; echo $A-$B ${A}')).output).toBe('1-two 1');
    expect(t.shell.vars).toMatchObject({ NAME: 'fox', A: '1', B: 'two' });
  });

  it('supports set, export NAME=value and unset', async () => {
    const t = createTestShell();
    expect((await t.run('set GREET="hello world" && echo $GREET')).output).toBe('hello world');
    expect((await t.run('export EDITOR=nano; echo $EDITOR')).output).toBe('nano');
    expect((await t.run('set | grep EDITOR')).output).toContain('EDITOR=nano');
    expect((await t.run('env')).output).toContain('GREET=hello world');
    expect((await t.run('unset GREET; echo "[$GREET]"')).output).toBe('[]');
  });

  it('protects shell-owned variables and rejects one-off prefixes', async () => {
    const t = createTestShell();
    const home = await t.run('HOME=/tmp');
    expect(home.code).toBe(1);
    expect(home.output).toContain('readonly');
    expect((await t.run('unset PWD')).code).toBe(2);
    const prefix = await t.run('A=1 echo hi');
    expect(prefix.code).toBe(1);
    expect(prefix.output).toContain("run 'A=1; echo hi' instead");
    expect((await t.run('echo $HOME')).output).toBe('/home/fox');
  });

  it('sees exit codes and cwd changes from earlier pipelines', async () => {
    const t = createTestShell();
    expect((await t.run('false; echo $?')).output).toBe('1');
    expect((await t.run('cd documents; echo $PWD')).output).toBe('/home/fox/documents');
  });

  it('does not count assignments as commands in stats', async () => {
    const t = createTestShell();
    await t.run('X=1');
    expect(t.shell.stats.perCommand).not.toHaveProperty('X=1');
  });

  it('persists variables safely', () => {
    const storage = new Map<string, string>();
    const fake = {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
    } as unknown as Storage;
    expect(saveVars({ GOOD: 'yes' }, fake)).toBe(true);
    expect(loadVars(fake)).toEqual({ GOOD: 'yes' });
    storage.set(STORAGE_KEYS.vars, JSON.stringify({ 'bad name': 'x', OK: 'y', NUM: 3 }));
    expect(loadVars(fake)).toEqual({ OK: 'y' });
    storage.set(STORAGE_KEYS.vars, '{corrupt');
    expect(loadVars(fake)).toEqual({});
  });
});

describe('input redirection', () => {
  it('feeds a file to stdin and reports missing files', async () => {
    const t = createTestShell();
    await t.run('echo "c\\nb\\na" > letters.txt');
    expect((await t.run('sort < letters.txt')).output).toBe('a\nb\nc');
    expect((await t.run('wc -l < letters.txt')).output.trim()).toBe('3');
    const missing = await t.run('cat < nope.txt');
    expect(missing.code).toBe(1);
    expect(missing.output).toContain('No such file or directory');
  });
});

describe('text processing commands', () => {
  it('sort supports -r, -n, -u and -f', async () => {
    const t = createTestShell();
    await t.run('echo "b\\nA\\nc\\nb" > s.txt');
    expect((await t.run('sort s.txt')).output).toBe('A\nb\nb\nc');
    expect((await t.run('sort -u s.txt')).output).toBe('A\nb\nc');
    expect((await t.run('sort -r s.txt')).output).toBe('c\nb\nb\nA');
    expect((await t.run('echo "10\\n9\\n100" | sort -n')).output).toBe('9\n10\n100');
    expect((await t.run('echo "b\\na\\nC" | sort -f')).output).toBe('a\nb\nC');
  });

  it('uniq collapses adjacent duplicates with -c, -d and -u', async () => {
    const t = createTestShell();
    await t.run('echo "a\\na\\nb\\nc\\nc\\nc" > u.txt');
    expect((await t.run('uniq u.txt')).output).toBe('a\nb\nc');
    expect((await t.run('uniq -c u.txt')).output).toBe('      2 a\n      1 b\n      3 c');
    expect((await t.run('uniq -d u.txt')).output).toBe('a\nc');
    expect((await t.run('uniq -u u.txt')).output).toBe('b');
  });

  it('tr translates, deletes and squeezes characters', async () => {
    const t = createTestShell();
    expect((await t.run('echo hello | tr a-z A-Z')).output).toBe('HELLO');
    expect((await t.run('echo hello | tr -d l')).output).toBe('heo');
    expect((await t.run('echo "a   b" | tr -s " "')).output).toBe('a b');
    expect((await t.run('tr a b')).code).toBe(2);
    expect((await t.run('echo x | tr z-a b')).code).toBe(2);
  });

  it('cut selects fields and character ranges', async () => {
    const t = createTestShell();
    expect((await t.run('echo "fox:den:42" | cut -d : -f 1,3')).output).toBe('fox:42');
    expect((await t.run('echo "fox:den:42" | cut -d : -f 2-')).output).toBe('den:42');
    expect((await t.run('echo abcdef | cut -c 2-4')).output).toBe('bcd');
    expect((await t.run('echo abc | cut')).code).toBe(2);
    expect((await t.run('echo abc | cut -f 0')).code).toBe(2);
  });

  it('rev, nl, seq and base64 behave like their POSIX cousins', async () => {
    const t = createTestShell();
    expect((await t.run('echo stressed | rev')).output).toBe('desserts');
    expect((await t.run('echo "a\\n\\nb" | nl')).output).toBe('     1  a\n\n     2  b');
    expect((await t.run('seq 3')).output).toBe('1\n2\n3');
    expect((await t.run('seq 2 2 6')).output).toBe('2\n4\n6');
    expect((await t.run('seq 3 -1 1')).output).toBe('3\n2\n1');
    expect((await t.run('seq -s ", " 1 3')).output).toBe('1, 2, 3');
    expect((await t.run('seq 1 0 5')).code).toBe(2);
    expect((await t.run('seq 1000000')).code).toBe(2);
    expect((await t.run('echo "hello fox" | base64')).output).toBe('aGVsbG8gZm94Cg==');
    expect((await t.run('echo aGVsbG8gZm94Cg== | base64 -d')).output).toBe('hello fox');
    expect((await t.run('echo "ü🦊" | base64 | base64 -d')).output).toBe('ü🦊');
    expect((await t.run('echo "not base64!" | base64 -d')).code).toBe(2);
  });

  it('tee writes files and passes text through', async () => {
    const t = createTestShell();
    expect((await t.run('echo one | tee a.txt b.txt')).output).toBe('one');
    expect(t.shell.fs.readFile('/home/fox/a.txt')).toBe('one\n');
    expect(t.shell.fs.readFile('/home/fox/b.txt')).toBe('one\n');
    await t.run('echo two | tee -a a.txt');
    expect(t.shell.fs.readFile('/home/fox/a.txt')).toBe('one\ntwo\n');
    expect((await t.run('ls | tee listing.txt | wc -l')).output.trim()).toMatch(/^\d+$/);
  });

  it('chains a classic pipeline: top commands from history', async () => {
    const t = createTestShell();
    // History skips consecutive duplicates, so interleave the repeats.
    await t.run('pwd');
    await t.run('ls');
    await t.run('pwd');
    const top = await t.run('history | cut -c 6- | sort | uniq -c | sort -rn | head -n 1');
    expect(top.output).toBe('      2 pwd');
  });
});

describe('shell utility commands', () => {
  it('true, false and which', async () => {
    const t = createTestShell();
    expect((await t.run('true && echo yes')).output).toBe('yes');
    expect((await t.run('false || echo fallback')).output).toBe('fallback');
    const which = await t.run('which ls ll nano zzz');
    expect(which.code).toBe(1);
    expect(which.output).toContain('ls is a foxsh builtin');
    expect(which.output).toContain("ll is aliased to 'ls -l'");
    expect(which.output).toContain('alias of edit');
    expect(which.output).toContain('zzz not found');
  });

  it('sleep waits, validates and can be cancelled', async () => {
    const t = createTestShell();
    expect((await t.run('sleep 0.1 && echo awake')).output).toBe('awake');
    expect((await t.run('sleep 999')).code).toBe(2);
    expect((await t.run('sleep soon')).code).toBe(2);

    const slow = createTestShell({ instantSleep: false });
    const controller = new AbortController();
    const pending = slow.run('sleep 30 && echo never', controller.signal);
    setTimeout(() => controller.abort(), 10);
    const result = await pending;
    expect(result.code).toBe(130);
    expect(result.output).not.toContain('never');
  });

  it('lists the new commands in help under their categories', async () => {
    const t = createTestShell();
    const help = await t.run('help');
    expect(help.output).toContain('SHELL & VARIABLES');
    for (const name of ['sort', 'uniq', 'tr', 'cut', 'rev', 'nl', 'tee', 'base64', 'seq', 'set', 'unset', 'which', 'sleep']) {
      expect(help.output).toContain(name);
    }
  });
});
