# Безпека

paginatorika розроблена з принципом **secure-by-default**.

## HMAC курсорів

Кожен курсор підписаний `HMAC-SHA256(secret, payload)`. Підробити неможливо.

```ts
new Paginatorika({ secret: process.env.PTK_SECRET! }); // ≥ 32 байти
```

При несправжньому підписі — `400 Bad Request` + `cursorInvalidated: true`.

## Whitelist колонок

Жодна колонка, не оголошена в `register({ columns })`, не може потрапити в SQL — ні через filter, ні через sort, ні через search, ні через `columns: [...]` у запиті. Усі шляхи проходять `assertColumnExists`.

## Параметризований SQL

Усі значення йдуть через `$1, $2, ...` Kysely-параметри. Zero string concatenation.

```ts
// ✗ так не вийде в принципі — такого API немає
ptk.query(`SELECT * FROM orders WHERE id = ${userInput}`);

// ✓ так працює
ptk.fetchPage({ qid: 'orders.full', filters: { col: 'id', op: 'eq', value: userInput } });
```

## Statement timeout

Кожен запит виконується з `SET LOCAL statement_timeout = ?`:

```ts
new Paginatorika({ statementTimeoutMs: 5_000 });
```

Перевищення → `57014` Postgres error → `504 Gateway Timeout`.

## pageSize cap

```ts
new Paginatorika({ defaultPageSize: 50, maxPageSize: 500 });
```

Запит з `pageSize > maxPageSize` → `400`. Можна переоприділити per-qid.

## RLS-сумісність

paginatorika ні в чому не змагається з Row-Level Security. Передай контекст ролі:

```ts
expressAdapter(ptk, {
  prepareSession: async (sql, req) => {
    await sql`SET LOCAL ROLE ${sql(req.user.dbRole)}`;
    await sql`SET LOCAL paginatorika.user_id = ${req.user.id}`;
  },
});
```

Усі policies працюють як завжди — paginatorika тільки додає `WHERE (keyset)`.

## Аудит

```bash
pnpm audit            # перевірка залежностей
```

Усі CI-pipeline'и проганяють `pnpm audit` на кожен PR.

## Звіт про вразливість

security@paginatorika.dev — ми відповідаємо протягом 48 годин.
