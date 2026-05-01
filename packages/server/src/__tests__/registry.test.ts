import { describe, expect, it } from 'vitest';
import { QueryRegistry, RegistryError } from '../registry.js';

const baseOpts = {
  id: 'orders.full',
  sql: 'SELECT 1',
  primaryKey: ['id'] as const,
  columns: {
    id: { expr: 'o.id', type: 'bigint' as const, sortable: true },
    name: { expr: 'c.name', type: 'text' as const, filterable: true, searchable: true },
  },
};

describe('QueryRegistry', () => {
  it('registers and retrieves', () => {
    const r = new QueryRegistry();
    const reg = r.register(baseOpts);
    expect(r.get('orders.full')).toBe(reg);
    expect(r.has('orders.full')).toBe(true);
    expect(r.list()).toHaveLength(1);
    expect(reg.filterableSet.has('name')).toBe(true);
    expect(reg.sortableSet.has('id')).toBe(true);
    expect(reg.searchableSet.has('name')).toBe(true);
    expect(reg.pkDefs[0]?.name).toBe('id');
  });

  it('rejects duplicate qid', () => {
    const r = new QueryRegistry();
    r.register(baseOpts);
    expect(() => r.register(baseOpts)).toThrow(RegistryError);
  });

  it('rejects empty sql / pk', () => {
    const r = new QueryRegistry();
    expect(() => r.register({ ...baseOpts, sql: '   ' })).toThrow();
    expect(() => r.register({ ...baseOpts, id: 'x.y', primaryKey: [] })).toThrow();
  });

  it('rejects pk column not declared', () => {
    const r = new QueryRegistry();
    expect(() =>
      r.register({ ...baseOpts, id: 'x.y', primaryKey: ['missing'] }),
    ).toThrow(/primaryKey column/);
  });

  it('throws on unknown get', () => {
    const r = new QueryRegistry();
    expect(() => r.get('nope')).toThrow(RegistryError);
  });

  it('rejects bad column', () => {
    const r = new QueryRegistry();
    expect(() =>
      r.register({
        ...baseOpts,
        id: 'q.bad',
        columns: { 'bad name': { expr: 'x', type: 'text' } },
        primaryKey: ['bad name'],
      }),
    ).toThrow();
  });
});
