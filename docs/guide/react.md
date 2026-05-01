# React хуки

## `<PaginatorikaProvider>`

```tsx
<PaginatorikaProvider
  endpoint="/api/ptk"
  fetch={authedFetch}
  defaultPageSize={50}
>
  <App />
</PaginatorikaProvider>
```

## `usePaginatorika()`

Headless hook. Повертає state + дії — використовуй з власним UI.

```tsx
const {
  rows,
  isLoading,
  isFetchingNext,
  hasNext, hasPrev,
  newRowsCount,           // для banner
  error,
  setFilter,
  setSort,
  setSearch,
  setColumns,
  fetchNext, fetchPrev,
  reset,
} = usePaginatorika({
  qid: 'orders.full',
  columns: ['id', 'created_at', 'client', 'total'],
  defaultSort: [{ col: 'created_at', dir: 'desc' }],
  live: true,
});
```

## `useGridVirtualizer()`

Фабрика TanStack Virtual instance, налаштована під infinite scroll:

```tsx
const ref = useRef<HTMLDivElement>(null);
const virtualizer = useGridVirtualizer({
  scrollRef: ref,
  count: rows.length,
  rowHeight: 36,
  onEndReached: fetchNext,
});
```

## `useClientState()`

Підписка на сирий стан клієнта (для devtools):

```tsx
const state = useClientState();          // { qid, shape, cursors, rows, … }
```
