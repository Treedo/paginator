# Paginatorika + Fastify + React

Цей приклад демонструє використання `paginatorika` з Fastify на бекенді та React на фронтенді (аналогічно до Express-приклад).

## Структура
- `server/` — Fastify API для Paginatorika (`http://localhost:3002`).
- `client/` — Vite + React клієнт з `<DataGrid />` (`http://localhost:5174`).

## Запуск

Той самий клієнт, що й у [express-react](../express-react), але сервер на Fastify через офіційний плагін `fastifyPlugin`.

```bash
docker compose up -d
pnpm install
pnpm db:seed
pnpm dev
```

- Сервер: http://localhost:3002
- Клієнт: http://localhost:5174

## Чому Fastify

- Швидший за Express (~2× у бенчмарках на JSON-роутах).
- Native async/await + типізація схем.
- Першокласний SSE через `fastify-sse-v2` (paginatorika адаптер вже використовує його).
