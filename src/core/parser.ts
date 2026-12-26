/**
 * FOXTERM command-line parser.
 *
 * Grammar (a small, safe subset of POSIX sh):
 *   list      := pipeline ( (';' | '&&' | '||') pipeline )*
 *   pipeline  := command ( '|' command )*
 *   command   := word+ ( ('>' | '>>' | '<') word )*
 *
 * Supports single quotes (literal), double quotes (with \" \\ \$ escapes and
 * $VAR expansion), backslash escapes, `~` expansion and glob markers.
 * Nothing here ever evaluates code — words are plain strings.
 */

export class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParseError';
  }
}

export type Operator = '|' | '>' | '>>' | '<' | '&&' | '||' | ';';

export interface WordToken {
  type: 'word';
  value: string;
  /** True when the word contains an unquoted `*` or `?`. */
  glob: boolean;
  /** True when any part of the word was quoted. */
  quoted: boolean;
}

export interface OperatorToken {
  type: 'op';
  value: Operator;
}

export type Token = WordToken | OperatorToken;

export interface TokenizeOptions {
  env?: Record<string, string>;
  home?: string;
}

const VAR_START = /[A-Za-z_]/;
const VAR_CHAR = /[A-Za-z0-9_]/;

export function tokenize(input: string, options: TokenizeOptions = {}): Token[] {
  const env = options.env ?? {};
  const home = options.home ?? '/home/fox';
  const tokens: Token[] = [];

  let value = '';
  let inWord = false;
  let glob = false;
  let quoted = false;
  let i = 0;

  const pushWord = () => {
    if (inWord) tokens.push({ type: 'word', value, glob, quoted });
    value = '';
    inWord = false;
    glob = false;
    quoted = false;
  };

  const readVariable = (): string | null => {
    // input[i] === '$'
    const next = input[i + 1];
    if (next === '{') {
      const end = input.indexOf('}', i + 2);
      if (end === -1) throw new ParseError('bad substitution: missing "}"');
      const name = input.slice(i + 2, end);
      i = end + 1;
      return env[name] ?? '';
    }
    if (next !== undefined && (VAR_START.test(next) || next === '?')) {
      let j = i + 1;
      if (next === '?') {
        j = i + 2;
      } else {
        while (j < input.length && VAR_CHAR.test(input[j] ?? '')) j++;
      }
      const name = input.slice(i + 1, j);
      i = j;
      return env[name] ?? '';
    }
    return null;
  };

  while (i < input.length) {
    const ch = input[i] as string;

    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      pushWord();
      i++;
      continue;
    }

    if (ch === '#' && !inWord) {
      // Comment until end of line.
      break;
    }

    // Operators
    if (ch === '|' || ch === '&' || ch === ';' || ch === '>' || ch === '<') {
      const two = input.slice(i, i + 2);
      let op: Operator | null = null;
      if (two === '&&' || two === '||' || two === '>>') op = two;
      else if (ch === '|' || ch === ';' || ch === '>' || ch === '<') op = ch;
      if (op === null) throw new ParseError(`unexpected character '${ch}' (background jobs are not supported)`);
      pushWord();
      tokens.push({ type: 'op', value: op });
      i += op.length;
      continue;
    }

    if (ch === "'") {
      const end = input.indexOf("'", i + 1);
      if (end === -1) throw new ParseError('unterminated single quote');
      value += input.slice(i + 1, end);
      inWord = true;
      quoted = true;
      i = end + 1;
      continue;
    }

    if (ch === '"') {
      inWord = true;
      quoted = true;
      i++;
      let closed = false;
      while (i < input.length) {
        const c = input[i] as string;
        if (c === '"') {
          closed = true;
          i++;
          break;
        }
        if (c === '\\') {
          const n = input[i + 1];
          if (n === '"' || n === '\\' || n === '$' || n === '`') {
            value += n;
            i += 2;
            continue;
          }
          if (n === 'n') {
            value += '\n';
            i += 2;
            continue;
          }
          if (n === 't') {
            value += '\t';
            i += 2;
            continue;
          }
          value += c;
          i++;
          continue;
        }
        if (c === '$') {
          const expanded = readVariable();
          if (expanded !== null) {
            value += expanded;
            continue;
          }
        }
        value += c;
        i++;
      }
      if (!closed) throw new ParseError('unterminated double quote');
      continue;
    }

    if (ch === '\\') {
      const n = input[i + 1];
      if (n === undefined) throw new ParseError('unexpected end of input after "\\"');
      value += n;
      inWord = true;
      i += 2;
      continue;
    }

    if (ch === '$') {
      const expanded = readVariable();
      if (expanded !== null) {
        value += expanded;
        inWord = true;
        continue;
      }
    }

    if (ch === '~' && !inWord) {
      const n = input[i + 1];
      if (n === undefined || n === '/' || n === ' ' || n === '\t' || n === ';' || n === '|' || n === '>' || n === '<' || n === '&') {
        value += home;
        inWord = true;
        i++;
        continue;
      }
    }

    if (ch === '*' || ch === '?') glob = true;
    value += ch;
    inWord = true;
    i++;
  }

  pushWord();
  return tokens;
}

