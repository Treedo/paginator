/**
 * SQL Engine: збирає фінальний keyset-запит і виконує його.
 *
 * Шаблон:
 *   WITH base AS (<USER_SQL>)
 *   SELECT <projection>
 *   FROM base
 *   WHERE <filters?> AND <search?> AND <keyset?>
 *   ORDER BY <sort..., pk...>
 *   LIMIT $pageSize + 1
 */

import {
  computeShape,
  type CursorPayload,
  encodeCursor,
  type FilterNode,
  type PageRequest,
  type PageResponse,
  type Row,
  type Scalar,
  type SearchSpec,
  type SortSpec,
  tryDecodeCursor,
  validateFilter,
} from '@paginatorika/core';
import { compileFilter } from './filter-compiler.js';
import { quoteIdent } from './identifier.js';
import {
  buildKeysetPredicate,
  buildOrderBy,
  resolveSortKey,
  type ResolvedSortKey,
} from './keyset.js';
import { compileSearch } from './search-compiler.js';
import { compile, join, raw, sql, type CompiledSql } from './sql.js';
import type { PageContext, PaginatorikaConfig, RegisteredQuery } from './types.js';

export interface BuildPageOptions {
  query: RegisteredQuery;
  request: PageRequest;
  shape: string;
  /** anchor + dir з cursor; undefined → перша сторінка з `dir='next'`. */
  cursor: CursorPayload | undefined;
  pageSize: number;
  hasTrgm: boolean;
}

export interface BuiltPage {
  compiled: CompiledSql;
  /** Чи інвертовано порядок (для backward — треба `result.reverse()`). */
  reversed: boolean;
  /** Фінальний sort key з урахуванням invert. */
  keys: ResolvedSortKey[];
}

/** Зібрати SQL для запиту сторінки (без виконання). */
export function buildPageSql(opts: BuildPageOptions): BuiltPage {
  const { query, request, cursor, pageSize, hasTrgm } = opts;
  const dir = cursor?.dir ?? 'next';
  const reversed = dir === 'prev';

  const keys = resolveSortKey(query, request.sort, reversed);

  // Проєкція: тільки whitelisted колонки, які запитав клієнт.
  const projection = buildProjection(query, request.columns);

  // Filter
  const filterFrag = request.filters
    ? compileFilter(query, normalizeFilter(query, request.filters))
    : undefined;

  // Search
  const searchFrag = compileSearch(query, request.search, { hasTrgm });

  // Keyset
  const keysetFrag = cursor
    ? buildKeysetPredicate(keys, cursor.anchor)
    : undefined;

  const whereParts = [filterFrag, searchFrag, keysetFrag].filter(
    (x): x is NonNullable<typeof x> => !!x,
  );
  const whereClause =
    whereParts.length > 0 ? sql`WHERE ${join(whereParts, ' AND ')}` : sql``;

  const orderBy = buildOrderBy(keys);

  const fragment = sql`WITH base AS (${raw(`(${query.sql})`)})
SELECT ${projection}
FROM base
${whereClause}
ORDER BY ${orderBy}
LIMIT ${pageSize + 1}`;

  return { compiled: compile(fragment), reversed, keys };
}

function buildProjection(query: RegisteredQuery, requested: readonly string[]) {
  const seen = new Set<string>();
  const cols: string[] = [];
  for (const c of requested) {
    if (seen.has(c)) continue;
    if (!query.columns[c]) {
      throw new Error(`engine: column "${c}" is not registered in "${query.id}"`);
    }
    seen.add(c);
    cols.push(c);
  }
  // Гарантуємо що PK завжди в проєкції — потрібен для побудови курсорів.
  for (const pk of query.pkDefs) {
    if (!seen.has(pk.name)) {
      seen.add(pk.name);
      cols.push(pk.name);
    }
  }
  // Та всі sort-колонки теж.
  // (Викличемо при потребі — зараз нам достатньо вимоги клієнта + PK.
  // Sort-колонки додамо при виконанні `getPage`, бо там ми знаємо `keys`.)

  const parts = cols.map((c) => {
    const def = query.columns[c];
    /* v8 ignore next */
    if (!def) throw new Error(`unreachable`);
    return sql`${raw(`(${def.expr})`)} AS ${raw(quoteIdent(c))}`;
  });
  return join(parts, ', ');
}

/** Прогнати фільтр через core-валідатор (whitelist + flatten). */
function normalizeFilter(query: RegisteredQuery, node: FilterNode): FilterNode | undefined {
  return validateFilter(node, { filterableColumns: query.filterableSet });
}

