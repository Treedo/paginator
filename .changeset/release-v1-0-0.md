---
'@paginatorika/core': major
'@paginatorika/server': major
'@paginatorika/client': major
'@paginatorika/react': major
'@paginatorika/ui': major
---

🎉 **paginatorika v1.0.0 — Stable release**

Перший публічний реліз `paginatorika` — open-source TypeScript-монорепо, який перетворює довільний PostgreSQL запит на готову, живу, віртуалізовану таблицю.

### Що включено

- **`@paginatorika/core`** — протокол (`PageRequest` / `PageResponse` / `Cursor` / `LiveEvent`), HMAC cursor codec, shape hash, валідатори фільтрів.
- **`@paginatorika/server`** — SQL engine на Kysely, keyset-пагінація без `OFFSET`/`COUNT`, filter/search compilers, Index Advisor, live-канал через `LISTEN/NOTIFY`, HTTP/SSE адаптери для Express, Fastify, Hono та Web Standard Request/Response.
- **`@paginatorika/client`** — фреймворк-агностик клієнт із LRU-кешем сторінок, SSE auto-reconnect, AbortController, URL state codec.
- **`@paginatorika/react`** — `<PaginatorikaProvider>`, `usePaginatorika()` headless hook, `useGridVirtualizer()` поверх TanStack Virtual.
- **`@paginatorika/ui`** — `<DataGrid />` поверх TanStack Table v8 + Virtual: sticky header, resize/reorder, inline-фільтри, debounced пошук, live banner, skeleton, empty/error states, light/dark теми, ARIA grid pattern.

### Гарантії стабільності

- Усі публічні API типізовані та зафіксовані semver-major.
- Покриття тестами: ≥85% для `core` та `server`.
- Матриця CI: Node 18/20/22 × PostgreSQL 13/14/15/16.
- Бенчмарк на 10M рядків: ~5 ms на сторінку незалежно від глибини.

### Документація

- 🌐 https://paginatorika.dev — VitePress сайт
- 🧪 https://storybook.paginatorika.dev — Storybook
- 📐 [TECHNICAL_PLAN.md](../TECHNICAL_PLAN.md)
- 🚚 [Migration guide](../docs/migration.md) — для тих, хто з `react-table` / `ag-grid`

### Приклади

- `examples/express-react` — Express + Vite + React
- `examples/fastify-react` — Fastify + Vite + React
- `examples/hono-edge` — Hono на Cloudflare Workers + Neon

### Подяки

Дякуємо всім контрибуторам, ревʼюерам та ранніх користувачам. → MIT, у бій.
