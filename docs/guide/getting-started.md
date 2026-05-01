# Швидкий старт

## Передумови

- Node.js ≥ 18.18
- PostgreSQL ≥ 13 (рекомендовано 16)
- React 18+ (для UI)
- (Опціонально) розширення `pg_trgm` — для нечіткого пошуку

## Встановлення

::: code-group
```bash [pnpm]
pnpm add @paginatorika/server kysely postgres
pnpm add @paginatorika/react @paginatorika/ui
```
```bash [npm]
npm i @paginatorika/server kysely postgres
npm i @paginatorika/react @paginatorika/ui
```
```bash [yarn]
yarn add @paginatorika/server kysely postgres
yarn add @paginatorika/react @paginatorika/ui
```
:::

## 1. Сервер

```ts
import express from 'express';
import postgres from 'postgres';
import { Paginatorika } from '@paginatorika/server';
import { expressAdapter } from '@paginatorika/server/adapters/express';

const sql = postgres(process.env.DATABASE_URL!);
const ptk = new Paginatorika({
  sql,
  secret: process.env.PTK_SECRET!,         // секрет для HMAC курсорів
  defaultPageSize: 50,
  maxPageSize: 500,
  statementTimeoutMs: 5_000,
});

ptk.register({
  id: 'orders.full',
  sql: `
    SELECT o.id, o.created_at, o.total, c.name AS client, s.title AS status
    FROM orders o
    JOIN clients c  ON c.id = o.client_id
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
  liveSources: ['orders', 'clients', 'statuses'],
});

const app = express();
app.use('/api/ptk', expressAdapter(ptk));
app.listen(3000);
```

Маршрути, що з'являються:

| Метод | Шлях | Опис |
|---|---|---|
| `POST` | `/api/ptk/page` | повертає сторінку |
| `GET`  | `/api/ptk/live?qid=...` | SSE-канал live-подій |

## 2. Клієнт

```tsx
import { PaginatorikaProvider } from '@paginatorika/react';
import { DataGrid } from '@paginatorika/ui';
import '@paginatorika/ui/styles.css';

export default function App() {
  return (
    <PaginatorikaProvider endpoint="/api/ptk">
      <DataGrid
        qid="orders.full"
        columns={[
          { key: 'id',         title: '#',       width: 80 },
          { key: 'created_at', title: 'Created', format: 'datetime' },
          { key: 'client',     title: 'Client',  filter: 'text', search: true },
          { key: 'status',     title: 'Status',  filter: 'enum' },
          { key: 'total',      title: 'Total',   filter: 'range', format: 'money' },
        ]}
        defaultSort={[{ col: 'created_at', dir: 'desc' }]}
        live
      />
    </PaginatorikaProvider>
  );
}
```

Готово — у браузері віртуалізована таблиця з фільтрами, сортуванням, пошуком та live-оновленнями.

## 3. Рекомендовані індекси

Index Advisor підкаже на старті:

```
[ptk] Recommended index for "orders.full":
  CREATE INDEX CONCURRENTLY orders_full_keyset
  ON orders (created_at DESC NULLS LAST, id DESC);
```

Створи його — і keyset стане `O(log N)`.

## Далі

- [Концепти](./concepts) — qid, shape, cursor, anchor
- [Live-канал](./server-live) — як налаштувати тригери
- [DataGrid](./ui-datagrid) — повний API таблиці
- [Recipes](/recipes/) — RLS, multi-tenant, експорт
