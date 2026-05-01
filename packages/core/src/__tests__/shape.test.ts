import { describe, expect, it } from 'vitest';
import { canonicalJson, computeShape } from '../shape.js';

describe('canonicalJson', () => {
  it('sorts object keys', () => {
    expect(canonicalJson({ b: 1, a: 2, c: 3 })).toBe('{"a":2,"b":1,"c":3}');
  });

  it('sorts deeply nested keys', () => {
    expect(canonicalJson({ x: { z: 1, a: 2 }, a: { c: 3, b: 4 } })).toBe(
      '{"a":{"b":4,"c":3},"x":{"a":2,"z":1}}',
    );
  });

  it('preserves array order', () => {
    expect(canonicalJson([3, 1, 2])).toBe('[3,1,2]');
  });

  it('drops undefined-valued keys but keeps null', () => {
    expect(canonicalJson({ a: undefined, b: null, c: 1 })).toBe('{"b":null,"c":1}');
  });

  it('handles primitives', () => {
    expect(canonicalJson(null)).toBe('null');
    expect(canonicalJson(42)).toBe('42');
    expect(canonicalJson('s')).toBe('"s"');
    expect(canonicalJson(true)).toBe('true');
  });
});

describe('computeShape', () => {
  it('returns 16-character hex string', () => {
    const s = computeShape({ columns: ['a'] });
    expect(s).toMatch(/^[0-9a-f]{16}$/);
  });

  it('is deterministic regardless of column order', () => {
    const a = computeShape({ columns: ['b', 'a', 'c'] });
    const b = computeShape({ columns: ['c', 'a', 'b'] });
    expect(a).toBe(b);
  });

  it('changes when filters change', () => {
    const a = computeShape({ columns: ['x'] });
    const b = computeShape({
      columns: ['x'],
      filters: { col: 'x', op: 'eq', value: 1 },
    });
    expect(a).not.toBe(b);
  });

  it('changes when sort order changes (sort is order-sensitive)', () => {
    const a = computeShape({
      columns: ['x'],
      sort: [
        { col: 'a', dir: 'asc' },
        { col: 'b', dir: 'asc' },
      ],
    });
    const b = computeShape({
      columns: ['x'],
      sort: [
        { col: 'b', dir: 'asc' },
        { col: 'a', dir: 'asc' },
      ],
    });
    expect(a).not.toBe(b);
  });

  it('changes when search query changes', () => {
    const a = computeShape({ columns: ['x'], search: { q: 'a', mode: 'ilike' } });
    const b = computeShape({ columns: ['x'], search: { q: 'b', mode: 'ilike' } });
    expect(a).not.toBe(b);
  });

  it('treats nested object key order as irrelevant', () => {
    const a = computeShape({
      columns: ['x'],
      filters: { op: 'and', nodes: [{ col: 'x', op: 'eq', value: 1 }] },
    });
    const b = computeShape({
      columns: ['x'],
      filters: { nodes: [{ value: 1, op: 'eq', col: 'x' }], op: 'and' },
    });
    expect(a).toBe(b);
  });
});
