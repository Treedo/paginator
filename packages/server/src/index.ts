/**
 * @paginatorika/server
 *
 * SQL engine, keyset-пагінація, live-канал, HTTP/SSE адаптери.
 */

export const VERSION = '0.0.0';

// Головний клас
export { Paginatorika } from './paginatorika.js';

// Registry
export { QueryRegistry, RegistryError } from './registry.js';

// Engine (для просунутого використання та тестів)
export { buildPageSql, executePage } from './engine.js';

// SQL builder primitives
export { compile, join, raw, sql, RawSql, SqlFragment } from './sql.js';
export type { CompiledSql, SqlValue } from './sql.js';

// Compilers
export { compileFilter } from './filter-compiler.js';
export { compileSearch } from './search-compiler.js';
export type { SearchCompilerOptions } from './search-compiler.js';

// Keyset
export {
  buildKeysetPredicate,
  buildOrderBy,
  resolveSortKey,
} from './keyset.js';
export type { ResolvedSortKey } from './keyset.js';

// Identifier validation
export {
  assertColumnExpr,
  assertQid,
  assertSimpleName,
  assertSqlType,
  IdentifierError,
  quoteIdent,
} from './identifier.js';

// Live
export { LiveChannel } from './live/channel.js';
export type { LiveChannelOptions } from './live/channel.js';
export { buildTriggerPlan } from './live/triggers.js';
export type { BuildTriggersOptions, TriggerPlan } from './live/triggers.js';

// Advisor
export { explainWithHypopg, recommendIndexes } from './advisor/index-advisor.js';
export type { IndexRecommendation } from './advisor/index-advisor.js';

// Drivers
export { createPostgresExecutor } from './drivers/postgres.js';
export type { PostgresExecutorOptions, PostgresSqlLike } from './drivers/postgres.js';

// Types
export type {
  ColumnDef,
  ColumnSqlType,
  CursorPayload,
  FilterNode,
  LiveListener,
  PageContext,
  PageRequest,
  PageResponse,
  PaginatorikaConfig,
  PtkLogger,
  RegisterOptions,
  RegisteredQuery,
  Row,
  Scalar,
  SearchSpec,
  SortSpec,
  SqlExecOptions,
  SqlExecutor,
  Stability,
} from './types.js';

