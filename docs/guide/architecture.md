# Архітектура

```
┌────────────────────────────────────────────────────────────┐
│  UI         │ <DataGrid /> ← TanStack Table + Virtual       │
├────────────────────────────────────────────────────────────┤
│  React      │ usePaginatorika() ← context + hooks           │
├────────────────────────────────────────────────────────────┤
│  Client     │ PaginatorikaClient ← кеш + SSE + state        │
├────────────────────────────────────────────────────────────┤
│  Protocol   │ PageRequest / PageResponse / Cursor (HMAC)    │
├────────────────────────────────────────────────────────────┤
│  Server     │ Kysely SQL builder + Cursor + SSE + Live      │
├────────────────────────────────────────────────────────────┤
│  Postgres   │ Keyset (sort, pk) > anchor + LISTEN/NOTIFY    │
└────────────────────────────────────────────────────────────┘
```

## Шари відповідальності

| Шар | Відповідальність | НЕ робить |
|---|---|---|
| `core` | Типи, cursor codec, hash | Жодного runtime / IO |
| `server` | SQL генерація, БД-IO, live | Жодного UI |
| `client` | Стан, кеш, SSE, URL | Жодного React |
| `react` | Hooks, Provider, virtualizer | Власна стилізація |
| `ui` | DataGrid, css | Власні запити |

Кожен пакет можна замінити: напиши свій `@paginatorika/vue`, замість `@paginatorika/ui` — власні `<table>`.

## Потік даних

1. Користувач змінює фільтр у `<FilterCell>`.
2. `usePaginatorika` дзвонить `client.setFilters(...)` — shape змінюється, кеш скидається для цього qid.
3. `client.fetchPage('first')` → `POST /ptk/page` → `Paginatorika.executePage()`.
4. Сервер компілює SQL (Kysely + filter/search/keyset compilers), виконує, повертає `PageResponse`.
5. Клієнт кладе в LRU, emit'ить `change`, React рендерить.
6. Live-подія від PG `LISTEN` → SSE → клієнт інвалідує конкретний рядок або показує banner.
