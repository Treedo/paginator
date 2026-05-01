# Benchmarks: keyset vs offset

Цей пакет вимірює фактичну деградацію `OFFSET` на 10M рядків та порівнює з keyset-стратегією `paginatorika`.

## Передумови

- Docker (для PostgreSQL 16)
- Node.js ≥ 18.18
- ~5 GB вільного місця на диску для тестових даних

## Запуск

```bash
docker compose up -d            # підняти postgres:16
pnpm install
pnpm seed                       # сід 10M рядків (~10 хв на M1)
pnpm bench                      # головний прогон → results.json + results.md
pnpm explain                    # дамп EXPLAIN ANALYZE для обох підходів → explain.md
pnpm graph                      # results.json → results.svg
```

## Що вимірюється

Для сторінок `1, 10, 100, 1_000, 10_000, 100_000` вимірюється середній час 10 прогонів:

1. **Offset**: `SELECT ... ORDER BY created_at DESC, id DESC LIMIT 50 OFFSET ?`
2. **Keyset**: `SELECT ... WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT 51`

Кожен прогон скидає кеш PostgreSQL (`SELECT pg_stat_reset(); DISCARD ALL;`) — щоб порівнювати чесно.

## Артефакти

- `results.json` — сирі дані (мс, std-dev, n).
- `results.md` — markdown-таблиця для `docs/benchmarks.md`.
- `results.svg` — log-scale графік.
- `explain.md` — `EXPLAIN (ANALYZE, BUFFERS)` для останнього прогону кожного типу.

CI публікує артефакти у GitHub Releases на кожен tag.
