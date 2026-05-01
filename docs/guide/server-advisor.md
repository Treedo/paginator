# Index Advisor

На старті `paginatorika` аналізує всі `register()` і пропонує `CREATE INDEX` для:

- Кожного `sortable: true` → індекс на `(sort_col DESC, pk DESC)`.
- Кожного `filterable: true` → btree або GIN залежно від типу.
- `searchable: true` + `mode: 'trgm'` → GIN з `gin_trgm_ops`.
- `searchable: true` + `mode: 'fts'` → GIN з `to_tsvector(...)`.

## Приклад виводу

```
[paginatorika/advisor] Query "orders.full":
  ✓ Found index: orders (created_at desc, id desc)
  ✗ Missing  : clients (name gin_trgm_ops)
    → CREATE INDEX CONCURRENTLY clients_name_trgm
      ON clients USING GIN (name gin_trgm_ops);
```

## hypopg integration (опціонально)

Якщо встановлено розширення `hypopg`, advisor створює гіпотетичні індекси та виконує `EXPLAIN` — щоб показати реальний план.

```ts
const ptk = new Paginatorika({ sql, advisor: { useHypopg: true } });
await ptk.runAdvisor({ explain: true });
```

## CI guard

В CI можна впасти, якщо забутий індекс:

```ts
const report = await ptk.runAdvisor();
if (report.missing.length > 0) process.exit(1);
```
