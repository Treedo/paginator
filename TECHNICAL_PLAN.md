# 📐 Технічний план розробки пакету `paginatorika`

> Open-source TypeScript монорепо для динамічних таблиць над довільним PostgreSQL запитом.  
> Мета: розробник пише **один SQL** → отримує живу таблицю на мільйони рядків з фільтрами, сортуванням, пошуком, live-оновленнями та готовим UI.

---

## 0. Глосарій

| Термін | Значення |
|---|---|
| **qid** | стабільний id зареєстрованого SQL-запиту |
| **shape** | хеш стану списку (columns + filters + sort + search) |
| **cursor** | підписаний keyset-anchor поточної позиції |
| **anchor** | значення `(sort_cols..., pk)` останнього видимого рядка |
| **live event** | повідомлення з PG `LISTEN/NOTIFY` про зміну джерельної таблиці |

---

## 1. Архітектура монорепо

```
paginatorika/
├── package.json                 # pnpm workspace root
├── pnpm-workspace.yaml
├── turbo.json
├── biome.json
├── tsconfig.base.json
├── .changeset/
├── packages/
│   ├── core/                    # @paginatorika/core
│   ├── server/                  # @paginatorika/server
│   ├── client/                  # @paginatorika/client
│   ├── react/                   # @paginatorika/react
│   └── ui/                      # @paginatorika/ui
├── examples/
│   ├── express-react/
│   ├── fastify-react/
│   └── hono-edge/
└── docs/                        # VitePress сайт
```

### Технологічний стек

| Шар | Інструмент |
|---|---|
| Монорепо | pnpm workspaces + Turborepo |
| Build | tsup (ESM + CJS + .d.ts) |
| Lint/Format | Biome |
| Test | Vitest + testcontainers-node |
| Versioning | Changesets |
| Docs | VitePress + TypeDoc + Storybook |
| CI | GitHub Actions |

---

## 2. Дорожня карта (6 фаз / ~12 тижнів)

### Фаза 1 — Фундамент
- Ініціалізація монорепо (pnpm + Turbo + Biome).
- Базовий `tsconfig.base.json`, спільні build-скрипти.
- CI: lint, type-check, test, build на кожен PR.
- Changesets pipeline → автопубліки в npm.

### Фаза 2 — `@paginatorika/core`
Чистий TS пакет без runtime-залежностей.
- Типи протоколу: `PageRequest`, `PageResponse`, `Cursor`, `FilterNode`, `SortSpec`, `SearchSpec`, `LiveEvent`.
- Cursor codec: `encode/decode` (base64url + JSON), HMAC-підпис.
- Shape hash: детермінований hash стану списку.
- Filter validator: AST → нормалізована форма + перевірка whitelisted колонок.
- 100% покриття unit-тестами.

### Фаза 3 — `@paginatorika/server`

**Залежності:** `kysely`, `postgres` (porsager), `@paginatorika/core`.

#### 3.1 Реєстрація запитів
```ts
ptk.register({
  id, sql, primaryKey, columns: { name: { expr, type, sortable, filterable, searchable } },
  liveSources?: string[],
  stability?: 'keyset' | 'snapshot' | 'versioned',
});
```

#### 3.2 SQL Engine
- Обгортка `WITH base AS (<USER_SQL>)` через Kysely.
- **Keyset-only** (без `row_number()`): `(sort_col, pk) > (last_val, last_pk)`.
- Підтримка ASC/DESC + NULLS FIRST/LAST з коректними predicates.
- Пагінація `prev` через інверсію `ORDER BY` + reverse результату.
- `LIMIT pageSize + 1` для `hasNext`.
- `statement_timeout` per-request.

#### 3.3 Filter compiler
- Дерево `FilterNode` → параметризовані SQL-вирази.
- Підтримка операторів: `eq, neq, gt, gte, lt, lte, in, nin, between, isnull, notnull, like, ilike, starts, ends, contains`.
- Whitelist-перевірка по `columns` з `register()`.

#### 3.4 Search compiler
- Три режими: `ilike`, `trgm` (`pg_trgm`), `fts` (`tsvector`).
- Auto-detection доступних розширень при старті + warning якщо немає.

