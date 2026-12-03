import { span } from '../core/output';
import type { CommandSpec } from '../core/registry';
import type { MoxyWidget } from '../core/types';
import { generateMoxyReply } from '../moxyai/engine';

export const moxyai: CommandSpec = {
  name: 'moxyai',
  aliases: ['moxy', 'ai'],
  category: 'assistant',
  summary: 'Talk to MoxyAI, FOXTERM’s built-in fictional terminal assistant',
  usage: 'moxyai [help | hello | about | joke | suggest | explain <cmd> | <prompt>]',
  details: [
    'MoxyAI is a simulated local assistant — no real AI model, cloud server, or API key is used.',
    'Press Ctrl+C while MoxyAI is thinking or typing to interrupt it.',
  ],
  examples: ['moxyai hello', 'moxyai explain ls', 'moxyai suggest', 'moxyai joke', 'moxyai "how do I make a folder?"'],
  completion: ['help', 'hello', 'about', 'joke', 'suggest', 'explain'],
  async run(ctx) {
    const reply = generateMoxyReply(ctx.args, {
      registry: ctx.shell.registry,
      cwd: ctx.cwd,
      filesCount: ctx.fs.usage().files,
      commandsRun: ctx.shell.stats.commandsRun,
      random: ctx.random,
    });

    if (ctx.captured) {
      ctx.out.print(reply.text);
      return;
    }

    const state: MoxyWidget = {
      type: 'moxy',
      status: 'thinking',
      thinkingLabel: reply.thinkingLabel,
      text: reply.text,
      visibleChars: 0,
      suggestions: reply.suggestions,
    };
    const handle = ctx.out.widget({ ...state });

    try {
      const thinkMs = 450 + Math.round(ctx.random() * 350);
      await ctx.sleep(thinkMs);

      const total = reply.text.length;
      const chunkSize = Math.max(4, Math.ceil(total / 24));
      let visible = 0;

      while (visible < total) {
        visible = Math.min(total, visible + chunkSize);
        handle.update({
          ...state,
          status: visible >= total ? 'done' : 'typing',
          visibleChars: visible,
        });
        if (visible < total) await ctx.sleep(22);
      }
      if (total === 0) {
        handle.update({ ...state, status: 'done', visibleChars: 0 });
      }
    } catch (err) {
      handle.update({ ...state, status: 'cancelled' });
      ctx.out.line(span('(MoxyAI paused mid-thought.)', 'muted'));
      throw err;
    }
  },
};
