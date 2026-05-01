/**
 * Канонізація + детермінований hash стану списку.
 *
 * `shape = sha256(canonicalJson({ columns, filters, sort, search }))[:16]`
 *
 * Канонізація:
 *  - ключі об'єктів сортуються лексикографічно;
 *  - масив `columns` сортується (порядок проєкції не впливає на shape);
 *  - порядок у `sort` ЗБЕРІГАЄТЬСЯ (важлива семантика keyset);
 *  - порядок `nodes` у фільтрах ЗБЕРІГАЄТЬСЯ (and/or — комутативні, але
 *    нормалізацією займається `filter.ts`, тут лиш стабільна серіалізація).
 */

import { sha256Hex } from './crypto.js';
import type { FilterNode, SearchSpec, SortSpec } from './types.js';

export interface ShapeInput {
  columns: readonly string[];
  filters?: FilterNode;
  sort?: readonly SortSpec[];
  search?: SearchSpec;
}

/** Стабільна серіалізація з відсортованими ключами. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

function canonicalize(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  const obj = value as Record<string, unknown>;
  const sortedKeys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  const out: Record<string, unknown> = {};
  for (const k of sortedKeys) {
    out[k] = canonicalize(obj[k]);
  }
  return out;
}

/** Обчислити shape (16 hex символів = 64 біти — більш ніж достатньо для UI-кешу). */
export function computeShape(input: ShapeInput): string {
  const normalized = {
    columns: [...input.columns].sort(),
    filters: input.filters,
    sort: input.sort,
    search: input.search,
  };
  return sha256Hex(canonicalJson(normalized)).slice(0, 16);
}
