/**
 * Safe mathematical expression evaluator (recursive-descent parser).
 * Never uses `eval` or `Function`.
 *
 * Supports: + - * / % ^ (right-associative), unary +/-, parentheses,
 * constants (pi, e, tau) and math functions (sqrt, abs, sin, cos, tan,
 * log, ln, floor, ceil, round, min, max, pow).
 */
import { UsageError } from '../core/flags';
import { span } from '../core/output';
import type { CommandSpec } from '../core/registry';

type Tok =
  | { type: 'num'; value: number }
  | { type: 'id'; value: string }
  | { type: 'op'; value: string };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sqrt: (x) => {
    if (x < 0) throw new Error('sqrt of a negative number');
    return Math.sqrt(x);
  },
  abs: Math.abs,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  log: (x) => {
    if (x <= 0) throw new Error('log of a non-positive number');
    return Math.log10(x);
  },
  ln: (x) => {
    if (x <= 0) throw new Error('ln of a non-positive number');
    return Math.log(x);
  },
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  min: (...xs) => {
    if (xs.length === 0) throw new Error('min requires at least 1 argument');
    return Math.min(...xs);
  },
  max: (...xs) => {
    if (xs.length === 0) throw new Error('max requires at least 1 argument');
    return Math.max(...xs);
  },
  pow: (a, b) => {
    if (b === undefined) throw new Error('pow requires 2 arguments');
    return Math.pow(a, b);
  },
};

function lex(expr: string): Tok[] {
  const tokens: Tok[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i] as string;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const m = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(expr.slice(i));
      if (!m) throw new Error(`invalid number near '${expr.slice(i, i + 8)}'`);
      tokens.push({ type: 'num', value: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(expr.slice(i)) as RegExpExecArray;
      tokens.push({ type: 'id', value: m[0].toLowerCase() });
      i += m[0].length;
      continue;
    }
    if (expr.slice(i, i + 2) === '**') {
      tokens.push({ type: 'op', value: '^' });
      i += 2;
      continue;
    }
    if ('+-*/%^(),'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    throw new Error(`unexpected character '${ch}'`);
  }
  return tokens;
}

export function evaluateMath(expr: string): number {
  const tokens = lex(expr);
  if (tokens.length === 0) throw new Error('empty expression');
  let pos = 0;

  const peek = (): Tok | undefined => tokens[pos];
  const consume = (): Tok => tokens[pos++] as Tok;
  const matchOp = (op: string): boolean => {
    const t = peek();
    if (t?.type === 'op' && t.value === op) {
      pos++;
      return true;
    }
    return false;
  };

  const parseAdd = (): number => {
    let left = parseMul();
    for (;;) {
      if (matchOp('+')) left += parseMul();
      else if (matchOp('-')) left -= parseMul();
      else return left;
    }
  };

  const parseMul = (): number => {
    let left = parsePow();
    for (;;) {
      if (matchOp('*')) left *= parsePow();
      else if (matchOp('/')) {
        const right = parsePow();
        if (right === 0) throw new Error('division by zero');
        left /= right;
      } else if (matchOp('%')) {
        const right = parsePow();
        if (right === 0) throw new Error('modulo by zero');
        left %= right;
      } else return left;
    }
  };

  const parsePow = (): number => {
    const base = parseUnary();
    if (matchOp('^')) return Math.pow(base, parsePow());
    return base;
  };

  const parseUnary = (): number => {
    if (matchOp('+')) return parseUnary();
    if (matchOp('-')) return -parseUnary();
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) throw new Error('unexpected end of expression');
    if (tok.type === 'num') {
      consume();
      return tok.value;
    }
    if (tok.type === 'id') {
      consume();
      if (matchOp('(')) {
        const fn = FUNCTIONS[tok.value];
        if (!fn) throw new Error(`unknown function '${tok.value}'`);
        const args: number[] = [];
        if (!matchOp(')')) {
          do {
            args.push(parseAdd());
          } while (matchOp(','));
          if (!matchOp(')')) throw new Error(`missing ')' after arguments to ${tok.value}`);
        }
        return fn(...args);
      }
      if (tok.value in CONSTANTS) return CONSTANTS[tok.value] as number;
      throw new Error(`unknown identifier '${tok.value}'`);
    }
    if (matchOp('(')) {
      const value = parseAdd();
      if (!matchOp(')')) throw new Error("missing closing ')'");
      return value;
    }
    throw new Error(`unexpected token '${tok.value}'`);
  };

  const result = parseAdd();
  if (pos < tokens.length) throw new Error(`unexpected token near '${String(tokens[pos]?.value)}'`);
  if (!Number.isFinite(result)) throw new Error('result is not finite');
  return result;
}

export function formatNumber(n: number): string {
  if (Object.is(n, -0)) return '0';
  if (Number.isInteger(n)) return String(n);
  return Number(n.toPrecision(12)).toString();
}

export const calc: CommandSpec = {
  name: 'calc',
  aliases: ['math', 'expr'],
  category: 'essentials',
  summary: 'Evaluate a mathematical expression safely (no eval)',
  usage: 'calc <expression>',
  details: [
    'Operators: +  -  *  /  %  ^  ( )',
    'Constants: pi, e, tau',
    'Functions: sqrt, abs, sin, cos, tan, log, ln, floor, ceil, round, min, max, pow',
  ],
  examples: ['calc "2 + 2 * 10"', 'calc "(15 + 25) / 8"', 'calc "sqrt(144) + 2^8"', 'calc "round(pi * 100) / 100"'],
  completion: 'none',
  run(ctx) {
    const raw = ctx.args.join(' ').trim();
    if (!raw) throw new UsageError('missing expression (try: calc "2 + 2 * 10")');
    let result: number;
    try {
      result = evaluateMath(raw);
    } catch (err) {
      throw new UsageError(err instanceof Error ? err.message : String(err));
    }
    const formatted = formatNumber(result);
    if (ctx.captured) ctx.out.print(formatted);
    else ctx.out.line(span(`${raw} = `, 'muted'), span(formatted, 'number', { bold: true }));
  },
};