#### 3.5 Index Advisor
- На старті генерує рекомендації `CREATE INDEX` для оголошених sort/filter/search.
- Опціонально через `hypopg` тестує реальний `EXPLAIN`.

#### 3.6 Live channel
- Автоматична генерація PG-тригерів `pg_notify('ptk:<qid>', ...)`.
- Один пул `LISTEN` на процес (через `postgres` library).
- Дедуплікація + батчинг подій (debounce 50ms).

#### 3.7 HTTP/SSE адаптери
```
adapters/
├── http-core.ts     # Web Standard Request/Response
├── express.ts
├── fastify.ts
└── hono.ts
```
- `POST /ptk/page` — отримати сторінку.
- `GET /ptk/live?qid=...` — SSE-канал live-подій.

#### 3.8 Безпека
- HMAC-підпис курсора (секрет з конфігу).
- Cap на `pageSize` (default 500).
- RLS-friendly: кожен запит виконується від ролі поточного юзера через `SET LOCAL`.

### Фаза 4 — `@paginatorika/client` 

Vanilla TS, фреймворк-агностик.
- `PaginatorikaClient` клас:
  - `fetchPage(direction, cursor)`,
  - `setFilters / setSort / setSearch / setColumns` → автоматичний rebuild shape,
  - LRU-кеш сторінок (ключ = cursor),
  - SSE підписка з auto-reconnect (експоненційний backoff),
  - `AbortController` для in-flight скасування,
  - URL state codec (`?ptk=...`).
- Event emitter: `change`, `invalidate`, `error`.

### Фаза 5 — `@paginatorika/react` + `@paginatorika/ui`

#### 5.1 React adapter (`@paginatorika/react`)
- `PaginatorikaProvider` (endpoint, auth, options).
- `usePaginatorika({ qid, columns, ... })` — headless hook повертає:
  - `rows`, `isLoading`, `isFetchingNext`, `hasNext/Prev`,
  - `setFilter / setSort / setSearch`,
  - `liveBanner` (нові записи зверху),
  - `virtualizer` (TanStack Virtual instance).
- Інтеграція з TanStack Query (опціонально як peer).

#### 5.2 UI компоненти (`@paginatorika/ui`)
- `<DataGrid />` — готова таблиця:
  - TanStack Table v8 + TanStack Virtual,
  - Sticky header, resize колонок, reorder,
  - Inline-фільтри в шапці (text, range, enum, date),
  - Глобальний пошук (debounced),
  - Live banner «↑ N нових записів»,
  - Skeleton-рядки під час fetch,
  - Empty/Error states.
- Стилізація: CSS Variables + CSS Modules (нульові runtime-залежності).
- Темізація через `data-theme` атрибут.
- Доступність: ARIA grid pattern, keyboard navigation.

### Фаза 6 — Документація, приклади, реліз 1.0

- VitePress сайт: getting started, API reference, recipes.
- Storybook для всіх UI-компонентів.
- 3 повні приклади: Express+React, Fastify+React, Hono on Edge.
- Бенчмарки: keyset vs offset на 10M рядків (з графіками + EXPLAIN).
- Migration guide (для тих хто з `react-table` / `ag-grid`).
- Release `v1.0.0` через Changesets.

---

## 3. Деталі реалізації SQL Engine

### 3.1 Шаблон згенерованого запиту (без `row_number`)

```sql
WITH base AS (
  SELECT * FROM (<USER_SQL>) u
)
SELECT *
FROM base
WHERE
  -- фільтри
  ($1::text IS NULL OR <col> = $1)
  AND
  -- пошук
  (<col> %% $2)              -- pg_trgm
  AND
  -- keyset
  (<sort_col>, <pk>) > ($anchor_sort, $anchor_pk)
ORDER BY <sort_col> ASC, <pk> ASC
LIMIT $page_size + 1;
```

### 3.2 Multi-column sort + NULLS

Для `ORDER BY a DESC NULLS LAST, b ASC, id ASC`:

```sql
WHERE (a, b, id) < ($a, $b, $id)
   OR (a IS NULL AND ($b, $id) > ($b_anchor, $id_anchor))
```

Compiler має генерувати ці комбінації автоматично, з тестами на всі 8 варіантів `(asc/desc) × (nulls first/last) × (with/without nulls in anchor)`.

### 3.3 Backward pagination

