import { describe, expect, it } from 'vitest';
import {
  buildKeysetPredicate,
  buildOrderBy,
  resolveSortKey,
} from '../keyset.js';
import { QueryRegistry } from '../registry.js';
import { compile } from '../sql.js';
import type { RegisteredQuery } from '../types.js';

function makeQuery(): RegisteredQuery {
  const r = new QueryRegistry();
  return r.register({
    id: 'q.k',
    sql: 'SELECT 1',
    primaryKey: ['id'],
    columns: {
      id: { expr: 'o.id', type: 'bigint', sortable: true },
      created_at: { expr: 'o.created_at', type: 'timestamptz', sortable: true },
      total: { expr: 'o.total', type: 'numeric', sortable: true },
      name: { expr: 'c.name', type: 'text', sortable: true },
    },
  });
}

describe('keyset', () => {
  const q = makeQuery();

  it('appends pk to sort key', () => {
    const keys = resolveSortKey(q, [{ col: 'created_at', dir: 'desc' }], false);
    expect(keys.map((k) => k.name)).toEqual(['created_at', 'id']);
    expect(keys[0]?.dir).toBe('desc');
    expect(keys[0]?.nulls).toBe('first');
    expect(keys[1]?.dir).toBe('asc');
  });

  it('inverts dir/nulls when reversed', () => {
    const keys = resolveSortKey(q, [{ col: 'created_at', dir: 'desc', nulls: 'last' }], true);
    expect(keys[0]?.dir).toBe('asc');
    expect(keys[0]?.nulls).toBe('first');
    expect(keys[1]?.dir).toBe('desc');
  });

  it('rejects non-sortable column', () => {
    const r = new QueryRegistry();
    const bad = r.register({
      id: 'b.b',
      sql: 'SELECT 1',
      primaryKey: ['id'],
      columns: { id: { expr: 'i', type: 'bigint', sortable: true }, x: { expr: 'x', type: 'text' } },
    });
    expect(() => resolveSortKey(bad, [{ col: 'x', dir: 'asc' }], false)).toThrow();
  });

  it('builds ORDER BY', () => {
    const keys = resolveSortKey(q, [{ col: 'created_at', dir: 'desc' }], false);
    const c = compile(buildOrderBy(keys));
    expect(c.text).toBe('(o.created_at) DESC NULLS FIRST, (o.id) ASC NULLS LAST');
  });

  it('builds keyset predicate (single asc nulls last, anchor not null)', () => {
    const keys = resolveSortKey(q, [{ col: 'created_at', dir: 'asc' }], false);
    // anchor: [created_at='2024-01-01', id=10]
    const c = compile(buildKeysetPredicate(keys, ['2024-01-01', 10]));
    expect(c.text).toContain('o.created_at) > $1::timestamptz');
    expect(c.text).toContain('IS NULL'); // ASC NULLS LAST → NULL is "after"
    expect(c.parameters).toEqual(['2024-01-01', '2024-01-01', 10]);
  });

  it('builds keyset (asc nulls last, anchor IS NULL → only equal+rest)', () => {
    const keys = resolveSortKey(q, [{ col: 'name', dir: 'asc', nulls: 'last' }], false);
    const c = compile(buildKeysetPredicate(keys, [null, 1]));
    // strictlyAfter = FALSE → reduces to (eq AND rest)
    expect(c.text).toContain('IS NULL');
    expect(c.text).toContain('(o.id) > $');
  });

  it('builds keyset (asc nulls first, anchor IS NULL → c IS NOT NULL ...)', () => {
    const keys = resolveSortKey(q, [{ col: 'name', dir: 'asc', nulls: 'first' }], false);
    const c = compile(buildKeysetPredicate(keys, [null, 1]));
    expect(c.text).toContain('IS NOT NULL');
  });

  it('builds keyset (desc nulls last, anchor not null)', () => {
    const keys = resolveSortKey(q, [{ col: 'created_at', dir: 'desc', nulls: 'last' }], false);
    const c = compile(buildKeysetPredicate(keys, ['2024-01-01', 10]));
    expect(c.text).toContain('< $1::timestamptz OR');
    expect(c.text).toContain('IS NULL');
  });

  it('builds keyset (desc nulls first, anchor null)', () => {
    const keys = resolveSortKey(q, [{ col: 'name', dir: 'desc', nulls: 'first' }], false);
    const c = compile(buildKeysetPredicate(keys, [null, 1]));
    expect(c.text).toContain('IS NOT NULL');
  });

  it('rejects anchor mismatch', () => {
    const keys = resolveSortKey(q, [{ col: 'id', dir: 'asc' }], false);
    expect(() => buildKeysetPredicate(keys, [1, 2, 3])).toThrow();
  });
});
