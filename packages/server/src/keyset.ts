/**
 * Keyset-пагінація: побудова `ORDER BY` та `WHERE`-предиката з anchor.
 *
 * Підтримуємо повну матрицю: ASC/DESC × NULLS FIRST/LAST × NULL-anchor / non-NULL.
 *
 * Для backward (`prev`) інвертуємо `dir`/`nulls` у sortSpec, виконуємо запит,
 * результат потім реверсуємо в engine.
 */

import type { Scalar, SortSpec } from '@paginatorika/core';
import { join, raw, sql, type SqlFragment } from './sql.js';
import type { ColumnDef, RegisteredQuery } from './types.js';

export interface ResolvedSortKey {
  /** Логічна назва колонки. */
  name: string;
  /** Виражений SQL-фрагмент (вже з дужками). */
  expr: SqlFragment;
  /** Тип для cast параметра (`$1::type`). */
  type: string;
  dir: 'asc' | 'desc';
  nulls: 'first' | 'last';
  /** Чи дозволені null-значення в цій колонці (PK ніколи). */
  nullable: boolean;
}

/** Дефолт NULLS позиції (як у PostgreSQL): ASC → LAST, DESC → FIRST. */
function defaultNulls(dir: 'asc' | 'desc'): 'first' | 'last' {
  return dir === 'asc' ? 'last' : 'first';
}

function defOrThrow(query: RegisteredQuery, name: string): ColumnDef {
  const def = query.columns[name];
  if (!def) throw new Error(`keyset: column "${name}" not registered in "${query.id}"`);
  return def;
}

/**
 * Розв'язати фінальний sort key: спочатку user sort (тільки sortable колонки),
 * потім обов'язково PK для tie-break (ASC).
 *
 * @param invert якщо true — інвертуємо `dir` та `nulls` (backward pagination).
 */
export function resolveSortKey(
  query: RegisteredQuery,
  userSort: readonly SortSpec[] | undefined,
  invert: boolean,
): ResolvedSortKey[] {
  const out: ResolvedSortKey[] = [];
  const seen = new Set<string>();

  if (userSort) {
    for (const s of userSort) {
      if (!query.sortableSet.has(s.col)) {
        throw new Error(`keyset: column "${s.col}" is not sortable in "${query.id}"`);
      }
      if (seen.has(s.col)) continue;
      seen.add(s.col);
      const def = defOrThrow(query, s.col);
      const dir = invert ? invDir(s.dir) : s.dir;
      const nullsRaw = s.nulls ?? defaultNulls(s.dir);
      const nulls = invert ? invNulls(nullsRaw) : nullsRaw;
      out.push({
        name: s.col,
        expr: sql`${raw(`(${def.expr})`)}`,
        type: def.type,
        dir,
        nulls,
        nullable: true,
      });
    }
  }

  for (const pk of query.pkDefs) {
    if (seen.has(pk.name)) continue;
    seen.add(pk.name);
    out.push({
      name: pk.name,
      expr: sql`${raw(`(${pk.def.expr})`)}`,
      type: pk.def.type,
      dir: invert ? 'desc' : 'asc',
      nulls: invert ? 'first' : 'last',
      nullable: false,
    });
  }
  return out;
}

function invDir(d: 'asc' | 'desc'): 'asc' | 'desc' {
  return d === 'asc' ? 'desc' : 'asc';
}
function invNulls(n: 'first' | 'last'): 'first' | 'last' {
  return n === 'first' ? 'last' : 'first';
}

/** ORDER BY-фрагмент (без слова `ORDER BY`). */
export function buildOrderBy(keys: readonly ResolvedSortKey[]): SqlFragment {
  const parts = keys.map((k) => {
    const dirSql = k.dir === 'asc' ? 'ASC' : 'DESC';
    const nullsSql = k.nulls === 'first' ? 'NULLS FIRST' : 'NULLS LAST';
    return sql`${k.expr} ${raw(dirSql)} ${raw(nullsSql)}`;
  });
  return join(parts, ', ');
}

