import { describe, expect, it } from 'vitest';
import { Paginatorika } from '../paginatorika.js';
import { createHttpHandler } from '../adapters/http-core.js';
import type { SqlExecutor } from '../types.js';

const SECRET = 'unit-test-secret-1234567890';

function newPtk(): Paginatorika {
  const sql: SqlExecutor = {
    async query<R>(): Promise<R[]> {
      return [{ id: 1 }, { id: 2 }] as unknown as R[];
    },
  };
  const ptk = new Paginatorika({ sql, secret: SECRET });
  ptk.registry.register({
    id: 'q.a',
    sql: 'SELECT 1',
    primaryKey: ['id'],
    columns: { id: { expr: 'id', type: 'bigint', sortable: true } },
  });
  return ptk;
}

describe('http-core adapter', () => {
  it('serves POST /page', async () => {
    const handler = createHttpHandler(newPtk());
    const req = new Request('http://x/page', {
      method: 'POST',
      body: JSON.stringify({
        qid: 'q.a',
        pageSize: 10,
        columns: ['id'],
      }),
      headers: { 'content-type': 'application/json' },
    });
    const res = await handler(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { rows: { id: number }[] };
    expect(body.rows).toHaveLength(2);
  });

  it('returns 400 on invalid JSON', async () => {
    const handler = createHttpHandler(newPtk());
    const req = new Request('http://x/page', {
      method: 'POST',
      body: 'not json',
      headers: { 'content-type': 'application/json' },
    });
    const res = await handler(req);
    expect(res.status).toBe(400);
  });

  it('returns 404 for unknown route', async () => {
    const handler = createHttpHandler(newPtk());
    const res = await handler(new Request('http://x/nope'));
    expect(res.status).toBe(404);
  });

  it('handles CORS preflight', async () => {
    const handler = createHttpHandler(newPtk(), { cors: true });
    const res = await handler(new Request('http://x/page', { method: 'OPTIONS' }));
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
  });

  it('rejects /live without qid', async () => {
    const handler = createHttpHandler(newPtk());
    const res = await handler(new Request('http://x/live'));
    expect(res.status).toBe(400);
  });

  it('opens SSE stream for /live with valid qid', async () => {
    const handler = createHttpHandler(newPtk());
    const ctrl = new AbortController();
    const res = await handler(new Request('http://x/live?qid=q.a', { signal: ctrl.signal }));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/event-stream');
    ctrl.abort();
  });
});
