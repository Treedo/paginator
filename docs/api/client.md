# `@paginatorika/client`

## `PaginatorikaClient`

```ts
new PaginatorikaClient({
  endpoint: string;
  qid: string;
  pageSize?: number;
  cacheSize?: number;          // LRU
  fetch?: typeof fetch;        // кастомний (з auth)
  reconnect?: { initialDelayMs?: number; maxDelayMs?: number };
});

client.fetchPage(direction: 'first' | 'next' | 'prev' | 'reload', opts?: { signal?: AbortSignal }): Promise<PageResponse>;
client.setFilters(node: FilterNode | null): void;
client.setSort(spec: SortSpec[]): void;
client.setSearch(spec: SearchSpec | null): void;
client.setColumns(cols: string[]): void;
client.subscribeLive(): () => void;
client.encodeUrlState(): string;
client.applyUrlState(qs: string): void;
client.on(event, handler): () => void;
client.dispose(): void;
```

## Events

| Подія | Payload |
|---|---|
| `change` | `ClientState` |
| `invalidate` | `LiveEvent` |
| `shape-stale` | — |
| `error` | `Error` |
| `connected` / `disconnected` | — |
