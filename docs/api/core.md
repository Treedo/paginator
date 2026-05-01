# `@paginatorika/core`

Чистий TypeScript-пакет без runtime-залежностей. Усе, що ділять сервер і клієнт.

## Типи протоколу

```ts
type PageRequest = {
  qid: string;
  cursor?: string;
  pageSize: number;
  filters?: FilterNode;
  sort?: SortSpec[];
  search?: SearchSpec;
  columns: string[];
};

type PageResponse<R = Row> = {
  rows: R[];
  cursors: { next?: string; prev?: string };
  hasNext: boolean;
  hasPrev: boolean;
  shape: string;
  estimatedTotal?: number;
  serverTime: string;
  cursorInvalidated?: boolean;
};

type FilterNode =
  | { op: 'and' | 'or'; nodes: FilterNode[] }
  | { col: string; op: FilterLeafOp; value?: unknown };

type SortSpec = {
  col: string;
  dir: 'asc' | 'desc';
  nulls?: 'first' | 'last';
};

type SearchSpec = {
  q: string;
  mode: 'ilike' | 'trgm' | 'fts';
  in?: string[];
};

type LiveEvent =
  | { type: 'invalidate'; qid: string; pk: unknown; op: 'INSERT' | 'UPDATE' | 'DELETE' }
  | { type: 'shape-stale'; qid: string };
```

## Експорти

```ts
import {
  // codec
  encodeCursor, decodeCursor, signCursor, verifyCursor,
  // shape
  computeShapeHash,
  // validators
  validateFilterNode, validateSortSpec, validateSearchSpec,
  // crypto
  hmacSha256,
  // утиліти типів
  isFilterLeaf, isFilterGroup,
} from '@paginatorika/core';
```
