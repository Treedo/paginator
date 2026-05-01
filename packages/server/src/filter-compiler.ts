/**
 * Filter compiler: `FilterNode` (валідований у `core/filter`) → `SqlFragment`.
 *
 * Контракт:
 *  - вхідне дерево вже пройшло `validateFilter()` в `core` (whitelist + форма);
 *  - усі значення підставляються виключно як параметри ($N);
 *  - ідентифікатори колонок беремо з `RegisteredQuery.columns[col].expr`,
 *    який пройшов `assertColumnExpr()` при `register()`.
 */

import type { FilterLeaf, FilterNode } from '@paginatorika/core';
import { join, raw, sql, type SqlFragment } from './sql.js';
import type { RegisteredQuery } from './types.js';

function exprFor(query: RegisteredQuery, col: string): SqlFragment {
  const def = query.columns[col];
  if (!def) {
    throw new Error(`filter: column "${col}" is not in whitelist of "${query.id}"`);
  }
  return sql`${raw(`(${def.expr})`)}`;
}

function compileLeaf(query: RegisteredQuery, leaf: FilterLeaf): SqlFragment {
  const colExpr = exprFor(query, leaf.col);
  switch (leaf.op) {
    case 'eq':
      return sql`${colExpr} = ${leaf.value}`;
    case 'neq':
      return sql`${colExpr} <> ${leaf.value}`;
    case 'gt':
      return sql`${colExpr} > ${leaf.value}`;
    case 'gte':
      return sql`${colExpr} >= ${leaf.value}`;
    case 'lt':
      return sql`${colExpr} < ${leaf.value}`;
    case 'lte':
      return sql`${colExpr} <= ${leaf.value}`;
    case 'in': {
      const values = leaf.value as readonly unknown[];
      return sql`${colExpr} = ANY(${values})`;
    }
    case 'nin': {
      const values = leaf.value as readonly unknown[];
      return sql`${colExpr} <> ALL(${values})`;
    }
    case 'between': {
      const [from, to] = leaf.value as readonly [unknown, unknown];
      return sql`${colExpr} BETWEEN ${from} AND ${to}`;
    }
    case 'isnull':
      return sql`${colExpr} IS NULL`;
    case 'notnull':
      return sql`${colExpr} IS NOT NULL`;
    case 'like':
      return sql`${colExpr} LIKE ${leaf.value}`;
    case 'ilike':
      return sql`${colExpr} ILIKE ${leaf.value}`;
    case 'starts':
      return sql`${colExpr} ILIKE ${`${escapeLikeLiteral(leaf.value as string)}%`}`;
    case 'ends':
      return sql`${colExpr} ILIKE ${`%${escapeLikeLiteral(leaf.value as string)}`}`;
    case 'contains':
      return sql`${colExpr} ILIKE ${`%${escapeLikeLiteral(leaf.value as string)}%`}`;
    /* v8 ignore next 2 */
    default:
      throw new Error(`filter: unsupported op "${(leaf as FilterLeaf).op}"`);
  }
}

/** Екранує спецсимволи LIKE (`% _ \`) щоб користувацький рядок не став патерном. */
function escapeLikeLiteral(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

/** Скомпілювати дерево фільтрів. Якщо `node` undefined — повертає `undefined`. */
export function compileFilter(
  query: RegisteredQuery,
  node: FilterNode | undefined,
): SqlFragment | undefined {
  if (!node) return undefined;
  return compileNode(query, node);
}

function compileNode(query: RegisteredQuery, node: FilterNode): SqlFragment {
  if ('nodes' in node) {
    if (node.op === 'not') {
      const child = node.nodes[0];
      if (!child) throw new Error('filter: "not" has no child');
      return sql`(NOT ${compileNode(query, child)})`;
    }
    const parts = node.nodes.map((n) => compileNode(query, n));
    const op = node.op === 'and' ? ' AND ' : ' OR ';
    return sql`(${join(parts, op)})`;
  }
  return compileLeaf(query, node);
}
