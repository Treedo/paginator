import { describe, expect, it } from 'vitest';
import {
  collectFilterColumns,
  FilterValidationError,
  validateFilter,
} from '../filter.js';
import type { FilterNode } from '../types.js';

const cols = ['id', 'name', 'status', 'total', 'created_at'];

describe('validateFilter — basic', () => {
  it('returns undefined for undefined input', () => {
    expect(validateFilter(undefined, { filterableColumns: cols })).toBeUndefined();
  });

  it('accepts valid scalar leaf', () => {
    const f: FilterNode = { col: 'name', op: 'eq', value: 'acme' };
    expect(validateFilter(f, { filterableColumns: cols })).toEqual(f);
  });

  it('accepts whitelist as Set', () => {
    const f: FilterNode = { col: 'id', op: 'eq', value: 1 };
    expect(validateFilter(f, { filterableColumns: new Set(cols) })).toEqual(f);
  });
});

describe('validateFilter — leaf errors', () => {
  it('rejects empty col', () => {
    expect(() =>
      validateFilter({ col: '', op: 'eq', value: 1 } as FilterNode, { filterableColumns: cols }),
    ).toThrow(/non-empty string/);
  });

  it('rejects column not in whitelist', () => {
    expect(() =>
      validateFilter({ col: 'evil', op: 'eq', value: 1 } as FilterNode, {
        filterableColumns: cols,
      }),
    ).toThrow(/not filterable/);
  });

  it('rejects unknown operator', () => {
    expect(() =>
      validateFilter({ col: 'id', op: 'haxx' as never, value: 1 }, { filterableColumns: cols }),
    ).toThrow(/unknown operator/);
  });

  it('rejects scalar op without scalar value', () => {
    expect(() =>
      validateFilter({ col: 'id', op: 'eq', value: { x: 1 } as never }, {
        filterableColumns: cols,
      }),
    ).toThrow(/scalar value/);
  });

  it('rejects string-only op with non-string value', () => {
    expect(() =>
      validateFilter({ col: 'name', op: 'ilike', value: 5 }, { filterableColumns: cols }),
    ).toThrow(/string value/);
  });

  it('rejects in/nin with non-array', () => {
    expect(() =>
      validateFilter({ col: 'status', op: 'in', value: 'x' as never }, {
        filterableColumns: cols,
      }),
    ).toThrow(/array value/);
  });

  it('rejects in/nin with empty array', () => {
    expect(() =>
      validateFilter({ col: 'status', op: 'in', value: [] }, { filterableColumns: cols }),
    ).toThrow(/non-empty array/);
  });

  it('rejects in/nin exceeding max length', () => {
    expect(() =>
      validateFilter(
        { col: 'status', op: 'in', value: [1, 2, 3, 4] },
        { filterableColumns: cols, maxInValues: 3 },
      ),
    ).toThrow(/exceeds max length/);
  });

  it('rejects in/nin with non-scalar items', () => {
    expect(() =>
      validateFilter({ col: 'status', op: 'in', value: [{ x: 1 }] as never }, {
        filterableColumns: cols,
      }),
    ).toThrow(/only scalars/);
  });

  it('rejects between with wrong arity', () => {
    expect(() =>
      validateFilter({ col: 'total', op: 'between', value: [1, 2, 3] as never }, {
        filterableColumns: cols,
      }),
    ).toThrow(/tuple/);
    expect(() =>
      validateFilter({ col: 'total', op: 'between', value: 5 as never }, {
        filterableColumns: cols,
      }),
    ).toThrow(/tuple/);
  });

  it('rejects between with non-scalar elements', () => {
    expect(() =>
      validateFilter({ col: 'total', op: 'between', value: [1, { x: 2 }] as never }, {
        filterableColumns: cols,
      }),
    ).toThrow(/scalars/);
  });

  it('rejects nullary op with value', () => {
    expect(() =>
      validateFilter({ col: 'name', op: 'isnull', value: 'x' as never }, {
        filterableColumns: cols,
      }),
    ).toThrow(/must not have a value/);
  });

  it('accepts nullary op without value', () => {
    expect(
      validateFilter({ col: 'name', op: 'isnull' }, { filterableColumns: cols }),
    ).toEqual({ col: 'name', op: 'isnull' });
  });

  it('accepts all scalar value types: null/string/number/boolean', () => {
    for (const v of ['s', 1, true, false, null]) {
      expect(
        validateFilter({ col: 'id', op: 'eq', value: v as never }, { filterableColumns: cols }),
      ).toEqual({ col: 'id', op: 'eq', value: v });
    }
  });

  it('clones array values (does not retain reference)', () => {
    const arr = [1, 2, 3];
    const out = validateFilter(
      { col: 'id', op: 'in', value: arr },
      { filterableColumns: cols },
    ) as { value: number[] };
    expect(out.value).toEqual(arr);
    expect(out.value).not.toBe(arr);
  });
});

