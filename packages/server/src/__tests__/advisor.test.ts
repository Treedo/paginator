import { describe, expect, it } from 'vitest';
import { recommendIndexes } from '../advisor/index-advisor.js';
import { QueryRegistry } from '../registry.js';

describe('index advisor', () => {
  it('recommends keyset + filter + trgm indexes when liveSources known', () => {
    const r = new QueryRegistry();
    const q = r.register({
      id: 'orders.full',
      sql: 'SELECT 1',
      primaryKey: ['id'],
      liveSources: ['orders'],
      columns: {
        id: { expr: 'o.id', type: 'bigint', sortable: true },
        created_at: { expr: 'o.created_at', type: 'timestamptz', sortable: true, filterable: true },
        name: { expr: 'c.name', type: 'text', searchable: true, filterable: true },
      },
    });
    const recs = recommendIndexes(q);
    expect(recs.some((x) => x.reason.includes('keyset'))).toBe(true);
    expect(recs.some((x) => x.ddl.includes('gin'))).toBe(true);
    expect(recs.some((x) => x.reason.startsWith('filter'))).toBe(true);
  });

  it('returns manual hint without liveSources', () => {
    const r = new QueryRegistry();
    const q = r.register({
      id: 'q.x',
      sql: 'SELECT 1',
      primaryKey: ['id'],
      columns: { id: { expr: 'o.id', type: 'bigint' } },
    });
    const recs = recommendIndexes(q);
    expect(recs).toHaveLength(1);
    expect(recs[0]?.reason).toBe('no liveSources declared');
  });
});
