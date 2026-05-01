/**
 * Search compiler: три режими — `ilike`, `trgm`, `fts`.
 */

import type { SearchSpec } from '@paginatorika/core';
import { join, raw, sql, type SqlFragment } from './sql.js';
import type { RegisteredQuery } from './types.js';

export interface SearchCompilerOptions {
  /** Чи доступне розширення `pg_trgm`. */
  hasTrgm?: boolean;
}

function escapeLikeLiteral(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

function targetColumns(query: RegisteredQuery, spec: SearchSpec): string[] {
  if (spec.in && spec.in.length > 0) {
    for (const c of spec.in) {
      if (!query.searchableSet.has(c)) {
        throw new Error(`search: column "${c}" is not searchable in "${query.id}"`);
      }
    }
    return [...spec.in];
  }
  return [...query.searchableSet];
}

export function compileSearch(
  query: RegisteredQuery,
  spec: SearchSpec | undefined,
  opts: SearchCompilerOptions = {},
): SqlFragment | undefined {
  if (!spec || typeof spec.q !== 'string' || spec.q.length === 0) return undefined;
  const cols = targetColumns(query, spec);
  if (cols.length === 0) return undefined;

  const exprs = cols.map((c) => {
    const def = query.columns[c];
    if (!def) throw new Error(`search: column "${c}" not registered`);
    return raw(`(${def.expr})`);
  });

  if (spec.mode === 'ilike') {
    const pattern = `%${escapeLikeLiteral(spec.q)}%`;
    const parts = exprs.map((e) => sql`${e} ILIKE ${pattern}`);
    return sql`(${join(parts, ' OR ')})`;
  }

  if (spec.mode === 'trgm') {
    if (opts.hasTrgm === false) {
      // Graceful fallback на ILIKE, але повідомимо через помилку — engine має
      // вирішити, чи кидати; тут просто компілюємо як ILIKE.
      const pattern = `%${escapeLikeLiteral(spec.q)}%`;
      const parts = exprs.map((e) => sql`${e} ILIKE ${pattern}`);
      return sql`(${join(parts, ' OR ')})`;
    }
    const parts = exprs.map((e) => sql`${e} % ${spec.q}`);
    return sql`(${join(parts, ' OR ')})`;
  }

  if (spec.mode === 'fts') {
    // Будуємо `to_tsvector('simple', col1 || ' ' || col2) @@ plainto_tsquery('simple', $q)`
    const concat = join(
      exprs.map((e) => sql`coalesce(${e}::text, '')`),
      " || ' ' || ",
    );
    return sql`to_tsvector('simple', ${concat}) @@ plainto_tsquery('simple', ${spec.q})`;
  }

  /* v8 ignore next */
  throw new Error(`search: unknown mode "${(spec as SearchSpec).mode}"`);
}