describe('validateFilter — group normalization', () => {
  it('rejects malformed node (not an object)', () => {
    expect(() => validateFilter(null as never, { filterableColumns: cols })).toThrow(/object/);
  });

  it('rejects group without nodes array', () => {
    expect(() =>
      validateFilter({ op: 'and' } as never, { filterableColumns: cols }),
    ).toThrow(/nodes array/);
  });

  it('returns undefined for empty and/or group', () => {
    expect(validateFilter({ op: 'and', nodes: [] }, { filterableColumns: cols })).toBeUndefined();
    expect(validateFilter({ op: 'or', nodes: [] }, { filterableColumns: cols })).toBeUndefined();
  });

  it('collapses single-child and/or to that child', () => {
    const leaf: FilterNode = { col: 'id', op: 'eq', value: 1 };
    expect(validateFilter({ op: 'and', nodes: [leaf] }, { filterableColumns: cols })).toEqual(leaf);
    expect(validateFilter({ op: 'or', nodes: [leaf] }, { filterableColumns: cols })).toEqual(leaf);
  });

  it('flattens same-op nested groups', () => {
    const result = validateFilter(
      {
        op: 'and',
        nodes: [
          { col: 'id', op: 'eq', value: 1 },
          {
            op: 'and',
            nodes: [
              { col: 'name', op: 'eq', value: 'x' },
              { col: 'status', op: 'eq', value: 'y' },
            ],
          },
        ],
      },
      { filterableColumns: cols },
    );
    expect(result).toEqual({
      op: 'and',
      nodes: [
        { col: 'id', op: 'eq', value: 1 },
        { col: 'name', op: 'eq', value: 'x' },
        { col: 'status', op: 'eq', value: 'y' },
      ],
    });
  });

  it('does NOT flatten different-op groups', () => {
    const tree: FilterNode = {
      op: 'and',
      nodes: [
        { col: 'id', op: 'eq', value: 1 },
        {
          op: 'or',
          nodes: [
            { col: 'name', op: 'eq', value: 'x' },
            { col: 'name', op: 'eq', value: 'y' },
          ],
        },
      ],
    };
    expect(validateFilter(tree, { filterableColumns: cols })).toEqual(tree);
  });

  it('drops undefined children inside group', () => {
    const tree = {
      op: 'and',
      nodes: [
        { col: 'id', op: 'eq', value: 1 },
        undefined as unknown as FilterNode,
        { col: 'name', op: 'eq', value: 'x' },
      ],
    } as FilterNode;
    expect(validateFilter(tree, { filterableColumns: cols })).toEqual({
      op: 'and',
      nodes: [
        { col: 'id', op: 'eq', value: 1 },
        { col: 'name', op: 'eq', value: 'x' },
      ],
    });
  });

  it('not requires exactly one child', () => {
    expect(() =>
      validateFilter({ op: 'not', nodes: [] }, { filterableColumns: cols }),
    ).toThrow(/exactly one child/);
    expect(() =>
      validateFilter(
        {
          op: 'not',
          nodes: [
            { col: 'id', op: 'eq', value: 1 },
            { col: 'id', op: 'eq', value: 2 },
          ],
        },
        { filterableColumns: cols },
      ),
    ).toThrow(/exactly one child/);
  });

  it('not wraps child correctly', () => {
    expect(
      validateFilter(
        { op: 'not', nodes: [{ col: 'id', op: 'eq', value: 1 }] },
        { filterableColumns: cols },
      ),
    ).toEqual({ op: 'not', nodes: [{ col: 'id', op: 'eq', value: 1 }] });
  });

  it('enforces maxDepth', () => {
    // and(and(and(... leaf ...))) — глибина 4
    const tree: FilterNode = {
      op: 'and',
      nodes: [
        {
          op: 'and',
          nodes: [
            {
              op: 'and',
              nodes: [{ col: 'id', op: 'eq', value: 1 }],
            },
          ],
        },
      ],
    };
    expect(() =>
      validateFilter(tree, { filterableColumns: cols, maxDepth: 2 }),
    ).toThrow(/max depth/);
  });
});

describe('FilterValidationError', () => {
  it('encodes path in message', () => {
    try {
      validateFilter(
        {
          op: 'and',
          nodes: [{ col: 'id', op: 'eq', value: 1 }, { col: 'evil', op: 'eq', value: 1 }],
        },
        { filterableColumns: cols },
      );
    } catch (e) {
      expect(e).toBeInstanceOf(FilterValidationError);
      expect((e as FilterValidationError).path).toMatch(/nodes\[1\]/);
      expect((e as Error).message).toMatch(/at \$\.nodes\[1\]/);
    }
  });
});

describe('collectFilterColumns', () => {
  it('returns empty set for undefined', () => {
    expect(collectFilterColumns(undefined).size).toBe(0);
  });

  it('collects single leaf column', () => {
    expect([...collectFilterColumns({ col: 'a', op: 'eq', value: 1 })]).toEqual(['a']);
  });

  it('collects from nested groups', () => {
    const tree: FilterNode = {
      op: 'and',
      nodes: [
        { col: 'a', op: 'eq', value: 1 },
        {
          op: 'or',
          nodes: [
            { col: 'b', op: 'eq', value: 1 },
            { op: 'not', nodes: [{ col: 'c', op: 'eq', value: 1 }] },
          ],
        },
      ],
    };
    expect([...collectFilterColumns(tree)].sort()).toEqual(['a', 'b', 'c']);
  });
});
