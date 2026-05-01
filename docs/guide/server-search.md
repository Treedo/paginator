# Пошук

## Три режими

| Режим | Розширення | Швидкість | Якість |
|---|---|---|---|
| `ilike` | — | швидко (на коротких рядках) | exact substring |
| `trgm` | `pg_trgm` | швидко з GIN-індексом | fuzzy / typo-tolerant |
| `fts` | вбудоване | дуже швидко з `tsvector` | morphological |

## Auto-detection

При `new Paginatorika({ sql })` сервер запитує:

```sql
SELECT extname FROM pg_extension WHERE extname IN ('pg_trgm');
```

Якщо `pg_trgm` відсутнє — у dev-mode друкується warning. У prod-mode `SearchSpec.mode = 'trgm'` упаде з `RegistryError`.

## Приклад

```ts
{ q: 'acme', mode: 'trgm', in: ['client', 'status'] }
```

Компілюється у:

```sql
(client %% $1) OR (status %% $1)
```

## Рекомендовані індекси

Index Advisor надрукує:

```sql
-- для trgm
CREATE INDEX CONCURRENTLY orders_client_trgm ON clients USING GIN (name gin_trgm_ops);

-- для fts
CREATE INDEX CONCURRENTLY orders_fts ON orders USING GIN (to_tsvector('simple', client));
```
