# @paginatorika/react

React-хуки поверх `@paginatorika/client`.

## Встановлення

```bash
pnpm add @paginatorika/react @paginatorika/client @paginatorika/core
# опціонально для віртуалізації:
pnpm add @tanstack/react-virtual
```

## API

- `<PaginatorikaProvider endpoint="/api/ptk" headers={...}>` — корневий
  провайдер (endpoint, auth headers, fetch/EventSource фабрики, дефолти).
- `usePaginatorika({ qid, columns, ... })` — headless-хук:
  - `rows`, `isLoading`, `isFetchingNext`, `hasNext`, `hasPrev`, `error`,
  - `setFilters`, `setSort`, `setSearch`, `setColumns`, `setPageSize`,
  - `refetch`, `fetchNext`, `fetchPrev`,
  - `liveBanner: { count, reveal, dismiss }`,
  - `client` — низькорівневий `PaginatorikaClient`.
- `useGridVirtualizer({ count, parentRef, estimateSize })` — обгортка над
  `@tanstack/react-virtual` (опціональна peer-залежність).
- `useClientState(client)` — `useSyncExternalStore`-підписка на стан
  клієнта (для просунутих сценаріїв).

## Приклад

```tsx
import { PaginatorikaProvider, usePaginatorika } from '@paginatorika/react';

function Orders() {
  const { rows, isLoading, hasNext, fetchNext, setSort, liveBanner } =
    usePaginatorika({
      qid: 'orders',
      columns: ['id', 'total', 'created_at'],
      live: true,
    });

  if (isLoading) return <p>Завантаження...</p>;
  return (
    <>
      {liveBanner.count > 0 ? (
        <button onClick={liveBanner.reveal}>↑ {liveBanner.count} нових</button>
      ) : null}
      <ul>
        {rows.map((r) => (
          <li key={String(r.id)}>{String(r.total)}</li>
        ))}
      </ul>
      <button disabled={!hasNext} onClick={fetchNext}>Далі →</button>
    </>
  );
}

export default function App() {
  return (
    <PaginatorikaProvider endpoint="/api/ptk">
      <Orders />
    </PaginatorikaProvider>
  );
}
```