/**
 * Предикат «рядок строго БІЛЬШИЙ за anchor у заданому порядку» (для `next`).
 *
 * При `prev` ми вже інвертували dir/nulls у `resolveSortKey`, тож
 * формула одна й та сама.
 *
 * Алгоритм (рекурсивний lex-compare):
 *   greater(i) = strictlyAfter(c_i, a_i)
 *               OR (equal(c_i, a_i) AND greater(i+1))
 */
export function buildKeysetPredicate(
  keys: readonly ResolvedSortKey[],
  anchor: readonly Scalar[],
): SqlFragment {
  if (keys.length !== anchor.length) {
    throw new Error(
      `keyset: anchor length ${anchor.length} != sort key length ${keys.length}`,
    );
  }
  return buildAt(keys, anchor, 0);
}

function buildAt(
  keys: readonly ResolvedSortKey[],
  anchor: readonly Scalar[],
  i: number,
): SqlFragment {
  const k = keys[i];
  const a = anchor[i] as Scalar;
  /* v8 ignore next */
  if (!k) throw new Error('keyset: index out of bounds');
  const FALSE = sql`FALSE`;
  const TRUE = sql`TRUE`;

  const after = strictlyAfter(k, a);
  const eq = equalTo(k, a);

  if (i === keys.length - 1) {
    return sql`(${after})`;
  }
  const rest = buildAt(keys, anchor, i + 1);
  // (after) OR (equal AND rest)
  // Якщо after = FALSE — спрощуємо.
  if (sameFragment(after, FALSE)) {
    return sql`(${eq} AND ${rest})`;
  }
  if (sameFragment(after, TRUE)) {
    return TRUE;
  }
  return sql`(${after} OR (${eq} AND ${rest}))`;
}

function sameFragment(a: SqlFragment, b: SqlFragment): boolean {
  if (a.values.length !== 0 || b.values.length !== 0) return false;
  return a.segments.join('') === b.segments.join('');
}

/**
 * `equalTo`: c IS NOT DISTINCT FROM a (NULL = NULL).
 * Параметр кастимо до правильного типу.
 */
function equalTo(k: ResolvedSortKey, a: Scalar): SqlFragment {
  if (a === null) {
    return sql`(${k.expr} IS NULL)`;
  }
  return sql`(${k.expr} IS NOT DISTINCT FROM ${castParam(a, k.type)})`;
}

/** Параметр з cast `$N::type`. */
function castParam(value: Scalar, type: string): SqlFragment {
  return sql`${value}${raw(`::${type}`)}`;
}

/** Чи `c` строго «після» `a` в порядку (dir, nulls). */
function strictlyAfter(k: ResolvedSortKey, a: Scalar): SqlFragment {
  const isNullAnchor = a === null;
  // ASC NULLS LAST: NULL після всього → найбільший
  if (k.dir === 'asc' && k.nulls === 'last') {
    if (isNullAnchor) return sql`FALSE`;
    return sql`(${k.expr} > ${castParam(a, k.type)} OR ${k.expr} IS NULL)`;
  }
  // ASC NULLS FIRST: NULL — найменший
  if (k.dir === 'asc' && k.nulls === 'first') {
    if (isNullAnchor) return sql`(${k.expr} IS NOT NULL)`;
    return sql`(${k.expr} > ${castParam(a, k.type)})`;
  }
  // DESC NULLS LAST: NULL — найменший у порядку DESC, тобто йде в кінці
  if (k.dir === 'desc' && k.nulls === 'last') {
    if (isNullAnchor) return sql`FALSE`;
    return sql`(${k.expr} < ${castParam(a, k.type)} OR ${k.expr} IS NULL)`;
  }
  // DESC NULLS FIRST: NULL — найбільший у порядку DESC, на початку
  // (default для DESC у Postgres)
  if (isNullAnchor) return sql`(${k.expr} IS NOT NULL)`;
  return sql`(${k.expr} < ${castParam(a, k.type)})`;
}
