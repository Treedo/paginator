/**
 * Cloudflare Worker entry point.
 *
 * Створює `Paginatorika` per request (worker is stateless), монтує Hono-адаптер.
 * `live` працює у polling-режимі — LISTEN/NOTIFY на edge недоступний.
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { neon, neonConfig } from '@neondatabase/serverless';
import type { SqlExecutor } from '@paginatorika/server';

// Redirect Neon HTTP requests to a local proxy when the database host is local.
// In production (real Neon Cloud), the default endpoint is used automatically.
neonConfig.fetchEndpoint = (host) => {
  if (host === '127.0.0.1' || host === 'localhost') {
    return 'http://localhost:5556/sql';
  }
  return `https://api.${host}/sql`;
};
import { Paginatorika } from '@paginatorika/server';
import { createHttpHandler } from '@paginatorika/server/adapters/hono';

interface Env {
  DATABASE_URL: string;
  PTK_SECRET: string;
}

function makePtk(env: Env): Paginatorika {
  // Обгорнути neon() драйвер у SqlExecutor інтерфейс
  const neonClient = neon(env.DATABASE_URL);
  
  const sql: SqlExecutor = {
    query: async (text, opts) => {
      try {
        const params = opts.parameters.length > 0 ? opts.parameters : [];
        console.log('[ptk.sql.query] Execute:', {
          text: text.substring(0, 100),
          paramsLength: params.length,
          statementTimeoutMs: opts.statementTimeoutMs,
        });
        const result = await neonClient(text, params as any);
        console.log('[ptk.sql.query] Result rows:', (result as any[]).length);
        return result as any[];
      } catch (error) {
        console.error('[ptk.sql.query] Error:', error);
        throw error;
      }
    },
  };
  const ptk = new Paginatorika({
    sql,
    secret: env.PTK_SECRET,
    maxPageSize: 500,
    defaultStatementTimeoutMs: 5_000,
  });

  ptk.register({
    id: 'orders.full',
    sql: `
      SELECT o.id, o.created_at, o.total,
             c.name AS client,
             s.title AS status
      FROM orders o
      JOIN clients  c ON c.id = o.client_id
      JOIN statuses s ON s.id = o.status_id
      WHERE o.deleted_at IS NULL
    `,
    primaryKey: ['id'],
    columns: {
      id:         { expr: 'id',         type: 'bigint',      sortable: true },
      created_at: { expr: 'created_at', type: 'timestamptz', sortable: true, filterable: true },
      total:      { expr: 'total',      type: 'numeric',     sortable: true, filterable: true },
      client:     { expr: 'client',     type: 'text',        searchable: true, filterable: true },
      status:     { expr: 'status',     type: 'text',        filterable: true },
    },
  });

  return ptk;
}

const app = new Hono<{ Bindings: Env }>();

app.use('*', cors());
app.get('/health', (c) => c.json({ ok: true, runtime: 'edge' }));

app.all('/api/ptk/*', async (c) => {
  try {
    const handler = createHttpHandler(makePtk(c.env), { basePath: '/api/ptk' });
    const response = await handler(c.req.raw);
    return response;
  } catch (error) {
    console.error('[ptk] Error:', error);
    return c.json(
      { 
        error: String(error), 
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      500
    );
  }
});

export default app;
