import { describe, expect, it } from 'vitest';
import { compileFilter } from '../filter-compiler.js';
import { QueryRegistry } from '../registry.js';
import { compile } from '../sql.js';
import type { RegisteredQuery } from '../types.js';

function makeQuery(): RegisteredQuery {
  const r = new QueryRegistry();
  return r.register({
    id: 'q.test',
    sql: 'SELECT 1',
    primaryKey: ['id'],
    columns: {
      id: { expr: 'o.id', type: 'bigint', sortable: true, filterable: true },
      total: { expr: 'o.total', type: 'numeric', filterable: true, sortable: true },
      name: { expr: 'c.name', type: 'text', filterable: true, searchable: true, sortable: true },
      created_at: { expr: 'o.created_at', type: 'timestamptz', sortable: true, filterable: true },
    },
  });
}

describe('compileFilter', () => {
  const q = makeQuery();

  it('returns undefined for no filter', () => {
    expect(compileFilter(q, undefined)).toBeUndefined();
  });

  it('compiles eq', () => {
    const c = compile(compileFilter(q, { col: 'id', op: 'eq', value: 5 })!);
    expect(c.text).toBe('(o.id) = $1');
    expect(c.parameters).toEqual([5]);
  });

  it('compiles all comparison ops', () => {
    const ops = ['neq', 'gt', 'gte', 'lt', 'lte'] as const;
    const symbols: Record<string, string> = { neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' };
    for (const op of ops) {
      const c = compile(compileFilter(q, { col: 'total', op, value: 10 })!);
      expect(c.text).toBe(`(o.total) ${symbols[op]} $1`);
      expect(c.parameters).toEqual([10]);
    }
  });

  it('compiles in / nin', () => {
    const a = compile(compileFilter(q, { col: 'id', op: 'in', value: [1, 2, 3] })!);
    expect(a.text).toBe('(o.id) = ANY($1)');
    expect(a.parameters).toEqual([[1, 2, 3]]);
    const b = compile(compileFilter(q, { col: 'id', op: 'nin', value: [4, 5] })!);
    expect(b.text).toBe('(o.id) <> ALL($1)');
  });

  it('compiles between', () => {
    const c = compile(compileFilter(q, { col: 'total', op: 'between', value: [1, 5] })!);
    expect(c.text).toBe('(o.total) BETWEEN $1 AND $2');
    expect(c.parameters).toEqual([1, 5]);
  });

  it('compiles isnull / notnull', () => {
    expect(compile(compileFilter(q, { col: 'id', op: 'isnull' })!).text).toBe(
      '(o.id) IS NULL',
    );
    expect(compile(compileFilter(q, { col: 'id', op: 'notnull' })!).text).toBe(
      '(o.id) IS NOT NULL',
    );
  });

  it('compiles like/ilike/starts/ends/contains with escaping', () => {
    expect(compile(compileFilter(q, { col: 'name', op: 'like', value: 'a%b' })!).parameters)
      .toEqual(['a%b']);
    expect(compile(compileFilter(q, { col: 'name', op: 'starts', value: '50%off' })!).parameters)
      .toEqual(['50\\%off%']);
    expect(compile(compileFilter(q, { col: 'name', op: 'ends', value: 'foo_bar' })!).parameters)
      .toEqual(['%foo\\_bar']);
    expect(
      compile(compileFilter(q, { col: 'name', op: 'contains', value: 'a\\b' })!).parameters,
    ).toEqual(['%a\\\\b%']);
  });

  it('compiles AND/OR groups', () => {
    const c = compile(
      compileFilter(q, {
        op: 'and',
        nodes: [
          { col: 'id', op: 'gt', value: 1 },
          {
            op: 'or',
            nodes: [
              { col: 'name', op: 'eq', value: 'a' },
              { col: 'name', op: 'eq', value: 'b' },
            ],
          },
        ],
      })!,
    );
    expect(c.text).toContain('AND');
    expect(c.text).toContain('OR');
    expect(c.parameters).toEqual([1, 'a', 'b']);
  });

  it('compiles NOT', () => {
    const c = compile(
      compileFilter(q, {
        op: 'not',
        nodes: [{ col: 'id', op: 'eq', value: 9 }],
      })!,
    );
    expect(c.text).toBe('(NOT (o.id) = $1)');
  });

  it('throws on non-whitelisted column', () => {
    expect(() => compileFilter(q, { col: 'secret', op: 'eq', value: 1 })).toThrow();
  });
});
