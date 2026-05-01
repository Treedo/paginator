# Концепти

## qid

**`qid`** — стабільний ідентифікатор зареєстрованого SQL-запиту. Клієнт ніколи не передає сирий SQL, тільки `qid` + параметри стану.

```ts
ptk.register({ id: 'orders.full', /* ... */ });
// клієнт:
<DataGrid qid="orders.full" />
```

## shape

**`shape`** — детермінований hash стану списку: `(columns + filters + sort + search)`. Будь-яка зміна UI → новий shape → попередні курсори інвалідуються (`cursorInvalidated: true`).

## cursor

**`cursor`** — підписаний (HMAC) keyset-anchor поточної позиції. Містить:
- shape (для перевірки),
- значення sort-колонок останнього видимого рядка,
- значення primary key,
- напрямок (`next` / `prev`).

Курсор **не містить** id юзера та чутливих даних — тільки достатньо для `WHERE (sort, pk) > (anchor)`.

## anchor

**`anchor`** — кортеж значень `(sort_cols..., pk)` останнього видимого рядка, який використовується в `WHERE`-клаузі keyset-пагінації.

## Live event

Подія від PostgreSQL `LISTEN/NOTIFY`, яку сервер транслює клієнту через SSE:

```ts
{ type: 'invalidate', qid: 'orders.full', pk: '42', op: 'UPDATE' }
{ type: 'shape-stale', qid: 'orders.full' }
```

Клієнт сам вирішує — точково оновити рядок чи показати banner «↑ N нових записів».
