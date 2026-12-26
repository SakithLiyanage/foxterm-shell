import { parseFlags, UsageError } from '../core/flags';
import { span } from '../core/output';
import type { CommandSpec } from '../core/registry';
import { READONLY_VARS, VAR_NAME } from '../core/shell';

export const set: CommandSpec = {
  name: 'set',
  category: 'shell',
  summary: 'List shell variables, or define them with NAME=value',
  usage: 'set [NAME=value ...]',
  details: [
    'You can also assign directly at the prompt: NAME=value',
    'Read variables with $NAME or ${NAME}. Remove them with unset NAME.',
    'User variables are saved in this browser, like aliases.',
  ],
  examples: ['set', 'set GREETING="hello fox"', 'PROJECT=foxterm; echo $PROJECT'],
  completion: 'none',
  run(ctx) {
    if (ctx.args.length === 0) {
      const env = ctx.shell.env;
      const names = Object.keys(env)
        .filter((k) => k !== '?')
        .sort((a, b) => a.localeCompare(b));
      for (const name of names) {
        const user = name in ctx.shell.vars && !READONLY_VARS.has(name);
        ctx.out.line(span(name, user ? 'accent' : 'info'), '=', span(env[name] ?? '', 'string'), user ? span('  (user)', 'muted') : span(''));
      }
      return;
    }
    for (const arg of ctx.args) {
      const eq = arg.indexOf('=');
      if (eq <= 0) throw new UsageError(`expected NAME=value — got '${arg}'`);
      const name = arg.slice(0, eq);
      try {
        ctx.shell.setVar(name, arg.slice(eq + 1));
      } catch (error) {
        throw new UsageError(error instanceof Error ? error.message : String(error));
      }
    }
  },
};

export const unset: CommandSpec = {
  name: 'unset',
  category: 'shell',
  summary: 'Remove user shell variables',
  usage: 'unset <NAME...>',
  examples: ['unset GREETING'],
  completion: 'none',
  run(ctx) {
    if (ctx.args.length === 0) throw new UsageError('missing variable name');
    for (const name of ctx.args) {
      if (!VAR_NAME.test(name)) throw new UsageError(`'${name}': not a valid identifier`);
      if (READONLY_VARS.has(name)) throw new UsageError(`${name}: readonly variable`);
      ctx.shell.setVar(name, null);
    }
  },
};

export const which: CommandSpec = {
  name: 'which',
  category: 'shell',
  summary: 'Show whether a name is a command, alias or builtin',
  usage: 'which <name...>',
  examples: ['which ls', 'which ll', 'which nano'],
  completion: 'command',
  run(ctx) {
    if (ctx.args.length === 0) throw new UsageError('missing command name');
    let code = 0;
    for (const name of ctx.args) {
      const alias = ctx.shell.aliases[name];
      if (alias !== undefined) {
        ctx.out.line(span(name, 'accent'), span(' is aliased to ', 'muted'), span(`'${alias}'`, 'string'));
        continue;
      }
      const spec = ctx.shell.registry.get(name);
      if (spec) {
        const via = spec.name === name ? '' : ` (alias of ${spec.name})`;
        ctx.out.line(span(name, 'accent'), span(` is a foxsh builtin${via}: `, 'muted'), span(spec.summary));
        continue;
      }
      ctx.out.error(`${name} not found`);
      code = 1;
    }
    return code;
  },
};

export const trueCmd: CommandSpec = {
  name: 'true',
  category: 'shell',
  summary: 'Do nothing, successfully (exit code 0)',
  usage: 'true',
  examples: ['true && echo yes'],
  completion: 'none',
  run() {
    return 0;
  },
};

export const falseCmd: CommandSpec = {
  name: 'false',
  category: 'shell',
  summary: 'Do nothing, unsuccessfully (exit code 1)',
  usage: 'false',
  examples: ['false || echo "fallback ran"'],
  completion: 'none',
  run() {
    return 1;
  },
};

export const MAX_SLEEP_SECONDS = 60;

export const sleep: CommandSpec = {
  name: 'sleep',
  category: 'shell',
  summary: `Pause for a number of seconds (max ${MAX_SLEEP_SECONDS}, Ctrl+C cancels)`,
  usage: 'sleep <seconds>',
  examples: ['sleep 1 && echo "awake!"', 'sleep 0.5'],
  completion: 'none',
  async run(ctx) {
    const raw = ctx.args[0];
    if (raw === undefined) throw new UsageError('missing number of seconds');
    const match = /^(\d+(?:\.\d+)?)(s|m)?$/.exec(raw);
    if (!match) throw new UsageError(`invalid time interval '${raw}'`);
    const seconds = Number(match[1]) * (match[2] === 'm' ? 60 : 1);
    if (seconds > MAX_SLEEP_SECONDS) throw new UsageError(`refusing to sleep longer than ${MAX_SLEEP_SECONDS}s — foxes have places to be`);
    await ctx.sleep(seconds * 1000);
  },
};

const MAX_SEQ = 10_000;

export const seq: CommandSpec = {
  name: 'seq',
  category: 'text',
  summary: 'Print a sequence of numbers',
  usage: 'seq [-s sep] [first [step]] last',
  examples: ['seq 5', 'seq 2 2 10', 'seq -s ", " 1 5', 'seq 100 | tail -n 3'],
  completion: 'none',
  run(ctx) {
    // Allow negative numbers as positionals: only `-s` is a flag here.
    const args = [...ctx.args];
    let separator = '\n';
    const sIdx = args.findIndex((a) => a === '-s' || a.startsWith('-s') || a.startsWith('--separator'));
    if (sIdx !== -1) {
      const parsed = parseFlags(args.slice(sIdx, sIdx + 2), { string: { s: 'sep', separator: 'sep' } });
      separator = parsed.options.sep ?? '\n';
      const consumed = args[sIdx] === '-s' || args[sIdx] === '--separator' ? 2 : 1;
      args.splice(sIdx, consumed);
    }
    const nums = args.map((a) => {
      const n = Number(a);
      if (a.trim() === '' || !Number.isFinite(n)) throw new UsageError(`invalid number '${a}'`);
      return n;
    });
    if (nums.length === 0 || nums.length > 3) throw new UsageError('expected 1 to 3 numbers');
    const [first, step, last] = nums.length === 1 ? [1, 1, nums[0] as number] : nums.length === 2 ? [nums[0] as number, 1, nums[1] as number] : (nums as [number, number, number]);
    if (step === 0) throw new UsageError('step cannot be zero');
    const count = Math.floor((last - first) / step) + 1;
    if (count > MAX_SEQ) throw new UsageError(`sequence too long (max ${MAX_SEQ.toLocaleString('en-US')} numbers)`);
    const decimals = Math.max(...[first, step].map((n) => (String(n).split('.')[1] ?? '').length));
    const values: string[] = [];
    for (let i = 0; i < count; i++) values.push((first + i * step).toFixed(decimals));
    ctx.out.print(values.join(separator));
  },
};

export const shellUtilCommands: CommandSpec[] = [set, unset, which, trueCmd, falseCmd, sleep, seq];
