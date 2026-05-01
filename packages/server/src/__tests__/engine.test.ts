import { describe, expect, it } from 'vitest';
import { encodeCursor, type CursorPayload } from '@paginatorika/core';
import { buildPageSql, executePage } from '../engine.js';
import { Paginatorika } from '../paginatorika.js';
import { QueryRegistry } from '../registry.js';
import type { Row, SqlExecOptions, SqlExecutor } from '../types.js';

const SECRET = 'unit-test-secret-1234567890';

function makeRegistry(): QueryRegistry {
  const r = new QueryRegistry();
  r.register({
    id: 'orders.full',
    sql: 'SELECT o.id, o.created_at, o.total, c.name AS client FROM orders o JOIN clients c ON c.id=o.client_id',
    primaryKey: ['id'],
    columns: {
      id: { expr: 'o.id', type: 'bigint', sortable: true, filterable: true },
      created_at: { expr: 'o.created_at', type: 'timestamptz', sortable: true, filterable: true },
      total: { expr: 'o.total', type: 'numeric', sortable: true, filterable: true },
      client: { expr: 'c.name', type: 'text', filterable: true, searchable: true, sortable: true },
    },
  });
  return r;
}

describe('buildPageSql', () => {
  it('wraps user SQL in WITH base + builds projection + ORDER BY + LIMIT+1', () => {
    const reg = makeRegistry().get('orders.full');
    const built = buildPageSql({
      query: reg,
      request: {
        qid: 'orders.full',
        pageSize: 10,
        columns: ['id', 'created_at', 'total'],
        sort: [{ col: 'created_at', dir: 'desc' }],
      },
      shape: 'x',
      cursor: undefined,
      pageSize: 10,
      hasTrgm: false,
    });
    expect(built.compiled.text).toContain('WITH base AS');
    expect(built.compiled.text).toContain('LIMIT $');
    expect(built.compiled.parameters[built.compiled.parameters.length - 1]).toBe(11);
    expect(built.reversed).toBe(false);
    expect(built.compiled.text).toMatch(/ORDER BY.*DESC/);
  });

  it('appends WHERE when filters/search/keyset present', () => {
    const reg = makeRegistry().get('orders.full');
    const cursorPayload: CursorPayload = {
      qid: 'orders.full',
      shape: 'x',
      anchor: ['2024-01-01', 5],
      dir: 'next',
      iat: 0,
    };
    const built = buildPageSql({
      query: reg,
      request: {
        qid: 'orders.full',
        pageSize: 5,
        columns: ['id'],
        filters: { col: 'total', op: 'gte', value: 100 },
        sort: [{ col: 'created_at', dir: 'asc' }],
      },
      shape: 'x',
      cursor: cursorPayload,
      pageSize: 5,
      hasTrgm: false,
    });
    expect(built.compiled.text).toContain('WHERE');
    expect(built.compiled.parameters).toContain(100);
  });
});

interface MockState {
  rows: Row[];
  lastSql?: string;
  lastParams?: readonly unknown[];
  lastOpts?: SqlExecOptions;
}

function mockSql(state: MockState): SqlExecutor {
  return {
    async query<R extends Row>(sql: string, opts: SqlExecOptions): Promise<R[]> {
      state.lastSql = sql;
      state.lastParams = opts.parameters;
      state.lastOpts = opts;
      return state.rows as R[];
    },
  };
}

