import { describe, expect, it } from 'vitest';
import { evaluateMath } from '../commands/calc';
import type { ProgressWidget } from '../core/types';
import { createTestShell } from './harness';

describe('mandatory commands', () => {
  it('supports help, help <cmd>, clear, history, echo and date', async () => {
    const t = createTestShell();

    const helpAll = await t.run('help');
    expect(helpAll.code).toBe(0);
    expect(helpAll.output).toContain('download');
    expect(helpAll.output).toContain('moxyai');
    expect(helpAll.output).toContain('mozkit');

    const helpLs = await t.run('help ls');
    expect(helpLs.code).toBe(0);
    expect(helpLs.output).toContain('USAGE');

    const echo = await t.run('echo "hello fox" $USER');
    expect(echo.code).toBe(0);
    expect(echo.output).toBe('hello fox fox');

    const dateRes = await t.run('date -u "+%Y-%m-%d"');
    expect(dateRes.code).toBe(0);
    expect(dateRes.output).toBe('2026-12-10');

    const clearRes = await t.run('clear');
    expect(clearRes.code).toBe(0);
    expect(t.blocks).toHaveLength(0);

    // History still preserved after clear!
    const histRes = await t.run('history');
    expect(histRes.code).toBe(0);
    expect(histRes.output).toContain('echo "hello fox" $USER');
    expect(histRes.output).toContain('clear');
  });

  it('supports ls (-l, -a), pwd, cd (.., ~, -), mkdir (-p), touch, cat, cp, mv, rm, rmdir and tree', async () => {
    const t = createTestShell();

    expect((await t.run('pwd')).output).toBe('/home/fox');
    expect((await t.run('ls -a')).output).toContain('.foxrc');
    expect((await t.run('ls -l')).output).toContain('README.md');

    expect((await t.run('mkdir -p sandbox/sub')).code).toBe(0);
    expect((await t.run('cd sandbox')).code).toBe(0);
    expect((await t.run('pwd')).output).toBe('/home/fox/sandbox');

    expect((await t.run('touch draft.txt')).code).toBe(0);
    expect((await t.run('echo "fox rocks" > draft.txt')).code).toBe(0);
    expect((await t.run('cat draft.txt')).output).toBe('fox rocks');

    expect((await t.run('cp draft.txt copy.txt')).code).toBe(0);
    expect((await t.run('mv copy.txt sub/final.txt')).code).toBe(0);
    expect((await t.run('cat sub/final.txt')).output).toBe('fox rocks');

    const treeRes = await t.run('tree');
    expect(treeRes.code).toBe(0);
    expect(treeRes.output).toContain('final.txt');

    // rmdir refuses non-empty, succeeds when empty
    expect((await t.run('rmdir sub')).code).toBe(1);
    expect((await t.run('rm sub/final.txt')).code).toBe(0);
    expect((await t.run('rmdir sub')).code).toBe(0);

    // cd .. and cd ~
    expect((await t.run('cd ..')).code).toBe(0);
    expect((await t.run('pwd')).output).toBe('/home/fox');
    expect((await t.run('rm -r sandbox')).code).toBe(0);
    expect(t.shell.fs.exists('/home/fox/sandbox')).toBe(false);

    expect((await t.run('cd /etc')).code).toBe(0);
    expect((await t.run('cd ~')).code).toBe(0);
    expect((await t.run('pwd')).output).toBe('/home/fox');
  });

  it('supports whoami, uname, neofetch, uptime, theme, version and exit', async () => {
    const t = createTestShell();

    expect((await t.run('whoami')).output).toContain('fox');
    expect((await t.run('uname -a')).output).toContain('FoxOS');
    expect((await t.run('neofetch')).output).toContain('FoxOS');
    expect((await t.run('uptime -p')).output).toContain('up 1m 5s');
    expect((await t.run('version')).output).toContain('FOXTERM v');

    expect((await t.run('theme daylight')).code).toBe(0);
    expect(t.theme()).toBe('daylight');
    expect((await t.run('theme toggle')).code).toBe(0);
    expect(t.theme()).toBe('ember');
    expect((await t.run('theme nonexistent')).code).toBe(2);

    expect((await t.run('exit')).code).toBe(0);
    expect(t.ended()).toBe(true);
  });

  it('evaluates safe math with calc (no eval) and catches invalid math', async () => {
    expect(evaluateMath('2 + 2 * 10')).toBe(22);
    expect(evaluateMath('(15 + 25) / 8')).toBe(5);
    expect(evaluateMath('2 ^ 3 ^ 2')).toBe(512); // right-associative
    expect(evaluateMath('sqrt(144) + abs(-8)')).toBe(20);
    expect(() => evaluateMath('10 / 0')).toThrow(/division by zero/i);
    expect(() => evaluateMath('process.exit(1)')).toThrow();

    const t = createTestShell();
    const res = await t.run('calc "sqrt(144) + 2^8"');
    expect(res.code).toBe(0);
    expect(res.output).toContain('268');
  });

  it('simulates downloads with progress widget, virtual receipt, and Ctrl+C cancellation', async () => {
    const t = createTestShell();
    const res = await t.run('download --size 10MB fox.zip');
    expect(res.code).toBe(0);
    const widgetBlock = res.blocks.find((b) => b.kind === 'widget' && b.widget.type === 'progress');
    expect(widgetBlock).toBeDefined();
    if (widgetBlock && widgetBlock.kind === 'widget') {
      const progress = widgetBlock.widget as ProgressWidget;
      expect(progress.status).toBe('done');
      expect(progress.receivedBytes).toBe(progress.totalBytes);
    }
    expect(t.shell.fs.exists('/home/fox/downloads/fox.zip')).toBe(true);
    expect(t.shell.fs.readFile('/home/fox/downloads/fox.zip')).toContain('Simulated Download');

    // Mid-flight Ctrl+C cancellation during download
    const t2 = createTestShell({ instantSleep: false });
    const controller = new AbortController();
    const pending = t2.run('download test.bin', controller.signal);
    setTimeout(() => controller.abort(), 30);
    const cancelled = await pending;
    expect(cancelled.code).toBe(130);
    expect(t2.shell.fs.exists('/home/fox/downloads/test.bin')).toBe(false);
    const cancelledWidget = cancelled.blocks.find((b) => b.kind === 'widget' && b.widget.type === 'progress');
    expect(cancelledWidget && cancelledWidget.kind === 'widget' && cancelledWidget.widget.type === 'progress' && cancelledWidget.widget.status).toBe('cancelled');
  });

  it('reports invalid commands with helpful suggestions and supports pipes', async () => {
    const t = createTestShell();
    const unknown = await t.run('neofecth');
    expect(unknown.code).toBe(127);
    expect(unknown.output).toContain('command not found');
    expect(unknown.output).toContain('neofetch');

    const piped = await t.run('ls -la | grep fox');
    expect(piped.code).toBe(0);
    expect(piped.output).toContain('.foxrc');
  });
});
