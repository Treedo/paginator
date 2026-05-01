import { describe, expect, it } from 'vitest';
import * as core from '../index.js';

describe('@paginatorika/core public API', () => {
  it('exports VERSION', () => {
    expect(core.VERSION).toBe('0.0.0');
  });

  it('re-exports cursor functions', () => {
    expect(typeof core.encodeCursor).toBe('function');
    expect(typeof core.decodeCursor).toBe('function');
    expect(typeof core.tryDecodeCursor).toBe('function');
    expect(core.CursorError.name).toBe('CursorError');
  });

  it('re-exports shape helpers', () => {
    expect(typeof core.computeShape).toBe('function');
    expect(typeof core.canonicalJson).toBe('function');
  });

  it('re-exports filter helpers', () => {
    expect(typeof core.validateFilter).toBe('function');
    expect(typeof core.collectFilterColumns).toBe('function');
    expect(core.FilterValidationError.name).toBe('FilterValidationError');
  });

  it('re-exports crypto primitives', () => {
    expect(typeof core.toBase64Url).toBe('function');
    expect(typeof core.fromBase64Url).toBe('function');
    expect(typeof core.sha256Hex).toBe('function');
    expect(typeof core.hmacSha256).toBe('function');
    expect(typeof core.safeEqual).toBe('function');
  });
});
