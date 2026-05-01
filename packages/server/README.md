# @paginatorika/server

> SQL engine + keyset-пагінація + live-канал + HTTP/SSE адаптери для **paginatorika**.

Реалізує фазу 3 [TECHNICAL_PLAN.md](../../TECHNICAL_PLAN.md):
**реєстрація запитів → keyset SQL builder → filter/search compilers → live-канал на `LISTEN/NOTIFY` → адаптери для Web Standard / Express / Fastify / Hono.**

## Встановлення

```bash
pnpm add @paginatorika/server postgres
```

> `postgres` (porsager) — peer-залежність. Можна підключити будь-який інший
> SQL-клієнт, реалізувавши інтерфейс `SqlExecutor`.

## Швидкий старт

```ts
import postgres from 'postgres';
import { Paginatorika, createPostgresExecutor } from '@paginatorika/server';
import { expressAdapter } from '@paginatorika/server/adapters/express';

const pg = postgres(process.env.DATABASE_URL!);
const ptk = new Paginatorika({
  sql: createPostgresExecutor(pg),
  secret: process.env.PTK_SECRET!,
  maxPageSize: 500,
});

ptk.register({
  id: 'orders.full',
  sql: `
    SELECT o.id, o.created_at, o.total, c.name AS client
    FROM orders o JOIN clients c ON c.id = o.client_id
    WHERE o.deleted_at IS NULL
  `,
  primaryKey: ['id'],
  columns: {
    id:         { expr: 'o.id',         type: 'bigint',      sortable: true },
    created_at: { expr: 'o.created_at', type: 'timestamptz', sortable: true, filterable: true },
    total:      { expr: 'o.total',      type: 'numeric',     sortable: true, filterable: true },
    client:     { expr: 'c.name',       type: 'text',        searchable: true, filterable: true },
  },
  liveSources: ['orders'],
});

await ptk.init();                          // auto-detect pg_trgm / hypopg
await ptk.installTriggers('orders.full');  // згенерує + встановить тригери

app.use('/api/ptk', expressAdapter(ptk));
```

## Архітектура

| Модуль | Призначення |
|---|---|
| `Paginatorika` | основний клас (registry + engine + live + advisor) |
| `engine.ts` | побудова та виконання keyset-запитів |
| `keyset.ts` | ORDER BY + WHERE-предикати з підтримкою NULLS FIRST/LAST |
| `filter-compiler.ts` | `FilterNode` → параметризований SQL |
| `search-compiler.ts` | три режими: `ilike` / `trgm` / `fts` |
| `live/channel.ts` | LISTEN/NOTIFY + debounce + дедуп |
| `live/triggers.ts` | генерація `pg_notify` тригерів |
| `advisor/index-advisor.ts` | рекомендації `CREATE INDEX` (+ опціонально `hypopg`) |
| `adapters/*` | HTTP/SSE адаптери |

## SQL Engine: шаблон

```sql
WITH base AS (<USER_SQL>)
SELECT <projection>
FROM base
WHERE <filters?> AND <search?> AND <keyset?>
ORDER BY <sort_cols, pk>
LIMIT $pageSize + 1;
```

- **Keyset-only** (без `OFFSET` / `row_number`): `(c1, c2, pk) > (a1, a2, a_pk)` з повною підтримкою `ASC/DESC × NULLS FIRST/LAST`.
- **Backward (`prev`)**: інверсія `dir` + reverse результату.
- **`statement_timeout`** виставляється через `SET LOCAL` у транзакції на запит.
- **RLS**: `context.role` → `SET LOCAL ROLE`.

## Безпека

- HMAC-SHA256 підпис курсорів (через `@paginatorika/core`).
- Whitelist колонок: фільтрувати/сортувати можна тільки те, що оголошене в `register()`.
- Усі значення — параметризовані (`$1..$N`), нуль string-конкатенацій з даними.
- Cap на `pageSize` (default `500`, override per-qid).
- `assertColumnExpr()` блокує `;`, `--`, `/* */`, незбалансовані дужки.

## HTTP API

| Метод | Шлях | Призначення |
|---|---|---|
| `POST` | `/page` | `PageRequest` → `PageResponse` |
| `GET`  | `/live?qid=…` | SSE-канал live-подій |

## Live channel

- Один логічний `LISTEN ptk:<qid>` на процес.
- `pg_notify` payload — JSON: `{ type, op, pk }`.
- Дебаунс батчу (`liveDebounceMs`, default `50`) + дедуплікація за PK+op.

## Тестування

```bash
pnpm --filter @paginatorika/server test
```

> Інтеграційні тести (testcontainers + реальний PostgreSQL) — додаються у фазі 6.
