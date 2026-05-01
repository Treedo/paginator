# Server-side aggregations

Хочеш `SUM(total)` під таблицею? Зроби окремий qid:

```ts
ptk.register({
  id: 'orders.aggregate',
  sql: `SELECT COUNT(*) AS cnt, SUM(o.total) AS total FROM orders o WHERE o.deleted_at IS NULL`,
  primaryKey: ['cnt'],
  columns: {
    cnt:   { expr: 'COUNT(*)',   type: 'bigint' },
    total: { expr: 'SUM(o.total)', type: 'numeric' },
  },
});
```

І відрендери поряд:

```tsx
function AggregateBar({ filters }) {
  const { rows } = usePaginatorika({ qid: 'orders.aggregate', columns: ['cnt', 'total'], defaultFilters: filters });
  const a = rows[0];
  return <div>Total: {a?.total} ({a?.cnt} orders)</div>;
}
```

> **Roadmap:** у v1.1 з'явиться вбудований `aggregations: { total: 'sum' }` у `register()`, який поверне агрегати в тому самому `PageResponse`.
