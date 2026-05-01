/**
 * Filter validator + normalizer.
 *
 * Завдання:
 *  1. Перевірити форму AST (відомі оператори, валідні значення).
 *  2. Перевірити, що всі `col` присутні у whitelist (передається в опціях).
 *  3. Нормалізувати дерево:
 *      - `and/or` з 0 нодів → undefined,
 *      - `and/or` з 1 нодом → той самий нод,
 *      - вкладені `and` в `and` (та `or` в `or`) — flatten,
 *      - `not` з 0 нодів → throw, з 1 нодом — лишається, з >1 — throw.
 */

import type { FilterLeaf, FilterNode, FilterOp, Scalar } from './types.js';

export class FilterValidationError extends Error {
  override readonly name = 'FilterValidationError';
  constructor(
    message: string,
    public readonly path: string,
  ) {
    super(`${message} (at ${path})`);
  }
}

const VALID_OPS = new Set<FilterOp>([
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'in',
  'nin',
  'between',
  'isnull',
  'notnull',
  'like',
  'ilike',
  'starts',
  'ends',
  'contains',
]);

const SCALAR_OPS = new Set<FilterOp>([
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'like',
  'ilike',
  'starts',
  'ends',
  'contains',
]);

const ARRAY_OPS = new Set<FilterOp>(['in', 'nin']);
const PAIR_OPS = new Set<FilterOp>(['between']);
const NULLARY_OPS = new Set<FilterOp>(['isnull', 'notnull']);
const STRING_ONLY_OPS = new Set<FilterOp>(['like', 'ilike', 'starts', 'ends', 'contains']);

export interface ValidateOptions {
  /** Whitelist колонок, дозволених для фільтрації. */
  filterableColumns: ReadonlySet<string> | readonly string[];
  /** Максимальна глибина дерева (захист від stack overflow). Default: 16. */
  maxDepth?: number;
  /** Максимум елементів у `in` / `nin`. Default: 1000. */
  maxInValues?: number;
}

function isScalar(v: unknown): v is Scalar {
  return v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
}

function isLogicalGroup(node: FilterNode): node is Extract<FilterNode, { nodes: FilterNode[] }> {
  return (
    (node as { op: string }).op === 'and' ||
    (node as { op: string }).op === 'or' ||
    (node as { op: string }).op === 'not'
  );
}

function validateLeaf(
  leaf: FilterLeaf,
  path: string,
  whitelist: ReadonlySet<string>,
  maxInValues: number,
): FilterLeaf {
  if (typeof leaf.col !== 'string' || leaf.col.length === 0) {
    throw new FilterValidationError('leaf.col must be a non-empty string', path);
  }
  if (!whitelist.has(leaf.col)) {
    throw new FilterValidationError(`column "${leaf.col}" is not filterable`, path);
  }
  if (!VALID_OPS.has(leaf.op)) {
    throw new FilterValidationError(`unknown operator "${String(leaf.op)}"`, path);
  }

  if (NULLARY_OPS.has(leaf.op)) {
    // value має бути undefined або null
    if (leaf.value !== undefined && leaf.value !== null) {
      throw new FilterValidationError(`op "${leaf.op}" must not have a value`, path);
    }
    return { col: leaf.col, op: leaf.op };
  }

  if (SCALAR_OPS.has(leaf.op)) {
    if (!isScalar(leaf.value)) {
      throw new FilterValidationError(`op "${leaf.op}" requires a scalar value`, path);
    }
    if (STRING_ONLY_OPS.has(leaf.op) && typeof leaf.value !== 'string') {
      throw new FilterValidationError(`op "${leaf.op}" requires a string value`, path);
    }
    return { col: leaf.col, op: leaf.op, value: leaf.value };
  }

  if (ARRAY_OPS.has(leaf.op)) {
    if (!Array.isArray(leaf.value)) {
      throw new FilterValidationError(`op "${leaf.op}" requires an array value`, path);
    }
    if (leaf.value.length === 0) {
      throw new FilterValidationError(`op "${leaf.op}" requires non-empty array`, path);
    }
    if (leaf.value.length > maxInValues) {
      throw new FilterValidationError(
        `op "${leaf.op}" array exceeds max length ${maxInValues}`,
        path,
      );
    }
    if (!leaf.value.every(isScalar)) {
      throw new FilterValidationError(`op "${leaf.op}" array must contain only scalars`, path);
    }
    return { col: leaf.col, op: leaf.op, value: [...leaf.value] };
  }

  if (PAIR_OPS.has(leaf.op)) {
    if (!Array.isArray(leaf.value) || leaf.value.length !== 2) {
      throw new FilterValidationError(`op "between" requires a [from, to] tuple`, path);
    }
    const [from, to] = leaf.value;
    if (!isScalar(from) || !isScalar(to)) {
      throw new FilterValidationError(`op "between" tuple must contain scalars`, path);
    }
    return { col: leaf.col, op: leaf.op, value: [from, to] };
  }

  /* v8 ignore next */
  throw new FilterValidationError(`unhandled op "${leaf.op}"`, path);
}

