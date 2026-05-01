# Paginatorika + Express + React

Цей приклад демонструє використання `paginatorika` з Express на бекенді та React на фронтенді. Класичний приклад.

## Структура
- `server/` — Express API для Paginatorika (`http://localhost:3001`).
- `client/` — Vite + React клієнт з `<DataGrid />` (`http://localhost:5173`).

## Запуск

```bash
# 1. Підняти Postgres
docker compose up -d

# 2. Встановити залежності та засіяти БД
pnpm install
pnpm db:seed

# 3. Запустити сервер + клієнт паралельно
pnpm dev
```

- Сервер: http://localhost:3001
- Клієнт: http://localhost:5173

## Структура

```
examples/express-react/
├── docker-compose.yml      # postgres:16 + ініт-скрипт
├── server/                 # Express + Paginatorika
│   ├── src/
│   │   ├── index.ts
│   │   ├── ptk.ts          # реєстрація qid 'orders.full'
│   │   └── seed.ts         # 100к фейкових замовлень
│   └── package.json
└── client/                 # Vite + React + DataGrid
    ├── src/
    │   ├── main.tsx
    │   └── App.tsx
    └── package.json
```
