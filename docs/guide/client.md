# PaginatorikaClient

Vanilla TypeScript-клас, який працює без React.

```ts
import { PaginatorikaClient } from '@paginatorika/client';

const client = new PaginatorikaClient({
  endpoint: '/api/ptk',
  qid: 'orders.full',
  pageSize: 50,
  cacheSize: 20,                          // LRU розмір (сторінок)
  fetch: window.fetch.bind(window),       // або кастомний fetch
});

client.on('change', (state) => render(state));
client.on('invalidate', (event) => /* … */);
client.on('error', (err) => console.error(err));

await client.fetchPage('first');
client.setFilters({ col: 'status', op: 'eq', value: 'paid' });
client.setSort([{ col: 'created_at', dir: 'desc' }]);
client.setSearch({ q: 'acme', mode: 'trgm' });

await client.fetchPage('next');
client.subscribeLive();                   // SSE з auto-reconnect
```

## URL state

```ts
const url = client.encodeUrlState();      // ?ptk=eyJxaWQi...
client.applyUrlState(window.location.search);
```

## AbortController

`fetchPage` повертає Promise, який можна скасувати:

```ts
const ctrl = new AbortController();
client.fetchPage('next', { signal: ctrl.signal });
ctrl.abort();
```

## Events

| Подія | Payload |
|---|---|
| `change` | `ClientState` |
| `invalidate` | `{ pk, op }` |
| `shape-stale` | — |
| `error` | `Error` |
| `connected` / `disconnected` | — |
