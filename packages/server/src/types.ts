/**
 * Server-specific types: реєстрація запитів, контекст, executor-абстракція.
 */

import type {
  CursorPayload,
  FilterNode,
  PageRequest,
  PageResponse,
  Row,
  Scalar,
  SearchSpec,
  SortSpec,
} from '@paginatorika/core';

/** Підтримувані PG-типи для оголошення колонок (для приведення `$N::type` у keyset/filter). */
export type ColumnSqlType =
  | 'text'
  | 'varchar'
  | 'uuid'
  | 'int'
  | 'int2'
  | 'int4'
  | 'int8'
  | 'bigint'
  | 'smallint'
  | 'numeric'
  | 'decimal'
  | 'float4'
  | 'float8'
  | 'real'
  | 'double precision'
  | 'boolean'
  | 'bool'
  | 'date'
  | 'time'
  | 'timestamp'
  | 'timestamptz'
  | 'timestamp with time zone'
  | 'jsonb'
  | 'json'
  | (string & {});

/** Опис однієї колонки запиту (whitelist для всього UI). */
export interface ColumnDef {
  /** SQL-вираз колонки в `base` CTE (наприклад `o.created_at` або `coalesce(...)`). */
  expr: string;
  /** PG-тип значення (для cast у keyset/filter). */
  type: ColumnSqlType;
  /** Чи можна сортувати по цій колонці. */
  sortable?: boolean;
  /** Чи можна фільтрувати. */
  filterable?: boolean;
  /** Чи бере участь у пошуку. */
  searchable?: boolean;
}

export type Stability = 'keyset' | 'snapshot' | 'versioned';

/** Опції реєстрації одного `qid`-у. */
export interface RegisterOptions {
  id: string;
  /** SQL запиту користувача (буде обгорнутий у `WITH base AS (...)`). */
  sql: string;
  /** Колонки, що складають первинний ключ для keyset (1+). */
  primaryKey: readonly string[];
  /** Whitelist колонок. */
  columns: Record<string, ColumnDef>;
  /** Назви джерельних таблиць для live-каналу (для генерації тригерів). */
  liveSources?: readonly string[];
  /** Стратегія стабільності позиції. Default: 'keyset'. */
  stability?: Stability;
  /** Per-qid override для cap pageSize. */
  maxPageSize?: number;
  /** Per-qid override для statement_timeout (ms). */
  statementTimeoutMs?: number;
}

/** Внутрішній знімок зареєстрованого запиту. */
export interface RegisteredQuery extends RegisterOptions {
  /** Whitelisted колонки у вигляді Set для швидкого lookup. */
  filterableSet: ReadonlySet<string>;
  sortableSet: ReadonlySet<string>;
  searchableSet: ReadonlySet<string>;
  /** Map `pkColumnName -> ColumnDef` (PK мають бути присутні в `columns`). */
  pkDefs: ReadonlyArray<{ name: string; def: ColumnDef }>;
}

// ─── Executor абстракція ────────────────────────────────────────────────────

/** Опції виконання SQL-запиту (per-request). */
export interface SqlExecOptions {
  /** Параметри `$1..$N`. */
  parameters: readonly unknown[];
  /** statement_timeout в мс (per-statement). */
  statementTimeoutMs?: number;
  /** PG-роль для `SET LOCAL ROLE` (RLS). */
  role?: string;
}

/** Підписник live-каналу. */
export interface LiveListener {
  /** Скасувати підписку. */
  unlisten: () => Promise<void>;
}

/**
 * Тонка абстракція над `postgres` (porsager) — щоб пакет не був жорстко
 * прив'язаний до конкретної версії клієнта і легко мокався в тестах.
 */
export interface SqlExecutor {
  /** Виконати параметризований SELECT, повернути масив рядків. */
  query<R extends Row = Row>(sql: string, opts: SqlExecOptions): Promise<R[]>;
  /** Підписатися на канал PG-NOTIFY. Опціонально (потрібно лише для live). */
  listen?(channel: string, onNotify: (payload: string) => void): Promise<LiveListener>;
  /** Виконати DDL/одноразовий запит без параметрів (для триґерів, advisor-у). */
  execute?(sql: string): Promise<void>;
}

// ─── Запит сторінки ─────────────────────────────────────────────────────────

export interface PageContext {
  /** PG-роль для RLS. Якщо задана — `SET LOCAL ROLE`. */
  role?: string;
  /** Override statement_timeout для цього запиту. */
  statementTimeoutMs?: number;
}

export interface PaginatorikaConfig {
  sql: SqlExecutor;
  /** Секрет для HMAC підпису курсорів. */
  secret: string;
  /** Глобальний cap на pageSize. Default: 500. */
  maxPageSize?: number;
  /** Default statement_timeout для всіх запитів (ms). Default: 5000. */
  defaultStatementTimeoutMs?: number;
  /** Максимальна глибина дерева фільтрів. Default: 16. */
  maxFilterDepth?: number;
  /** Максимум елементів у `in/nin`. Default: 1000. */
  maxInValues?: number;
  /** Дебаунс live-подій у мс. Default: 50. */
  liveDebounceMs?: number;
  /** Доступні PG-розширення (auto-detected при `init()`, можна форснути). */
  extensions?: { pg_trgm?: boolean; hypopg?: boolean };
  /** Куди писати warning-и (default: console). */
  logger?: PtkLogger;
}

export interface PtkLogger {
  warn: (msg: string) => void;
  info: (msg: string) => void;
  error: (msg: string) => void;
}

// Re-export з `core` для зручності зовнішніх споживачів.
export type {
  CursorPayload,
  FilterNode,
  PageRequest,
  PageResponse,
  Row,
  Scalar,
  SearchSpec,
  SortSpec,
};
