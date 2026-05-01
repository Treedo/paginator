import { describe, expect, it } from 'vitest';
import {
  assertColumnExpr,
  assertQid,
  assertSimpleName,
  assertSqlType,
  IdentifierError,
  quoteIdent,
} from '../identifier.js';

describe('identifier validation', () => {
  it('accepts simple names', () => {
    expect(() => assertSimpleName('foo', 'x')).not.toThrow();
    expect(() => assertSimpleName('foo_bar1', 'x')).not.toThrow();
  });
  it('rejects bad simple names', () => {
    expect(() => assertSimpleName('1foo', 'x')).toThrow(IdentifierError);
    expect(() => assertSimpleName('foo bar', 'x')).toThrow();
    expect(() => assertSimpleName('a'.repeat(64), 'x')).toThrow();
    expect(() => assertSimpleName('', 'x')).toThrow();
  });

  it('accepts dotted column expr', () => {
    expect(() => assertColumnExpr('o.created_at')).not.toThrow();
    expect(() => assertColumnExpr('coalesce(c.name, c.email)')).not.toThrow();
  });

  it('rejects dangerous expr', () => {
    expect(() => assertColumnExpr('c.x; DROP TABLE')).toThrow();
    expect(() => assertColumnExpr('c.x -- comment')).toThrow();
    expect(() => assertColumnExpr('a /* */')).toThrow();
    expect(() => assertColumnExpr('foo(bar')).toThrow(/unbalanced/);
    expect(() => assertColumnExpr('foo))')).toThrow(/unbalanced/);
    expect(() => assertColumnExpr('')).toThrow();
    expect(() => assertColumnExpr('a'.repeat(1000))).toThrow();
  });

  it('validates SQL types', () => {
    expect(() => assertSqlType('text')).not.toThrow();
    expect(() => assertSqlType('timestamp with time zone')).not.toThrow();
    expect(() => assertSqlType('text;')).toThrow();
  });

  it('validates qid', () => {
    expect(() => assertQid('orders.full')).not.toThrow();
    expect(() => assertQid('a_b.c1')).not.toThrow();
    expect(() => assertQid('1foo')).toThrow();
    expect(() => assertQid('')).toThrow();
  });

  it('quoteIdent wraps in double quotes', () => {
    expect(quoteIdent('foo')).toBe('"foo"');
    expect(() => quoteIdent('foo bar')).toThrow();
  });
});
