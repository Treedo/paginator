# Реєстрація запитів

```ts
ptk.register({
  id: 'orders.full',                    // qid — стабільний, у lower-snake/dot
  sql: `SELECT o.*, c.name AS client
        FROM orders o JOIN clients c ON c.id = o.client_id`,
  primaryKey: ['o.id'],                 // ОБОВ'ЯЗКОВО для keyset стабільності
  columns: {
    id:      { expr: 'o.id',         type: 'bigint',      sortable: true },
    created: { expr: 'o.created_at', type: 'timestamptz', sortable: true, filterable: true },
    client:  { expr: 'c.name',       type: 'text',        searchable: true, filterable: true },
  },
  liveSources: ['orders', 'clients'],   // які таблиці слухати
  stability: 'keyset',                  // 'keyset' | 'snapshot' | 'versioned'
});
```

## Поля

### `id` (string, required)

Стабільний qid. Має проходити `assertQid` (`a-zA-Z0-9._-`).

### `sql` (string, required)

Сирий SELECT-запит. Загорнеться у `WITH base AS (<SQL>) SELECT ... FROM base WHERE ...`. Не закінчуй `;`.

### `primaryKey` (string[], required)

Колонки PK для tie-breaker keyset. Зазвичай `['<table>.id']`.

### `columns` (Record<string, ColumnSpec>, required)

Whitelist колонок. Тільки оголошені тут — можна фільтрувати/сортувати/шукати/повертати клієнту.

```ts
type ColumnSpec = {
  expr: string;                          // SQL вираз (не сирий identifier — пройде через assertColumnExpr)
  type: 'bigint' | 'int' | 'numeric' | 'text' | 'timestamp' | 'timestamptz' | 'date' | 'bool' | 'uuid' | 'json';
  sortable?: boolean;                    // default false
  filterable?: boolean;                  // default false
  searchable?: boolean;                  // default false (для пошукового compiler'а)
  nullable?: boolean;                    // default true
};
```

### `liveSources` (string[], опціонально)

Імена реальних таблиць, по яких генеруються тригери `pg_notify('ptk:<qid>', ...)`.

### `stability` ('keyset' | 'snapshot' | 'versioned')

Default: `keyset`. Інші режими — для важких звітів.