- Інвертувати кожен `dir` у `SortSpec`,
- Інвертувати keyset-оператор,
- Виконати запит,
- `result.reverse()` перед поверненням клієнту.

---

## 4. Протокол (фінальний)

```ts
// PageRequest
{
  qid: string,
  cursor?: string,                    // опціонально, без → перша сторінка
  pageSize: number,
  filters?: FilterNode,
  sort?: SortSpec[],
  search?: { q: string, mode: 'ilike'|'trgm'|'fts', in?: string[] },
  columns: string[]
}

// PageResponse
{
  rows: Row[],
  cursors: { next?: string, prev?: string },
  hasNext: boolean,
  hasPrev: boolean,
  shape: string,
  estimatedTotal?: number,
  serverTime: string,
  cursorInvalidated?: boolean         // якщо shape змінився
}

// LiveEvent (SSE)
{ type: 'invalidate', qid, pk, op: 'INSERT'|'UPDATE'|'DELETE' }
{ type: 'shape-stale', qid }          // структурні зміни в джерелі
```

---

## 5. Тестова стратегія

| Рівень | Покриття |
|---|---|
| **Unit** (`core`) | 100% — cursor, hash, filter AST, validators |
| **Unit** (`server`) | SQL builder snapshots, всі sort/nulls варіанти |
| **Integration** | Реальний Postgres через `testcontainers`: keyset correctness, race conditions, LISTEN/NOTIFY, RLS |
| **UI** | Testing Library + Storybook interaction tests |
| **Bench** | 10K / 1M / 10M рядків — час ~ const на сторінку |
| **Fuzz** | Випадкові FilterNode → перевірка що SQL валідний і безпечний |

---

## 6. CI/CD pipeline (GitHub Actions)

```
on: [push, pull_request]
jobs:
  ├── lint           (Biome)
  ├── typecheck      (tsc --noEmit)
  ├── test-unit      (Vitest)
  ├── test-integ     (Vitest + Postgres service container)
  ├── build          (Turbo)
  └── release        (Changesets, тільки на main)
```

---

## 7. Безпека (must-have перед 1.0)

- [x] HMAC-підпис cursor (configurable secret).
- [x] Whitelisting колонок (фільтри/сортування/пошук тільки оголошені).
- [x] Параметризовані запити (zero string concatenation).
- [x] `statement_timeout` per-request.
- [x] `pageSize` cap.
- [x] RLS-сумісність (`SET LOCAL ROLE`).
- [x] Аудит залежностей через `pnpm audit` в CI.

---

## 8. Definition of Done для v1.0

- ✅ Всі 5 пакетів опубліковані в npm.
- ✅ Документація з 3 робочими прикладами.
- ✅ Бенчмарк на 10M рядків з реальними цифрами.
- ✅ CI зелений на Node 18/20/22.
- ✅ PostgreSQL 13/14/15/16 у матриці тестів.
- ✅ Storybook deployed (Chromatic / GH Pages).
- ✅ ≥85% покриття тестами для `core` та `server`.
- ✅ Ліцензія MIT, CONTRIBUTING.md, CODE_OF_CONDUCT.md.

---

## 9. Майбутні можливості (post-1.0)

- Vue / Svelte / Solid адаптери поверх `@paginatorika/client`.
- MySQL / SQLite адаптери (інші діалекти Kysely).
- Server-side aggregations (sum, avg, group by) у тій же сторінці.
- Materialized view manager — auto-refresh для важких SQL.
- Власний CLI: `npx paginatorika init` → інтерактивна реєстрація запитів.
- Адаптер для tRPC / GraphQL.

---

## 10. Ризики та мітигації

| Ризик | Мітигація |
|---|---|
| Складний SQL ламає планер | Materialized view fallback + Index Advisor warnings |
| Користувач забув індекс | Dev-mode: жирний console warning + EXPLAIN дамп |
| Cursor drift при snapshot expiration | Graceful fallback до keyset з `cursorInvalidated` |
| Великий pageSize кладе сервер | Hard cap + per-qid override + rate limiting hook |
| LISTEN/NOTIFY зі сторонніми писаннями | Polling fallback (configurable interval) |

---

**Готово. Цей план — джерело правди для всіх PR-ів. Будь-яка зміна архітектури → PR в цей файл.**