# `@paginatorika/react`

## Компоненти

### `<PaginatorikaProvider>`

```tsx
<PaginatorikaProvider
  endpoint="/api/ptk"
  fetch?={authedFetch}
  defaultPageSize?={50}
  reconnect?={{ initialDelayMs: 500, maxDelayMs: 30_000 }}
>
  {children}
</PaginatorikaProvider>
```

## Hooks

### `usePaginatorika(options)`

```ts
function usePaginatorika<R extends Row>(options: {
  qid: string;
  columns: string[];
  defaultSort?: SortSpec[];
  defaultFilters?: FilterNode;
  defaultSearch?: SearchSpec;
  pageSize?: number;
  live?: boolean;
}): {
  rows: R[];
  isLoading: boolean;
  isFetchingNext: boolean;
  hasNext: boolean;
  hasPrev: boolean;
  newRowsCount: number;
  error: Error | null;
  setFilter(node: FilterNode | null): void;
  setSort(sort: SortSpec[]): void;
  setSearch(search: SearchSpec | null): void;
  fetchNext(): Promise<void>;
  fetchPrev(): Promise<void>;
  reset(): void;
};
```

### `useGridVirtualizer(options)`

```ts
function useGridVirtualizer(options: {
  scrollRef: RefObject<HTMLElement>;
  count: number;
  rowHeight?: number;
  overscan?: number;
  onEndReached?: () => void;
});
```

### `useClientState()`

Доступ до сирого `ClientState` (для devtools).
