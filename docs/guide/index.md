# Що таке paginatorika

`paginatorika` — це TypeScript-монорепо, яке перетворює довільний PostgreSQL запит на готову, живу, віртуалізовану таблицю.

## Чому існує

Класичний підхід `LIMIT/OFFSET` ламається на сторінці №1000. `COUNT(*)` зупиняє світ. Ручне написання keyset-пагінації для кожного запиту — гра з вогнем (NULLS, multi-column sort, інверсія для prev). Live-оновлення таблиці — окремий проєкт. UI — ще один.

`paginatorika` все це пакує:

| Шар | Що дає |
|---|---|
| `@paginatorika/core` | Протокол, типи, cursor codec (HMAC), shape hash |
| `@paginatorika/server` | SQL engine (Kysely), keyset, фільтри, пошук, live |
| `@paginatorika/client` | LRU-кеш, SSE, AbortController, URL state |
| `@paginatorika/react` | `usePaginatorika()` hook, virtualizer, provider |
| `@paginatorika/ui` | `<DataGrid />` — повна таблиця |

## Філософія

> Один SQL. Один реєстраційний об'єкт. Один компонент. Решту робить paginatorika.

Готовий зануритися? → [Швидкий старт](./getting-started)
