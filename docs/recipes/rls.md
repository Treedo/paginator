# PostgreSQL RLS

paginatorika нічого не змагається з RLS — кожен запит виконується від ролі поточного юзера.

## 1. Налаштування політики

```sql
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY orders_owner ON orders
  FOR SELECT
  USING (owner_id = current_setting('paginatorika.user_id')::bigint);
```

## 2. `prepareSession` в адаптері

```ts
expressAdapter(ptk, {
  prepareSession: async (sql, req) => {
    const user = req.user!;
    await sql`SET LOCAL ROLE ${sql(user.dbRole)}`;
    await sql`SELECT set_config('paginatorika.user_id', ${String(user.id)}, true)`;
  },
});
```

## 3. Перевірка

```ts
// User A бачить тільки свої замовлення
GET /api/ptk/page  → rows: [...тільки owner_id = A]

// Той самий qid у User B
GET /api/ptk/page  → rows: [...тільки owner_id = B]
```

## Caveats

- `SET LOCAL` працює тільки в транзакції. paginatorika автоматично загортає `fetchPage` у `BEGIN ... COMMIT`.
- Із PgBouncer transaction-pool — все працює (ми не виходимо за межі транзакції).
- Із PgBouncer statement-pool — RLS контекст втрачається. Перейди на session-pool або інший pooler.
