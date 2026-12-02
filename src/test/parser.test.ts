import { describe, expect, it } from 'vitest';
import { parse, ParseError, tokenize } from '../core/parser';

describe('command parser', () => {
  it('tokenizes words and whitespace cleanly', () => {
    const tokens = tokenize('  ls   -la   documents  ');
    expect(tokens).toEqual([
      { type: 'word', value: 'ls', glob: false, quoted: false },
      { type: 'word', value: '-la', glob: false, quoted: false },
      { type: 'word', value: 'documents', glob: false, quoted: false },
    ]);
  });

  it('handles single and double quoted arguments with spaces and escapes', () => {
    const tokens = tokenize(`echo "hello \\"fox\\"" 'literal $USER' path\\ with\\ spaces`, {
      env: { USER: 'fox' },
    });
    expect(tokens.map((t) => t.value)).toEqual(['echo', 'hello "fox"', 'literal $USER', 'path with spaces']);
  });

  it('expands environment variables in double quotes and unquoted words, and expands ~', () => {
    const tokens = tokenize('echo "$USER in $HOME" ~/docs', {
      env: { USER: 'fox', HOME: '/home/fox' },
      home: '/home/fox',
    });
    expect(tokens.map((t) => t.value)).toEqual(['echo', 'fox in /home/fox', '/home/fox/docs']);
  });

  it('ignores comments starting with #', () => {
    const items = parse('echo hi # trailing comment');
    expect(items).toHaveLength(1);
    expect(items[0]?.pipeline.commands[0]?.argv.map((w) => w.value)).toEqual(['echo', 'hi']);
  });

  it('parses pipes, redirections and connectors (;, &&, ||)', () => {
    const items = parse('ls -la | grep fox > out.txt && echo done || echo fail');
    expect(items).toHaveLength(3);
    expect(items[0]?.pipeline.commands).toHaveLength(2);
    expect(items[0]?.pipeline.commands[1]?.redirects).toEqual([{ op: '>', target: 'out.txt' }]);
    expect(items[1]?.connector).toBe('&&');
    expect(items[2]?.connector).toBe('||');
  });

  it('throws ParseError for unterminated quotes and trailing pipes', () => {
    expect(() => parse('echo "unterminated')).toThrow(ParseError);
    expect(() => parse("echo 'unterminated")).toThrow(ParseError);
    expect(() => parse('ls |')).toThrow(ParseError);
    expect(() => parse('echo hi >')).toThrow(ParseError);
  });
});
