/**
 * A deliberately small TOML-subset parser for MozKit-style setup scripts.
 *
 * Supported: comments, `key = "basic string"`, `key = 'literal string'`,
 * integers, booleans, (multi-line) arrays of those values, `[table]` and
 * `[[array.of.tables]]` headers. That is everything the MozKit script schema
 * (title / description / [[action]] description, tool, arguments) needs.
 */

export type TomlValue = string | number | boolean | TomlValue[] | TomlTable;
export interface TomlTable {
  [key: string]: TomlValue;
}

export class TomlError extends Error {
  readonly line: number;
  constructor(message: string, line: number) {
    super(`line ${line}: ${message}`);
    this.name = 'TomlError';
    this.line = line;
  }
}

const BARE_KEY = /^[A-Za-z0-9_-]+$/;

function stripComment(line: string): string {
  let inBasic = false;
  let inLiteral = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\' && inBasic) {
      i++;
      continue;
    }
    if (ch === '"' && !inLiteral) inBasic = !inBasic;
    else if (ch === "'" && !inBasic) inLiteral = !inLiteral;
    else if (ch === '#' && !inBasic && !inLiteral) return line.slice(0, i);
  }
  return line;
}

function bracketBalance(text: string): number {
  let depth = 0;
  let inBasic = false;
  let inLiteral = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\' && inBasic) {
      i++;
      continue;
    }
    if (ch === '"' && !inLiteral) inBasic = !inBasic;
    else if (ch === "'" && !inBasic) inLiteral = !inLiteral;
    else if (!inBasic && !inLiteral) {
      if (ch === '[') depth++;
      if (ch === ']') depth--;
    }
  }
  return depth;
}

class ValueReader {
  private pos = 0;
  constructor(
    private readonly src: string,
    private readonly line: number,
  ) {}

  private skipWs() {
    while (/\s/.test(this.src[this.pos] ?? '')) this.pos++;
  }

  readValue(): TomlValue {
    this.skipWs();
    const ch = this.src[this.pos];
    if (ch === '"') return this.readBasic();
    if (ch === "'") return this.readLiteral();
    if (ch === '[') return this.readArray();
    const rest = this.src.slice(this.pos);
    const match = /^(true|false|[+-]?\d+(?:\.\d+)?)/.exec(rest);
    if (!match) throw new TomlError(`invalid value '${rest.trim().slice(0, 20)}'`, this.line);
    this.pos += match[0].length;
    const raw = match[1] as string;
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return Number(raw);
  }

  private readBasic(): string {
    this.pos++; // opening quote
    let out = '';
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos] as string;
      if (ch === '"') {
        this.pos++;
        return out;
      }
      if (ch === '\\') {
        const n = this.src[this.pos + 1];
        const map: Record<string, string> = { n: '\n', t: '\t', '"': '"', '\\': '\\', r: '\r' };
        if (n === undefined || !(n in map)) throw new TomlError(`invalid escape '\\${n ?? ''}'`, this.line);
        out += map[n];
        this.pos += 2;
        continue;
      }
      out += ch;
      this.pos++;
    }
    throw new TomlError('unterminated string', this.line);
  }

  private readLiteral(): string {
    const end = this.src.indexOf("'", this.pos + 1);
    if (end === -1) throw new TomlError('unterminated literal string', this.line);
    const value = this.src.slice(this.pos + 1, end);
    this.pos = end + 1;
    return value;
  }

  private readArray(): TomlValue[] {
    this.pos++; // [
    const values: TomlValue[] = [];
    for (;;) {
      while (/\s/.test(this.src[this.pos] ?? '')) this.pos++;
      if (this.src[this.pos] === ']') {
        this.pos++;
        return values;
      }
      if (this.pos >= this.src.length) throw new TomlError('unterminated array', this.line);
      values.push(this.readValue());
      while (/\s/.test(this.src[this.pos] ?? '')) this.pos++;
      if (this.src[this.pos] === ',') this.pos++;
      else if (this.src[this.pos] !== ']') throw new TomlError('expected "," or "]" in array', this.line);
    }
  }

  assertEnd() {
    while (/\s/.test(this.src[this.pos] ?? '')) this.pos++;
    if (this.pos < this.src.length) throw new TomlError(`unexpected trailing content '${this.src.slice(this.pos)}'`, this.line);
  }
}

function getTablePath(root: TomlTable, path: string[], line: number, arrayOfTables: boolean): TomlTable {
  let table = root;
  path.forEach((key, index) => {
    const last = index === path.length - 1;
    const existing = table[key];
    if (last && arrayOfTables) {
      const arr = existing === undefined ? [] : existing;
      if (!Array.isArray(arr)) throw new TomlError(`'${key}' is not an array of tables`, line);
      const fresh: TomlTable = {};
      arr.push(fresh);
      table[key] = arr;
      table = fresh;
      return;
    }
    if (existing === undefined) {
      const fresh: TomlTable = {};
      table[key] = fresh;
      table = fresh;
    } else if (Array.isArray(existing)) {
      const lastItem = existing[existing.length - 1];
      if (typeof lastItem !== 'object' || lastItem === null || Array.isArray(lastItem)) {
        throw new TomlError(`'${key}' is not a table`, line);
      }
      table = lastItem;
    } else if (typeof existing === 'object') {
      table = existing;
    } else {
      throw new TomlError(`'${key}' is already a value`, line);
    }
  });
  return table;
}

export function parseToml(source: string): TomlTable {
  const root: TomlTable = {};
  let current = root;
  const lines = source.replace(/\r\n?/g, '\n').split('\n');

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    let text = stripComment(lines[i] as string).trim();
    if (text === '') continue;

    const header = /^\[\[\s*([^\]]+?)\s*\]\]$/.exec(text) ?? /^\[\s*([^\]]+?)\s*\]$/.exec(text);
    if (header) {
      const isArray = text.startsWith('[[');
      const path = (header[1] as string).split('.').map((k) => k.trim());
      if (path.some((k) => !BARE_KEY.test(k))) throw new TomlError(`invalid table name '${header[1]}'`, lineNo);
      current = getTablePath(root, path, lineNo, isArray);
      continue;
    }

    const eq = text.indexOf('=');
    if (eq === -1) throw new TomlError(`expected 'key = value', found '${text}'`, lineNo);
    const key = text.slice(0, eq).trim();
    if (!BARE_KEY.test(key)) throw new TomlError(`invalid key '${key}'`, lineNo);
    if (Object.hasOwn(current, key)) throw new TomlError(`duplicate key '${key}'`, lineNo);

    let valueText = text.slice(eq + 1).trim();
    // Multi-line arrays: keep consuming lines until brackets balance.
    while (bracketBalance(valueText) > 0 && i + 1 < lines.length) {
      i++;
      text = stripComment(lines[i] as string).trim();
      valueText += ' ' + text;
    }
    if (valueText === '') throw new TomlError(`missing value for '${key}'`, lineNo);
    const reader = new ValueReader(valueText, lineNo);
    current[key] = reader.readValue();
    reader.assertEnd();
  }

  return root;
}