// ─── Виконання ──────────────────────────────────────────────────────────────

export interface ExecutePageOptions {
  config: PaginatorikaConfig;
  query: RegisteredQuery;
  request: PageRequest;
  context?: PageContext;
  hasTrgm: boolean;
}

/** Виконати запит сторінки end-to-end: декод курсора → SQL → відповідь. */
export async function executePage<R extends Row = Row>(
  opts: ExecutePageOptions,
): Promise<PageResponse<R>> {
  const { config, query, request, context, hasTrgm } = opts;

  // pageSize cap
  const cap = Math.min(
    request.pageSize | 0,
    query.maxPageSize ?? config.maxPageSize ?? 500,
  );
  const pageSize = Math.max(1, cap);

  // Shape (з нормалізованим фільтром).
  const shape = computeShape({
    columns: request.columns,
    filters: request.filters
      ? validateFilter(request.filters, { filterableColumns: query.filterableSet })
      : undefined,
    sort: request.sort,
    search: request.search,
  });

  // Cursor decode
  let cursor: CursorPayload | undefined;
  let cursorInvalidated = false;
  if (request.cursor) {
    const decoded = tryDecodeCursor(request.cursor, config.secret);
    if (decoded && decoded.qid === query.id && decoded.shape === shape) {
      cursor = decoded;
    } else {
      cursorInvalidated = true;
    }
  }

  // Sort/Search/Filter повинні мати whitelisted колонки.
  // (compileFilter / compileSearch / resolveSortKey кидають помилки самі.)

  const built = buildPageSql({ query, request, shape, cursor, pageSize, hasTrgm });

  const stmtTimeout =
    context?.statementTimeoutMs ??
    query.statementTimeoutMs ??
    config.defaultStatementTimeoutMs ??
    5000;

  const role = context?.role;
  const rows = await config.sql.query<R>(built.compiled.text, {
    parameters: built.compiled.parameters,
    statementTimeoutMs: stmtTimeout,
    ...(role !== undefined ? { role } : {}),
  });

  const hasMore = rows.length > pageSize;
  const sliced = hasMore ? rows.slice(0, pageSize) : rows;
  const ordered = built.reversed ? [...sliced].reverse() : sliced;

  // Cursors: будуємо anchor з останнього (next) і першого (prev) рядка.
  const cursors: { next?: string; prev?: string } = {};

  if (ordered.length > 0) {
    // anchor для NEXT → беремо останній рядок ordered (у фінальному порядку)
    const lastRow = ordered[ordered.length - 1] as R;
    const firstRow = ordered[0] as R;

    // Фінальний keyset (для next ми хочемо НЕінвертовані keys).
    const fwdKeys = built.reversed
      ? resolveSortKey(query, request.sort, false)
      : built.keys;

    const nextHas = built.reversed ? true : hasMore;
    const prevHas = built.reversed ? hasMore : !!cursor;

    if (nextHas) {
      cursors.next = encodeCursor(
        {
          qid: query.id,
          shape,
          anchor: extractAnchor(query, fwdKeys, lastRow),
          dir: 'next',
          iat: Math.floor(Date.now() / 1000),
        },
        config.secret,
      );
    }
    if (prevHas) {
      cursors.prev = encodeCursor(
        {
          qid: query.id,
          shape,
          anchor: extractAnchor(query, fwdKeys, firstRow),
          dir: 'prev',
          iat: Math.floor(Date.now() / 1000),
        },
        config.secret,
      );
    }
  }

  const response: PageResponse<R> = {
    rows: ordered,
    cursors,
    hasNext: built.reversed ? true : hasMore,
    hasPrev: built.reversed ? hasMore : !!cursor,
    shape,
    serverTime: new Date().toISOString(),
    ...(cursorInvalidated ? { cursorInvalidated: true } : {}),
  };
  return response;
}

function extractAnchor(
  _query: RegisteredQuery,
  keys: readonly ResolvedSortKey[],
  row: Row,
): Scalar[] {
  return keys.map((k) => {
    const v = row[k.name];
    if (v === null || v === undefined) return null;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v;
    // Дати → ISO рядок.
    if (v instanceof Date) return v.toISOString();
    // Інше — серіалізуємо як string.
    return String(v);
  });
}

// Re-exports для тестів
export type { PageRequest, PageResponse, Row, SearchSpec, SortSpec };
