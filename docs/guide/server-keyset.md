# Keyset-пагінація

paginatorika **не використовує `OFFSET`**. Кожна сторінка обчислюється через `WHERE (sort_cols, pk) > (anchor_sort, anchor_pk)`.

## Шаблон згенерованого SQL

```sql
WITH base AS (
  SELECT * FROM (<USER_SQL>) u
)
SELECT *
FROM base
WHERE
  -- фільтри
  ($1::text IS NULL OR client = $1)
  AND
  -- keyset
  (created_at, id) < ($2, $3)
ORDER BY created_at DESC, id DESC
LIMIT $4 + 1;            -- +1 щоб знати, чи є наступна сторінка
```

## Multi-column sort + NULLS

`ORDER BY a DESC NULLS LAST, b ASC, id ASC` компілюється у:

```sql
WHERE (a, b, id) < ($a, $b, $id)
   OR (a IS NULL AND ($b, $id) > ($b_anchor, $id_anchor))
```

Compiler автоматично генерує всі 8 варіантів (`asc/desc × nulls first/last × з/без NULL у anchor`).

## Backward pagination (prev)

1. Інвертувати кожен `dir` у `SortSpec`.
2. Інвертувати keyset-оператор.
3. Виконати запит.
4. `result.reverse()` перед поверненням клієнту.

## Чому не OFFSET

| Сторінка | OFFSET 1M рядків | keyset |
|---|---|---|
| 1 | ~50 ms | ~5 ms |
| 1000 | ~800 ms | ~5 ms |
| 10000 | ~8 с | ~5 ms |

Деталі — [Benchmarks](/benchmarks).
