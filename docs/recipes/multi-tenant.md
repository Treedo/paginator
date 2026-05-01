# Multi-tenant

## Підхід 1 — фільтр у SQL

```ts
ptk.register({
  id: 'orders.tenant',
  sql: `
    SELECT o.*, c.name AS client
    FROM orders o
    JOIN clients c ON c.id = o.client_id
    WHERE o.tenant_id = current_setting('paginatorika.tenant_id')::bigint
  `,
  primaryKey: ['o.id'],
  columns: { /* ... */ },
});
```

```ts
expressAdapter(ptk, {
  prepareSession: async (sql, req) => {
    await sql`SELECT set_config('paginatorika.tenant_id', ${String(req.tenantId)}, true)`;
  },
});
```

## Підхід 2 — schema-per-tenant

```ts
expressAdapter(ptk, {
  prepareSession: async (sql, req) => {
    await sql`SET LOCAL search_path TO ${sql(`tenant_${req.tenantId}`)}, public`;
  },
});
```

## Підхід 3 — db-per-tenant

Створюй окремий `Paginatorika` per tenant + map qid → instance. Менше шарінгу, більше ізоляції.
