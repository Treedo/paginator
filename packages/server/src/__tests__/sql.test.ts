import { describe, expect, it } from 'vitest';
import { compile, join, raw, sql, SqlFragment } from '../sql.js';

describe('sql template tag', () => {
  it('parameterizes scalar interpolations', () => {
    const f = sql`SELECT ${1}, ${'a'}`;
    const c = compile(f);
    expect(c.text).toBe('SELECT $1, $2');
    expect(c.parameters).toEqual([1, 'a']);
  });

  it('inlines raw fragments', () => {
    const f = sql`SELECT ${raw('NOW()')} WHERE x = ${5}`;
    const c = compile(f);
    expect(c.text).toBe('SELECT NOW() WHERE x = $1');
    expect(c.parameters).toEqual([5]);
  });

  it('composes nested fragments', () => {
    const inner = sql`x = ${1} AND y = ${2}`;
    const outer = sql`SELECT * WHERE ${inner} AND z = ${3}`;
    const c = compile(outer);
    expect(c.text).toBe('SELECT * WHERE x = $1 AND y = $2 AND z = $3');
    expect(c.parameters).toEqual([1, 2, 3]);
  });

  it('joins parts', () => {
    const parts = [sql`a = ${1}`, sql`b = ${2}`, sql`c = ${3}`];
    const c = compile(join(parts, ' AND '));
    expect(c.text).toBe('a = $1 AND b = $2 AND c = $3');
    expect(c.parameters).toEqual([1, 2, 3]);
  });

  it('handles empty join and single', () => {
    expect(compile(join([], ', ')).text).toBe('');
    expect(compile(join([sql`one`], ', ')).text).toBe('one');
  });

  it('rejects malformed fragment', () => {
    expect(() => new SqlFragment(['a'], [1])).toThrow();
  });
});
