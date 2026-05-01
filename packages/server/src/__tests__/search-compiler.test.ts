import { describe, expect, it } from 'vitest';
import { QueryRegistry } from '../registry.js';
import { compileSearch } from '../search-compiler.js';
import { compile } from '../sql.js';
import type { RegisteredQuery } from '../types.js';

function makeQuery(): RegisteredQuery {
  const r = new QueryRegistry();
  return r.register({
    id: 'q.s',
    sql: 'SELECT 1',
    primaryKey: ['id'],
    columns: {
      id: { expr: 'o.id', type: 'bigint' },
      name: { expr: 'c.name', type: 'text', searchable: true },
      title: { expr: 's.title', type: 'text', searchable: true },
    },
  });
}

describe('compileSearch', () => {
  const q = makeQuery();

  it('returns undefined for empty', () => {
    expect(compileSearch(q, undefined)).toBeUndefined();
    expect(compileSearch(q, { q: '', mode: 'ilike' })).toBeUndefined();
  });

  it('ilike across all searchable cols', () => {
    const c = compile(compileSearch(q, { q: 'foo', mode: 'ilike' })!);
    expect(c.text).toBe('((c.name) ILIKE $1 OR (s.title) ILIKE $2)');
    expect(c.parameters).toEqual(['%foo%', '%foo%']);
  });

  it('ilike escapes wildcards', () => {
    const c = compile(compileSearch(q, { q: '50%', mode: 'ilike' })!);
    expect(c.parameters[0]).toBe('%50\\%%');
  });

  it('trgm uses % operator when extension available', () => {
    const c = compile(compileSearch(q, { q: 'foo', mode: 'trgm' }, { hasTrgm: true })!);
    expect(c.text).toBe('((c.name) % $1 OR (s.title) % $2)');
    expect(c.parameters).toEqual(['foo', 'foo']);
  });

  it('trgm falls back to ilike without extension', () => {
    const c = compile(compileSearch(q, { q: 'foo', mode: 'trgm' }, { hasTrgm: false })!);
    expect(c.text).toContain('ILIKE');
  });

  it('fts uses to_tsvector / plainto_tsquery', () => {
    const c = compile(compileSearch(q, { q: 'foo bar', mode: 'fts' })!);
    expect(c.text).toContain('to_tsvector');
    expect(c.text).toContain('plainto_tsquery');
    expect(c.parameters).toEqual(['foo bar']);
  });

  it('limits to "in" cols and validates', () => {
    const c = compile(compileSearch(q, { q: 'x', mode: 'ilike', in: ['name'] })!);
    expect(c.text).toBe('((c.name) ILIKE $1)');
    expect(() => compileSearch(q, { q: 'x', mode: 'ilike', in: ['id'] })).toThrow();
  });
});
