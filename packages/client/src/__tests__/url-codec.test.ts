import { describe, expect, it } from 'vitest';
import {
  decodeUrlState,
  encodeUrlState,
  tryDecodeUrlState,
  URL_PARAM,
  type UrlState,
} from '../url-codec.js';

describe('URL state codec', () => {
  it('round-trip пустого стану', () => {
    expect(decodeUrlState(encodeUrlState({}))).toEqual({});
  });

  it('round-trip з усіма полями', () => {
    const st: UrlState = {
      filters: { col: 'x', op: 'eq', value: 1 },
      sort: [{ col: 'created_at', dir: 'desc' }],
      search: { q: 'foo', mode: 'ilike' },
      columns: ['a', 'b'],
      pageSize: 100,
      cursor: 'CURSOR.SIG',
    };
    const encoded = encodeUrlState(st);
    expect(typeof encoded).toBe('string');
    expect(encoded).not.toContain('=');
    expect(encoded).not.toContain('+');
    expect(encoded).not.toContain('/');
    expect(decodeUrlState(encoded)).toEqual(st);
  });

  it('опускає пустий sort', () => {
    const enc = encodeUrlState({ sort: [] });
    expect(decodeUrlState(enc).sort).toBeUndefined();
  });

  it('декодує юнікод', () => {
    const st: UrlState = { search: { q: 'привіт 🪄', mode: 'trgm' } };
    expect(decodeUrlState(encodeUrlState(st))).toEqual(st);
  });

  it('tryDecodeUrlState — null для некоректного', () => {
    expect(tryDecodeUrlState(null)).toBeNull();
    expect(tryDecodeUrlState(undefined)).toBeNull();
    expect(tryDecodeUrlState('')).toBeNull();
    expect(tryDecodeUrlState('!!! not base64 !!!')).toBeNull();
  });

  it('tryDecodeUrlState — повертає стан для валідного', () => {
    const enc = encodeUrlState({ pageSize: 25 });
    expect(tryDecodeUrlState(enc)).toEqual({ pageSize: 25 });
  });

  it('константа імені параметра', () => {
    expect(URL_PARAM).toBe('ptk');
  });
});
