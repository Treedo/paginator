---
layout: home

hero:
  name: 'paginatorika'
  text: 'Один SQL → жива таблиця'
  tagline: Keyset-пагінація, фільтри, пошук, live-оновлення та готовий React UI над довільним PostgreSQL запитом.
  image:
    src: /logo.svg
    alt: paginatorika
  actions:
    - theme: brand
      text: Швидкий старт
      link: /guide/getting-started
    - theme: alt
      text: API Reference
      link: /api/
    - theme: alt
      text: GitHub
      link: https://github.com/Treedo/paginatorika

features:
  - icon: 🚀
    title: Keyset-пагінація
    details: Без OFFSET, без COUNT(*). Кожна сторінка O(log N) — стабільні 5ms на 10M рядків.
  - icon: 🔍
    title: Filters · Sort · Search
    details: Деревоподібні фільтри, multi-column sort, три режими пошуку (ilike/trgm/fts).
  - icon: 🔴
    title: Live через LISTEN/NOTIFY
    details: Інкрементальні інвалідації через PG-тригери та SSE. Без полінгу. Без перезапитів.
  - icon: 🧱
    title: TanStack Table + Virtual
    details: Готовий <DataGrid /> з sticky header, resize, reorder, inline-фільтрами та live-banner.
  - icon: 🛡
    title: Безпека за замовчуванням
    details: HMAC курсорів, whitelist колонок, параметризований SQL, statement_timeout, RLS-сумісність.
  - icon: 🧩
    title: Headless API
    details: Використовуй наш UI або власний — `usePaginatorika()` віддає state, дії та virtualizer.
---

## За 60 секунд

```ts
// сервер
ptk.register({
  id: 'orders.full',
  sql: `SELECT o.*, c.name AS client FROM orders o JOIN clients c ON c.id = o.client_id`,
  primaryKey: ['o.id'],
  columns: {
    id:      { expr: 'o.id',         type: 'bigint',      sortable: true },
    created: { expr: 'o.created_at', type: 'timestamptz', sortable: true, filterable: true },
    client:  { expr: 'c.name',       type: 'text',        searchable: true, filterable: true },
  },
  liveSources: ['orders'],
});
```

```tsx
// клієнт
<DataGrid
  qid="orders.full"
  columns={[
    { key: 'id',      title: '#' },
    { key: 'created', title: 'Created', format: 'datetime' },
    { key: 'client',  title: 'Client',  filter: 'text', search: true },
  ]}
  live
/>
```
