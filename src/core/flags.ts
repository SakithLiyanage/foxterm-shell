/**
 * Tiny typed option parser used by every command.
 * Supports `-a`, combined `-la`, `--all`, `--size=10MB`, `--size 10MB`,
 * `-n 5`, `-5` style numeric shorthands (opt-in) and `--` terminator.
 */

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

export interface FlagSpec {
  /** Boolean flags: map of short or long alias -> canonical name. */
  boolean?: Record<string, string>;
  /** Flags taking a value: map of short or long alias -> canonical name. */
  string?: Record<string, string>;
  /** Allow `-5` to mean `{ [numericFlag]: '5' }` (head/tail style). */
  numericFlag?: string;
  /** Stop parsing options at the first positional argument. */
  stopAtPositional?: boolean;
}

export interface ParsedFlags {
  flags: Set<string>;
  options: Record<string, string>;
  positional: string[];
}

export function parseFlags(args: readonly string[], spec: FlagSpec = {}): ParsedFlags {
  const bools = spec.boolean ?? {};
  const strings = spec.string ?? {};
  const flags = new Set<string>();
  const options: Record<string, string> = {};
  const positional: string[] = [];

  let i = 0;
  let onlyPositional = false;

  while (i < args.length) {
    const arg = args[i] as string;

    if (onlyPositional || arg === '-' || !arg.startsWith('-')) {
      positional.push(arg);
      if (spec.stopAtPositional) onlyPositional = true;
      i++;
      continue;
    }

    if (arg === '--') {
      onlyPositional = true;
      i++;
      continue;
    }

    if (arg.startsWith('--')) {
      const body = arg.slice(2);
      const eq = body.indexOf('=');
      const name = eq === -1 ? body : body.slice(0, eq);
      if (name in strings) {
        const canonical = strings[name] as string;
        let value: string | undefined;
        if (eq !== -1) value = body.slice(eq + 1);
        else {
          value = args[i + 1];
          i++;
        }
        if (value === undefined) throw new UsageError(`option '--${name}' requires a value`);
        options[canonical] = value;
      } else if (name in bools) {
        if (eq !== -1) throw new UsageError(`option '--${name}' does not take a value`);
        flags.add(bools[name] as string);
      } else {
        throw new UsageError(`unknown option '--${name}'`);
      }
      i++;
      continue;
    }

    // Short flags, possibly combined.
    const body = arg.slice(1);
    if (spec.numericFlag && /^\d+$/.test(body)) {
      options[spec.numericFlag] = body;
      i++;
      continue;
    }
    for (let j = 0; j < body.length; j++) {
      const ch = body[j] as string;
      if (ch in strings) {
        const canonical = strings[ch] as string;
        const rest = body.slice(j + 1);
        const value: string | undefined = rest.length > 0 ? rest : args[i + 1];
        if (rest.length === 0) i++;
        if (value === undefined) throw new UsageError(`option '-${ch}' requires a value`);
        options[canonical] = value;
        break;
      }
      if (ch in bools) {
        flags.add(bools[ch] as string);
        continue;
      }
      throw new UsageError(`invalid option -- '${ch}'`);
    }
    i++;
  }

  return { flags, options, positional };
}