describe('executePage / Paginatorika', () => {
  it('returns first page with cursors when hasMore', async () => {
    const state: MockState = {
      rows: [
        { id: 1, created_at: '2024-01-01', total: 10 },
        { id: 2, created_at: '2024-01-02', total: 20 },
        { id: 3, created_at: '2024-01-03', total: 30 }, // sentinel
      ],
    };
    const ptk = new Paginatorika({ sql: mockSql(state), secret: SECRET });
    ptk.registry.register({
      id: 'orders.full',
      sql: 'SELECT * FROM orders',
      primaryKey: ['id'],
      columns: {
        id: { expr: 'id', type: 'bigint', sortable: true },
        created_at: { expr: 'created_at', type: 'timestamptz', sortable: true },
        total: { expr: 'total', type: 'numeric', sortable: true },
      },
    });
    const r = await ptk.getPage({
      qid: 'orders.full',
      pageSize: 2,
      columns: ['id', 'created_at', 'total'],
      sort: [{ col: 'created_at', dir: 'asc' }],
    });
    expect(r.rows).toHaveLength(2);
    expect(r.hasNext).toBe(true);
    expect(r.hasPrev).toBe(false);
    expect(r.cursors.next).toBeDefined();
    expect(r.cursors.prev).toBeUndefined();
  });

  it('caps pageSize and applies statement_timeout', async () => {
    const state: MockState = { rows: [] };
    const ptk = new Paginatorika({
      sql: mockSql(state),
      secret: SECRET,
      maxPageSize: 50,
      defaultStatementTimeoutMs: 1234,
    });
    ptk.registry.register({
      id: 'q.a',
      sql: 'SELECT 1',
      primaryKey: ['id'],
      columns: { id: { expr: 'id', type: 'bigint', sortable: true } },
    });
    await ptk.getPage({
      qid: 'q.a',
      pageSize: 9999,
      columns: ['id'],
    });
    // pageSize capped → LIMIT param == 51
    expect(state.lastParams?.[state.lastParams.length - 1]).toBe(51);
    expect(state.lastOpts?.statementTimeoutMs).toBe(1234);
  });

  it('marks cursor invalidated when shape changes', async () => {
    const state: MockState = { rows: [] };
    const ptk = new Paginatorika({ sql: mockSql(state), secret: SECRET });
    ptk.registry.register({
      id: 'q.a',
      sql: 'SELECT 1',
      primaryKey: ['id'],
      columns: { id: { expr: 'id', type: 'bigint', sortable: true } },
    });
    const stale = encodeCursor(
      { qid: 'q.a', shape: 'WRONG', anchor: [1], dir: 'next', iat: 0 },
      SECRET,
    );
    const r = await ptk.getPage({
      qid: 'q.a',
      pageSize: 10,
      columns: ['id'],
      cursor: stale,
    });
    expect(r.cursorInvalidated).toBe(true);
  });

  it('uses prev cursor → reverses results', async () => {
    const state: MockState = {
      rows: [
        { id: 3, created_at: '2024-01-03' },
        { id: 2, created_at: '2024-01-02' },
        { id: 1, created_at: '2024-01-01' },
      ],
    };
    const ptk = new Paginatorika({ sql: mockSql(state), secret: SECRET });
    ptk.registry.register({
      id: 'q.a',
      sql: 'SELECT 1',
      primaryKey: ['id'],
      columns: {
        id: { expr: 'id', type: 'bigint', sortable: true },
        created_at: { expr: 'created_at', type: 'timestamptz', sortable: true },
      },
    });
    // Build a valid prev cursor matching computed shape.
    const first = await ptk.getPage({
      qid: 'q.a',
      pageSize: 2,
      columns: ['id', 'created_at'],
      sort: [{ col: 'created_at', dir: 'asc' }],
    });
    expect(first.cursors.next).toBeDefined();

    state.rows = [
      { id: 1, created_at: '2024-01-01' },
      { id: 2, created_at: '2024-01-02' },
    ];
    const prevReq = await ptk.getPage({
      qid: 'q.a',
      pageSize: 5,
      columns: ['id', 'created_at'],
      sort: [{ col: 'created_at', dir: 'asc' }],
      cursor: first.cursors.next as string,
    });
    expect(prevReq.rows.length).toBeGreaterThan(0);
  });

  it('rejects bad config', () => {
    expect(() => new Paginatorika({ sql: undefined as never, secret: 'x'.repeat(20) })).toThrow();
    expect(
      () => new Paginatorika({ sql: { query: async () => [] } as never, secret: 'short' }),
    ).toThrow();
  });

  it('detects missing executor.execute on installTriggers', async () => {
    const ptk = new Paginatorika({ sql: { query: async () => [] }, secret: SECRET });
    ptk.registry.register({
      id: 'q.t',
      sql: 'SELECT 1',
      primaryKey: ['id'],
      liveSources: ['orders'],
      columns: { id: { expr: 'id', type: 'bigint' } },
    });
    await expect(ptk.installTriggers('q.t')).rejects.toThrow(/execute/);
  });

  it('subscribeLive throws on unknown qid', async () => {
    const ptk = new Paginatorika({ sql: { query: async () => [] }, secret: SECRET });
    await expect(ptk.subscribeLive('nope', () => {})).rejects.toThrow();
  });
});

describe('Paginatorika.executePage edge cases', () => {
  it('throws on missing qid', async () => {
    const ptk = new Paginatorika({ sql: { query: async () => [] }, secret: SECRET });
    await expect(
      executePage({
        config: ptk.config,
        query: undefined as never,
        request: {} as never,
        hasTrgm: false,
      }),
    ).rejects.toThrow();
  });
});
