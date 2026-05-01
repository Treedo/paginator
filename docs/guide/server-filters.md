# Фільтри

Деревоподібний AST `FilterNode` → параметризовані SQL.

## Приклад

```ts
{
  op: 'and',
  nodes: [
    { col: 'status',  op: 'in',      value: ['paid', 'shipped'] },
    { col: 'total',   op: 'between', value: [100, 5000] },
    {
      op: 'or',
      nodes: [
        { col: 'client', op: 'ilike', value: 'acme%' },
        { col: 'client', op: 'ilike', value: 'globex%' },
      ],
    },
  ],
}
```

Компілюється у:

```sql
(status IN ($1, $2))
AND (total BETWEEN $3 AND $4)
AND (client ILIKE $5 OR client ILIKE $6)
```

## Підтримувані оператори

| Оператор | Тип значення | SQL |
|---|---|---|
| `eq` / `neq` | scalar | `=` / `<>` |
| `gt` / `gte` / `lt` / `lte` | scalar | `>` / `>=` / `<` / `<=` |
| `in` / `nin` | array | `IN (...)` / `NOT IN (...)` |
| `between` | `[min, max]` | `BETWEEN ... AND ...` |
| `isnull` / `notnull` | — | `IS NULL` / `IS NOT NULL` |
| `like` / `ilike` | string | case-(in)sensitive |
| `starts` / `ends` / `contains` | string | `LIKE 'x%'` / `'%x'` / `'%x%'` |

## Безпека

Тільки колонки з `filterable: true` у `register()` приймаються. Все інше — `ValidationError` від `assertFilterAllowed`.
