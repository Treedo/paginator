/**
 * Утиліти для перетворення стану inline-фільтрів у `FilterNode` дерево.
 */

import type { FilterLeaf, FilterNode, Scalar } from '@paginatorika/core';

import type { DataGridColumn, DataGridFilterType } from './column.js';

/** Серіалізований стан одного фільтра в шапці DataGrid. */
export type FilterCellValue =
  | { type: 'text'; q: string }
  | { type: 'number'; eq: string }
  | { type: 'range'; from: string; to: string }
  | { type: 'date'; from: string; to: string }
  | { type: 'enum'; values: Scalar[] }
  | { type: 'boolean'; value: boolean | null };

export type FilterCellState = Record<string, FilterCellValue | undefined>;

export function emptyFilterCell(type: DataGridFilterType): FilterCellValue | undefined {
  switch (type) {
    case 'text':
      return { type: 'text', q: '' };
    case 'number':
      return { type: 'number', eq: '' };
    case 'range':
      return { type: 'range', from: '', to: '' };
    case 'date':
      return { type: 'date', from: '', to: '' };
    case 'enum':
      return { type: 'enum', values: [] };
    case 'boolean':
      return { type: 'boolean', value: null };
    default:
      return undefined;
  }
}

/**
 * Звести стан inline-фільтрів та глобальний пошук у єдиний `FilterNode`.
 * Повертає `undefined`, якщо нічого не задано.
 */
export function buildFilterNode<R extends import('@paginatorika/core').Row>(
  state: FilterCellState,
  columns: DataGridColumn<R>[],
): FilterNode | undefined {
  const leaves: FilterNode[] = [];
  const colById = new Map(columns.map((c) => [c.id, c]));

  for (const [colId, val] of Object.entries(state)) {
    if (!val) continue;
    const col = colById.get(colId);
    if (!col) continue;
    const sub = cellToNode(colId, val);
    if (sub) leaves.push(sub);
  }

  if (leaves.length === 0) return undefined;
  if (leaves.length === 1) return leaves[0] as FilterNode;
  return { op: 'and', nodes: leaves };
}

function cellToNode(col: string, val: FilterCellValue): FilterNode | undefined {
  switch (val.type) {
    case 'text': {
      const q = val.q.trim();
      if (!q) return undefined;
      return { col, op: 'ilike', value: `%${q}%` } satisfies FilterLeaf;
    }
    case 'number': {
      const v = val.eq.trim();
      if (!v) return undefined;
      const n = Number(v);
      if (!Number.isFinite(n)) return undefined;
      return { col, op: 'eq', value: n } satisfies FilterLeaf;
    }
    case 'range':
    case 'date': {
      const from = val.from.trim();
      const to = val.to.trim();
      if (!from && !to) return undefined;
      const fromVal = val.type === 'range' ? toScalar(from) : from || undefined;
      const toVal = val.type === 'range' ? toScalar(to) : to || undefined;
      const subs: FilterNode[] = [];
      if (fromVal !== undefined && fromVal !== '') {
        subs.push({ col, op: 'gte', value: fromVal as Scalar });
      }
      if (toVal !== undefined && toVal !== '') {
        subs.push({ col, op: 'lte', value: toVal as Scalar });
      }
      if (subs.length === 0) return undefined;
      if (subs.length === 1) return subs[0] as FilterNode;
      return { op: 'and', nodes: subs };
    }
    case 'enum': {
      if (val.values.length === 0) return undefined;
      return { col, op: 'in', value: [...val.values] } satisfies FilterLeaf;
    }
    case 'boolean': {
      if (val.value === null) return undefined;
      return { col, op: 'eq', value: val.value } satisfies FilterLeaf;
    }
  }
}

function toScalar(s: string): Scalar | undefined {
  if (s === '') return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : s;
}