export interface Redirect {
  op: '>' | '>>';
  target: string;
}

export interface SimpleCommand {
  argv: WordToken[];
  redirects: Redirect[];
  /** File to read stdin from (`< file`). The last one wins, like sh. */
  input?: string;
}

export interface Pipeline {
  commands: SimpleCommand[];
}

export type ListConnector = ';' | '&&' | '||';

export interface CommandListItem {
  pipeline: Pipeline;
  /** How this pipeline relates to the *previous* one. */
  connector: ListConnector | null;
}

export function parse(input: string, options: TokenizeOptions = {}): CommandListItem[] {
  const tokens = tokenize(input, options);
  const items: CommandListItem[] = [];

  let connector: ListConnector | null = null;
  let pipeline: Pipeline = { commands: [] };
  let current: SimpleCommand = { argv: [], redirects: [] };

  const finishCommand = (context: string) => {
    if (current.argv.length === 0) {
      if (current.redirects.length > 0 || current.input !== undefined) throw new ParseError('redirection without a command');
      throw new ParseError(`syntax error near unexpected token '${context}'`);
    }
    pipeline.commands.push(current);
    current = { argv: [], redirects: [] };
  };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i] as Token;
    if (token.type === 'word') {
      current.argv.push(token);
      continue;
    }
    switch (token.value) {
      case '>':
      case '>>': {
        const target = tokens[i + 1];
        if (!target || target.type !== 'word') throw new ParseError(`expected a file name after '${token.value}'`);
        current.redirects.push({ op: token.value, target: target.value });
        i++;
        break;
      }
      case '<': {
        const target = tokens[i + 1];
        if (!target || target.type !== 'word') throw new ParseError("expected a file name after '<'");
        current.input = target.value;
        i++;
        break;
      }
      case '|':
        finishCommand('|');
        break;
      case ';':
      case '&&':
      case '||':
        finishCommand(token.value);
        items.push({ pipeline, connector });
        pipeline = { commands: [] };
        connector = token.value;
        break;
    }
  }

  if (current.argv.length > 0 || current.redirects.length > 0 || current.input !== undefined) {
    finishCommand('newline');
  } else if (pipeline.commands.length > 0) {
    // Trailing pipe, e.g. "ls |"
    throw new ParseError("syntax error: expected a command after '|'");
  }

  if (pipeline.commands.length > 0) {
    items.push({ pipeline, connector });
  } else if (connector === '&&' || connector === '||') {
    throw new ParseError(`syntax error: expected a command after '${connector}'`);
  }

  return items;
}

/** Quote a string so it survives a round trip through the tokenizer. */
export function quoteArg(arg: string): string {
  if (arg === '') return "''";
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(arg)) return arg;
  return `'${arg.replace(/'/g, `'\\''`)}'`;
}

export interface ListSegment {
  /** Raw, unexpanded source text of one pipeline. */
  text: string;
  connector: ListConnector | null;
}

/**
 * Split a command line at top-level `;`, `&&` and `||` without expanding
 * anything, so each pipeline can be expanded right before it runs. That is
 * what makes `NAME=fox; echo $NAME` see the new value, as in sh.
 * Quotes, escapes and comments are respected; validation is left to `parse`.
 */
export function splitList(input: string): ListSegment[] {
  const segments: ListSegment[] = [];
  let connector: ListConnector | null = null;
  let start = 0;
  let i = 0;
  let atWordStart = true;
  const push = (end: number) => {
    segments.push({ text: input.slice(start, end), connector });
  };
  while (i < input.length) {
    const ch = input[i] as string;
    if (ch === '\\') {
      i += 2;
      atWordStart = false;
      continue;
    }
    if (ch === "'") {
      const end = input.indexOf("'", i + 1);
      i = end === -1 ? input.length : end + 1;
      atWordStart = false;
      continue;
    }
    if (ch === '"') {
      i++;
      while (i < input.length && input[i] !== '"') i += input[i] === '\\' ? 2 : 1;
      i++;
      atWordStart = false;
      continue;
    }
    if (ch === '#' && atWordStart) break;
    const two = input.slice(i, i + 2);
    if (two === '&&' || two === '||' || ch === ';') {
      push(i);
      connector = ch === ';' ? ';' : (two as ListConnector);
      i += ch === ';' ? 1 : 2;
      start = i;
      atWordStart = true;
      continue;
    }
    atWordStart = /\s|[|<>]/.test(ch);
    i++;
  }
  push(Math.min(i, input.length));
  return segments.filter((s, idx) => s.text.trim() !== '' || idx === 0);
}
