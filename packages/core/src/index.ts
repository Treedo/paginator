/**
 * @paginatorika/core — публічний API.
 *
 * Чистий TypeScript, нуль runtime-залежностей (тільки `node:crypto`).
 */

export const VERSION = '0.0.0';

// Типи протоколу
export type {
  CursorDirection,
  CursorPayload,
  FilterGroup,
  FilterLeaf,
  FilterLogicalOp,
  FilterNode,
  FilterOp,
  LiveEvent,
  LiveInvalidateEvent,
  LiveOp,
  LiveShapeStaleEvent,
  NullsPosition,
  PageCursors,
  PageRequest,
  PageResponse,
  Row,
  Scalar,
  SearchMode,
  SearchSpec,
  SortDir,
  SortSpec,
} from './types.js';

// Cursor
export { CursorError, decodeCursor, encodeCursor, tryDecodeCursor } from './cursor.js';

// Shape
export { canonicalJson, computeShape } from './shape.js';
export type { ShapeInput } from './shape.js';

// Filter
export {
  collectFilterColumns,
  FilterValidationError,
  validateFilter,
} from './filter.js';
export type { ValidateOptions } from './filter.js';

// Crypto primitives (експортуємо для тестів та для server-пакету)
export { fromBase64Url, hmacSha256, safeEqual, sha256Hex, toBase64Url } from './crypto.js';
