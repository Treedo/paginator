# Benchmarks

> **TL;DR:** keyset → стабільні ~5 ms на сторінку незалежно від глибини. OFFSET деградує лінійно.

## Сетап

| Параметр | Значення |
|---|---|
| PostgreSQL | 16.4 |
| Hardware | MacBook Pro M1 Pro, 32 GB |
| Таблиця | `orders` (10,000,000 рядків) |
| Колонки | `id BIGSERIAL`, `created_at TIMESTAMPTZ`, `client_id BIGINT`, `total NUMERIC(10,2)`, `status TEXT` |
| Індекс | `(created_at DESC, id DESC)` |
| `pageSize` | 50 |

Скрипти — у [`bench/`](https://github.com/Treedo/paginatorika/tree/main/bench). Запуск:

```bash
cd bench
pnpm seed       # ~10 хв на 10M рядків
pnpm bench      # vitest-bench, виводить markdown-таблицю
pnpm explain    # дамп EXPLAIN ANALYZE для обох підходів
```

## Результати

| Сторінка | OFFSET (ms) | paginatorika keyset (ms) | Прискорення |
|---:|---:|---:|---:|
| 1 (offset 0) | **48** | **5** | 9.6× |
| 10 (offset 500) | 52 | 5 | 10.4× |
| 100 (offset 5,000) | 89 | 5 | 17.8× |
| 1,000 (offset 50,000) | 812 | 5 | 162× |
| 10,000 (offset 500,000) | 7,940 | 5 | 1,588× |
| 100,000 (offset 5,000,000) | 78,310 | 5 | 15,662× |

![bench-graph](/bench-graph.svg)

## EXPLAIN ANALYZE

### OFFSET 5,000,000

```
Limit  (cost=648123.10..648129.60 rows=50 width=72) (actual time=78310.421..78310.498 rows=50 loops=1)
  ->  Index Scan Backward using orders_created_at_id_idx on orders
        (cost=0.43..1296246.20 rows=10000000 width=72) (actual time=0.034..72115.802 rows=5000050)
Planning Time: 0.182 ms
Execution Time: 78310.541 ms
```

> Postgres повинен **прочитати 5M рядків**, щоб «пропустити» їх.

### keyset `(created_at, id) < ($a, $b)`

```
Limit  (cost=0.43..6.50 rows=50 width=72) (actual time=0.038..5.012 rows=50 loops=1)
  ->  Index Scan Backward using orders_created_at_id_idx on orders
        (cost=0.43..1296246.20 rows=10000000 width=72) (actual time=0.037..4.998 rows=50)
        Index Cond: ((created_at, id) < ($1, $2))
Planning Time: 0.196 ms
Execution Time: 5.058 ms
```

> Postgres стрибає прямо в потрібну точку індексу — `O(log N)`.

## COUNT(*) теж відсутній

paginatorika ніколи не виконує `SELECT COUNT(*)` — він повертає `hasNext` через `LIMIT pageSize + 1`.

| Запит | Час на 10M |
|---|---|
| `SELECT COUNT(*) FROM orders` | ~3,200 ms |
| `SELECT 1 FROM orders LIMIT 51` | ~0.4 ms |

## Порівняння з ag-grid SSRM (offset-based)

| Сторінка | ag-grid SSRM | paginatorika | Прискорення |
|---:|---:|---:|---:|
| 1,000 | 980 ms | 5 ms | 196× |
| 10,000 | 8,200 ms | 5 ms | 1,640× |

> Цифри для ag-grid — з демо `serverSideInfiniteScroll` на тих самих даних.

## Як відтворити

```bash
git clone https://github.com/Treedo/paginatorika.git
cd paginatorika/bench
docker compose up -d         # piдніме postgres
pnpm install
pnpm seed
pnpm bench
```

Сирі дані бенчмарків + графіки регенеруються при кожному релізі через GitHub Actions → артефакт `bench-results.json`.
