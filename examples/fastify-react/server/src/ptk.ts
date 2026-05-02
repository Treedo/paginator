/**
 * Реєстрація qid `orders.full` для Fastify-прикладу.
 * Майже ідентична до express-react/server, окрім порту БД.
 */

import postgres from 'postgres';
import { Paginatorika, createPostgresExecutor } from '@paginatorika/server';

export const sql = postgres(
  process.env.DATABASE_URL ?? 'postgres://ptk:ptk@localhost:5433/ptk_demo_fastify',
  { max: 10 },
);

export const ptk = new Paginatorika({
  sql: createPostgresExecutor(sql),
  secret: process.env.PTK_SECRET ?? 'dev-secret-change-me-min-32-bytes-_____',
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
  liveSources: ['orders', 'clients', 'statuses'],
});
