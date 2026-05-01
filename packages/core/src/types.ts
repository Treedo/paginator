/**
 * Протокол paginatorika — типи, що ходять між клієнтом і сервером.
 *
 * Усі поля JSON-серіалізовані. Будь-яка зміна форми → bump major.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Filters
// ─────────────────────────────────────────────────────────────────────────────

/** Атомарні оператори фільтрації. */
export type FilterOp =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'in'
  | 'nin'
  | 'between'
  | 'isnull'
  | 'notnull'
  | 'like'
  | 'ilike'
  | 'starts'
  | 'ends'
  | 'contains';

/** Логічні комбінатори. */
export type FilterLogicalOp = 'and' | 'or' | 'not';

/** JSON-сумісний скалярний тип. */
export type Scalar = string | number | boolean | null;

/** Лист дерева фільтрів (predicate проти конкретної колонки). */
export interface FilterLeaf {
  col: string;
  op: FilterOp;
  /**
   * Значення для оператора. Семантика залежить від `op`:
   * - `eq | neq | gt | gte | lt | lte | like | ilike | starts | ends | contains`: Scalar
   * - `in | nin`: Scalar[]
   * - `between`: [Scalar, Scalar]
   * - `isnull | notnull`: undefined
   */
  value?: Scalar | Scalar[] | readonly [Scalar, Scalar];
}

/** Група логічно об'єднаних вузлів. */
export interface FilterGroup {
  op: FilterLogicalOp;
  nodes: FilterNode[];
}

/** Дерево фільтрів — лист або група. */
export type FilterNode = FilterLeaf | FilterGroup;

// ─────────────────────────────────────────────────────────────────────────────
// Sort
// ─────────────────────────────────────────────────────────────────────────────

export type SortDir = 'asc' | 'desc';
export type NullsPosition = 'first' | 'last';

export interface SortSpec {
  col: string;
  dir: SortDir;
  nulls?: NullsPosition;
}

// ─────────────────────────────────────────────────────────────────────────────
// Search
// ─────────────────────────────────────────────────────────────────────────────

export type SearchMode = 'ilike' | 'trgm' | 'fts';

export interface SearchSpec {
  q: string;
  mode: SearchMode;
  /** Колонки, по яких шукати. Якщо не задано — всі `searchable`. */
  in?: string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Cursor
// ─────────────────────────────────────────────────────────────────────────────

/** Напрямок keyset-пагінації. */
export type CursorDirection = 'next' | 'prev';

/**
 * Корисне навантаження курсора (до серіалізації + підпису).
 * Сервер кодує/декодує через `encodeCursor` / `decodeCursor`.
 */
export interface CursorPayload {
  /** id зареєстрованого SQL-запиту */
  qid: string;
  /** хеш shape, при якому курсор був виданий */
  shape: string;
  /** anchor: значення (sort_cols..., pk...) останнього рядка */
  anchor: Scalar[];
  /** напрямок наступного запиту */
  dir: CursorDirection;
  /** issued-at, unix seconds */
  iat: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Page request / response
// ─────────────────────────────────────────────────────────────────────────────

export interface PageRequest {
  qid: string;
  /** Опціонально. Якщо немає — повертається перша сторінка. */
  cursor?: string;
  pageSize: number;
  filters?: FilterNode;
  sort?: SortSpec[];
  search?: SearchSpec;
  /** Колонки, які клієнт хоче бачити (whitelist для проєкції). */
  columns: string[];
}

export type Row = Record<string, unknown>;

export interface PageCursors {
  next?: string;
  prev?: string;
}

export interface PageResponse<R extends Row = Row> {
  rows: R[];
  cursors: PageCursors;
  hasNext: boolean;
  hasPrev: boolean;
  /** Поточний shape — щоб клієнт міг детектити рассинхрон. */
  shape: string;
  /** Опціонально — наближена кількість рядків (без `COUNT(*)`). */
  estimatedTotal?: number;
  /** ISO-8601 час сервера на момент відповіді. */
  serverTime: string;
  /** Якщо shape, з яким прийшов курсор, не співпадає — true. */
  cursorInvalidated?: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Live events
// ─────────────────────────────────────────────────────────────────────────────

export type LiveOp = 'INSERT' | 'UPDATE' | 'DELETE';

export interface LiveInvalidateEvent {
  type: 'invalidate';
  qid: string;
  /** Primary key зміненого рядка. */
  pk: Scalar | Scalar[];
  op: LiveOp;
}

export interface LiveShapeStaleEvent {
  type: 'shape-stale';
  qid: string;
}

export type LiveEvent = LiveInvalidateEvent | LiveShapeStaleEvent;