function validateNode(
  node: FilterNode,
  path: string,
  depth: number,
  opts: { whitelist: ReadonlySet<string>; maxDepth: number; maxInValues: number },
): FilterNode | undefined {
  if (depth > opts.maxDepth) {
    throw new FilterValidationError(`max depth ${opts.maxDepth} exceeded`, path);
  }
  if (!node || typeof node !== 'object') {
    throw new FilterValidationError('node must be an object', path);
  }

  if (isLogicalGroup(node)) {
    if (!Array.isArray(node.nodes)) {
      throw new FilterValidationError(`group "${node.op}" must have nodes array`, path);
    }

    const validated: FilterNode[] = [];
    for (let i = 0; i < node.nodes.length; i++) {
      const child = node.nodes[i];
      if (child === undefined) continue;
      const v = validateNode(child, `${path}.nodes[${i}]`, depth + 1, opts);
      if (v !== undefined) validated.push(v);
    }

    // Flatten одноіменних логічних груп: and(and(...), x) → and(..., x)
    if (node.op === 'and' || node.op === 'or') {
      const flat: FilterNode[] = [];
      for (const child of validated) {
        if (isLogicalGroup(child) && child.op === node.op) {
          flat.push(...child.nodes);
        } else {
          flat.push(child);
        }
      }

      if (flat.length === 0) return undefined;
      if (flat.length === 1) return flat[0];
      return { op: node.op, nodes: flat };
    }

    // not
    if (validated.length !== 1) {
      throw new FilterValidationError(`op "not" requires exactly one child node`, path);
    }
    return { op: 'not', nodes: validated };
  }

  // Лист
  return validateLeaf(node as FilterLeaf, path, opts.whitelist, opts.maxInValues);
}

/**
 * Перевірити та нормалізувати дерево фільтрів.
 *
 * Повертає:
 *  - нормалізоване дерево, або
 *  - `undefined` якщо вхід — порожня група / `undefined`.
 *
 * Кидає `FilterValidationError` якщо щось не так.
 */
export function validateFilter(
  input: FilterNode | undefined,
  options: ValidateOptions,
): FilterNode | undefined {
  if (input === undefined) return undefined;

  const whitelist =
    options.filterableColumns instanceof Set
      ? options.filterableColumns
      : new Set(options.filterableColumns);
  const maxDepth = options.maxDepth ?? 16;
  const maxInValues = options.maxInValues ?? 1000;

  return validateNode(input, '$', 0, { whitelist, maxDepth, maxInValues });
}

/** Збирає множину колонок, що згадуються в дереві. Корисно для тестів та optimizer-а. */
export function collectFilterColumns(node: FilterNode | undefined): Set<string> {
  const out = new Set<string>();
  if (!node) return out;
  walk(node);
  return out;

  function walk(n: FilterNode): void {
    if (isLogicalGroup(n)) {
      for (const c of n.nodes) walk(c);
    } else {
      out.add(n.col);
    }
  }
}
