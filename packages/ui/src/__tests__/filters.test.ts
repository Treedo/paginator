/**
 * Tests для `buildFilterNode` — звести inline-фільтри в `FilterNode`.
 */

import { describe, expect, it } from 'vitest';

import type { DataGridColumn } from '../column.js';
import { type FilterCellState, buildFilterNode } from '../filters.js';

const cols: DataGridColumn[] = [
  { id: 'name', header: 'Name', filter: 'text' },
  { id: 'age', header: 'Age', filter: 'number' },
  { id: 'salary', header: 'Salary', filter: 'range' },
  {
    id: 'role',
    header: 'Role',
    filter: 'enum',
    enumOptions: [
      { label: 'Admin', value: 'admin' },
      { label: 'User', value: 'user' },
    ],
  },
  { id: 'active', header: 'Active', filter: 'boolean' },
];

describe('buildFilterNode', () => {
  it('повертає undefined для порожнього стану', () => {
    expect(buildFilterNode({}, cols)).toBeUndefined();
  });

  it('текстовий фільтр → ilike з %wildcards%', () => {
    const st: FilterCellState = { name: { type: 'text', q: 'john' } };
    expect(buildFilterNode(st, cols)).toEqual({ col: 'name', op: 'ilike', value: '%john%' });
  });

  it('числовий фільтр → eq', () => {
    const st: FilterCellState = { age: { type: 'number', eq: '42' } };
    expect(buildFilterNode(st, cols)).toEqual({ col: 'age', op: 'eq', value: 42 });
  });

  it('range з двома кінцями → and(gte, lte)', () => {
    const st: FilterCellState = { salary: { type: 'range', from: '100', to: '500' } };
    expect(buildFilterNode(st, cols)).toEqual({
      op: 'and',
      nodes: [
        { col: 'salary', op: 'gte', value: 100 },
        { col: 'salary', op: 'lte', value: 500 },
      ],
    });
  });

  it('range з одним кінцем → одиночний leaf', () => {
    const st: FilterCellState = { salary: { type: 'range', from: '', to: '500' } };
    expect(buildFilterNode(st, cols)).toEqual({ col: 'salary', op: 'lte', value: 500 });
  });

  it('enum → in', () => {
    const st: FilterCellState = { role: { type: 'enum', values: ['admin', 'user'] } };
    expect(buildFilterNode(st, cols)).toEqual({
      col: 'role',
      op: 'in',
      value: ['admin', 'user'],
    });
  });

  it('boolean → eq', () => {
    expect(buildFilterNode({ active: { type: 'boolean', value: true } }, cols)).toEqual({
      col: 'active',
      op: 'eq',
      value: true,
    });
    expect(buildFilterNode({ active: { type: 'boolean', value: null } }, cols)).toBeUndefined();
  });

  it('кілька фільтрів обʼєднує в `and`', () => {
    const st: FilterCellState = {
      name: { type: 'text', q: 'a' },
      age: { type: 'number', eq: '5' },
    };
    const node = buildFilterNode(st, cols);
    expect(node).toEqual({
      op: 'and',
      nodes: [
        { col: 'name', op: 'ilike', value: '%a%' },
        { col: 'age', op: 'eq', value: 5 },
      ],
    });
  });

  it('ігнорує колонки, яких немає в `columns`', () => {
    const st: FilterCellState = { unknown: { type: 'text', q: 'x' } };
    expect(buildFilterNode(st, cols)).toBeUndefined();
  });
});
