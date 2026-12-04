import { describe, expect, it } from 'vitest';
import type { MoxyWidget } from '../core/types';
import { createTestShell } from './harness';

describe('MoxyAI assistant', () => {
  it('supports help, hello, about, joke, explain and suggest', async () => {
    const t = createTestShell();

    for (const cmd of ['moxyai help', 'moxyai hello', 'moxyai about', 'moxyai joke', 'moxyai suggest']) {
      const res = await t.run(cmd);
      expect(res.code).toBe(0);
      const block = res.blocks.find((b) => b.kind === 'widget' && b.widget.type === 'moxy');
      expect(block).toBeDefined();
      if (block && block.kind === 'widget') {
        const w = block.widget as MoxyWidget;
        expect(w.status).toBe('done');
        expect(w.text.length).toBeGreaterThan(10);
      }
    }

    const explain = await t.run('moxyai explain download');
    const explainWidget = explain.blocks.find((b) => b.kind === 'widget' && b.widget.type === 'moxy');
    expect(explainWidget && explainWidget.kind === 'widget' && explainWidget.widget.type === 'moxy' && explainWidget.widget.text).toContain('download');

    const honest = await t.run('moxyai "are you a real AI?"');
    const honestWidget = honest.blocks.find((b) => b.kind === 'widget' && b.widget.type === 'moxy');
    expect(honestWidget && honestWidget.kind === 'widget' && honestWidget.widget.type === 'moxy' && honestWidget.widget.text).toMatch(/NOT connected to a real AI/i);
  });

  it('gives contextual command suggestions for natural questions and handles Ctrl+C', async () => {
    const t = createTestShell();
    const res = await t.run('moxyai "how do I create a folder?"');
    const block = res.blocks.find((b) => b.kind === 'widget' && b.widget.type === 'moxy');
    expect(block && block.kind === 'widget' && block.widget.type === 'moxy' && block.widget.text).toContain('mkdir');

    const controller = new AbortController();
    controller.abort();
    const cancelled = await t.run('moxyai hello', controller.signal);
    expect(cancelled.code).toBe(130);
  });
});
