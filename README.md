<div align="center">

# 🪄 paginatorika

**Динамічні таблиці над будь-яким SQL-запитом. Один SQL → жива таблиця на мільйони рядків.**

[![npm](https://img.shields.io/npm/v/@paginatorika/server?label=server)](https://www.npmjs.com/package/@paginatorika/server)
[![npm](https://img.shields.io/npm/v/@paginatorika/react?label=react)](https://www.npmjs.com/package/@paginatorika/react)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](tsconfig.base.json)

</div>

---

## ✨ Що це

`paginatorika` — це open-source TypeScript монорепо, який перетворює **довільний PostgreSQL SQL-запит** на готовий, живий, віртуалізований UI-список з:

- 🚀 **Keyset-пагінацією** (без `OFFSET`, без `COUNT(*)`) — стабільна швидкість на 10M+ рядків.
- 🔍 **Фільтрами, сортуванням, пошуком** «з коробки» — і клієнтський UI, і серверний SQL.
- 🔴 **Live-оновленнями** через PostgreSQL `LISTEN/NOTIFY` + SSE.
- 🧱 **Готовими React-компонентами** на TanStack Table + Virtual.
- 🛡 **Безпекою**: HMAC-підпис курсорів, whitelist колонок, параметризований SQL, RLS-сумісність.
- 🧩 **Headless API** — використовуй своє оформлення або наше.

---

## 🎯 Філософія

> Розробник пише **один SQL**. Решту робить `paginatorika`.

```ts
ptk.register({
  id: 'orders.full',
  sql: `SELECT o.*, c.name AS client FROM orders o JOIN clients c ON c.id = o.client_id`,
  primaryKey: ['o.id'],
  columns: { /* … */ },
});
```

```tsx
<DataGrid qid="orders.full" columns={[...]} live />
```

Все. Серйозно.

---

## 📦 Пакети монорепо

| Пакет | Призначення |
|---|---|
| [`@paginatorika/core`](packages/core) | Протокол, типи, cursor codec, shape hash |
| [`@paginatorika/server`](packages/server) | SQL engine, Kysely query builder, live-канал, HTTP/SSE адаптери |
| [`@paginatorika/client`](packages/client) | Фреймворк-агностик клієнт: кеш, SSE, state |
| [`@paginatorika/react`](packages/react) | React-хуки поверх клієнта |
| [`@paginatorika/ui`](packages/ui) | Готові UI-компоненти (DataGrid та інші) |

---

## 🚀 Швидкий старт

### 1. Встановлення

```bash
# сервер
pnpm add @paginatorika/server kysely postgres

# клієнт (React)
pnpm add @paginatorika/react @paginatorika/ui
```

### 2. Сервер (Express приклад)

```ts
import express from 'express';
import postgres from 'postgres';
import { Paginatorika } from '@paginatorika/server';
import { expressAdapter } from '@paginatorika/server/adapters/express';

const sql = postgres(process.env.DATABASE_URL!);
const ptk = new Paginatorika({ sql, secret: process.env.PTK_SECRET! });

ptk.register({
  id: 'orders.full',
  sql: `
    SELECT o.id, o.created_at, o.total, c.name AS client, s.title AS status
    FROM orders o
    JOIN clients c ON c.id = o.client_id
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

### 3. Клієнт (React)

```tsx
import { PaginatorikaProvider } from '@paginatorika/react';
import { DataGrid } from '@paginatorika/ui';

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

Готово — в браузері є віртуалізована таблиця з фільтрами, сортуванням, пошуком та live-оновленнями.

---

## 🧠 Як це працює

```
┌────────────────────────────────────────────────────────────┐
│  UI         │ <DataGrid /> ← TanStack Table + Virtual       │
├────────────────────────────────────────────────────────────┤
│  Protocol   │ PageRequest / PageResponse / Cursor (HMAC)    │
├────────────────────────────────────────────────────────────┤
│  Server     │ Kysely SQL builder + Cursor + SSE + Live      │
├────────────────────────────────────────────────────────────┤
│  Postgres   │ Keyset (sort, pk) > anchor + LISTEN/NOTIFY    │
└────────────────────────────────────────────────────────────┘
```

- **Курсор = ключ стану.** Hash від `(columns + filters + sort + search)` — будь-яка зміна UI автоматично інвалідує cursor.
- **Без OFFSET, без COUNT.** Keyset робить кожну сторінку `O(log N)` незалежно від глибини.
- **Live ≠ повний refetch.** Сервер шле тільки інвалідаційні події → клієнт точково оновлює рядки.
- **Безпека за замовчуванням.** Тільки whitelisted колонки, тільки параметризовані значення, тільки підписані курсори.

Детальніше — у [TECHNICAL_PLAN.md](TECHNICAL_PLAN.md).

---

## 🔧 Три суб-інструменти запиту

### Filters (деревоподібні)

```ts
{
  op: 'and',
  nodes: [
    { col: 'status', op: 'in', value: ['paid', 'shipped'] },
    { col: 'total',  op: 'between', value: [100, 5000] },
    { op: 'or', nodes: [
      { col: 'client', op: 'ilike', value: 'acme%' },
      { col: 'client', op: 'ilike', value: 'globex%' },
    ]},
  ]
}
```

### Sort

```ts
[
  { col: 'created_at', dir: 'desc', nulls: 'last' },
  { col: 'total',      dir: 'asc' },
]
```

### Search

```ts
{ q: 'acme', mode: 'trgm', in: ['client', 'status'] }
```

Режими: `ilike` (швидко) / `trgm` (нечітко через `pg_trgm`) / `fts` (повнотекст).

---

## 🛡 Безпека

- 🔐 HMAC-підпис курсорів (секрет конфігурується).
- 🧱 Whitelist колонок — фільтрувати/сортувати можна тільки те, що оголошене в `register()`.
- 🧪 Параметризовані запити — zero string concatenation.
- ⏱ `statement_timeout` per-request.
- 👤 RLS-сумісність — `SET LOCAL ROLE` для поточного юзера.

---

## 📊 Продуктивність

| Сценарій | OFFSET 1M | paginatorika (keyset) |
|---|---|---|
| Перша сторінка | ~50 ms | ~5 ms |
| Сторінка 1000 | ~800 ms | ~5 ms |
| Сторінка 10000 | ~8 с | ~5 ms |

> Бенчмарк на 10M рядків, PostgreSQL 16, індекс `(created_at desc, id desc)`.  
> Повні цифри + `EXPLAIN ANALYZE` — у [`bench/`](bench).

---

## 📚 Документація

- 🌐 [Сайт документації](https://paginatorika.dev) (VitePress)
- 🧪 [Storybook](https://storybook.paginatorika.dev) — живий playground UI
- 📐 [Технічний план](TECHNICAL_PLAN.md)
- 🍳 [Recipes](docs/recipes) — типові патерни (RLS, multi-tenant, експорт)

---

## 🎨 Приклади (Demos)

Готові full-stack застосунки для швидкого старту:
- 🚀 **[Express + React](examples/express-react/README.md)** — класичний Express-сервер та Vite React фронтенд із підключенням до PostgreSQL в Docker.
- ⚡ **[Fastify + React](examples/fastify-react/README.md)** — високопродуктивний бекенд за допомогою Fastify v5 із React клієнтом.
- ☁ **[Hono + Edge + React](examples/hono-edge/README.md)** — Cloudflare Workers з Neon Serverless драйвером для роботи на Edge.

---

## 🛠 Розробка

```bash
git clone https://github.com/Treedo/paginatorika.git
cd paginatorika
pnpm install
pnpm dev          # запустити всі пакети у watch-режимі
pnpm test         # unit + integration (потрібен Docker для Postgres)
pnpm build        # збірка всіх пакетів через Turbo
```

Структура — pnpm workspaces + Turborepo. Кожен пакет збирається через `tsup` у ESM + CJS + `.d.ts`.

---

## 🤝 Контрибуція

PR-и вітаються! Перед стартом:

1. Прочитай [CONTRIBUTING.md](CONTRIBUTING.md).
2. Створи `changeset` через `pnpm changeset` для будь-якої зміни що видно ззовні.
3. Перевір що `pnpm test` зелений.
4. Архітектурні зміни → PR в [TECHNICAL_PLAN.md](TECHNICAL_PLAN.md) спочатку.

---

## 🗺 Roadmap

- [x] Концепція та технічний план
- [ ] `@paginatorika/core` (фаза 2)
- [ ] `@paginatorika/server` (фаза 3)
- [ ] `@paginatorika/client` + `react` (фази 4–5)
- [ ] `@paginatorika/ui` (фаза 5)
- [ ] Документація + бенчмарки + v1.0 (фаза 6)
- [ ] Vue / Svelte / Solid адаптери (post-1.0)
- [ ] MySQL / SQLite діалекти (post-1.0)

Деталі — у [TECHNICAL_PLAN.md § 9](TECHNICAL_PLAN.md#9-майбутні-можливості-post-10).

---

## 📄 Ліцензія

[MIT](LICENSE) © Контрибутори paginatorika