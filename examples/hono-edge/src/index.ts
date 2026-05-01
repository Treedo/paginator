/**
 * Cloudflare Worker entry point.
 *
 * Створює `Paginatorika` per request (worker is stateless), монтує Hono-адаптер.
 * `live` працює у polling-режимі — LISTEN/NOTIFY на edge недоступний.
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { neon } from '@neondatabase/serverless';
import { Paginatorika } from '@paginatorika/server';
import { honoAdapter } from '@paginatorika/server/adapters/hono';

interface Env {
  DATABASE_URL: string;
  PTK_SECRET: string;
}

function makePtk(env: Env): Paginatorika {
  // neon() сумісний з postgres-js subset, що використовує @paginatorika/server
  const sql = neon(env.DATABASE_URL) as never;
  const ptk = new Paginatorika({
    sql,
    secret: env.PTK_SECRET,
    defaultPageSize: 50,
    maxPageSize: 500,
    statementTimeoutMs: 5_000,
    live: { mode: 'polling', intervalMs: 5_000 },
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
    primaryKey: ['o.id'],
    columns: {
      id:         { expr: 'o.id',         type: 'bigint',      sortable: true },
      created_at: { expr: 'o.created_at', type: 'timestamptz', sortable: true, filterable: true },
      total:      { expr: 'o.total',      type: 'numeric',     sortable: true, filterable: true },
      client:     { expr: 'c.name',       type: 'text',        searchable: true, filterable: true },
      status:     { expr: 's.title',      type: 'text',        filterable: true },
    },
  });

  return ptk;
}

const app = new Hono<{ Bindings: Env }>();

app.use('*', cors());
app.get('/health', (c) => c.json({ ok: true, runtime: 'edge' }));

app.route('/api/ptk', honoAdapter((c) => makePtk(c.env)));

export default app;
