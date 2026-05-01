# Paginatorika + Hono on Edge + React

Цей приклад демонструє використання `paginatorika` на Cloudflare Workers через Hono + Neon serverless driver.

## Структура
- `src/` — Worker код на базі Hono.
- `client/` — Vite + React клієнт (`http://localhost:5175`).

## Запуск (локально, через wrangler)

```bash
# 1. Налаштувати .dev.vars
cp .dev.vars.example .dev.vars
# відредагувати DATABASE_URL (Neon connection string) + PTK_SECRET

# 2. Розгорнути схему в Neon
psql $NEON_URL -f initdb/01-schema.sql
psql $NEON_URL -f initdb/02-seed.sql      # ~10k тестових orders

# 3. Запустити worker локально
pnpm install
pnpm dev          # wrangler dev → http://localhost:8787

# 4. Запустити React-клієнт
pnpm --filter ./client dev   # http://localhost:5175
```

## Деплой

```bash
pnpm deploy:worker        # wrangler deploy
pnpm --filter ./client build && wrangler pages deploy ./client/dist
```

## Caveats edge

- **Live**: `LISTEN/NOTIFY` недоступний на Workers — використовуємо `live: { mode: 'polling', intervalMs: 5_000 }`.
- **CPU limit**: Free tier — 50 ms на запит. Тримай SQL легким; для важких — Paid plan (50 ms wall = 30 ms CPU).
- **Connection pooling**: Neon pooler (PgBouncer) — обов'язково, інакше будеш робити TCP-handshake на кожен запит.
