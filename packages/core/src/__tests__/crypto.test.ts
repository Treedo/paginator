import { Buffer } from 'node:buffer';
import { describe, expect, it } from 'vitest';
import {
  fromBase64Url,
  hmacSha256,
  safeEqual,
  sha256Hex,
  toBase64Url,
} from '../crypto.js';

describe('crypto/base64url', () => {
  it('roundtrips arbitrary bytes', () => {
    for (const sample of ['', 'a', 'ab', 'abc', 'abcd', 'абвгґ', '\x00\x01\xff', '🪄'.repeat(5)]) {
      const enc = toBase64Url(Buffer.from(sample, 'utf8'));
      expect(fromBase64Url(enc).toString('utf8')).toBe(sample);
    }
  });

  it('produces url-safe characters only (no +, /, =)', () => {
    // Знаходимо вхід, що в стандартному base64 дав би +, / та padding
    const enc = toBase64Url(Buffer.from([0xff, 0xfe, 0xfd, 0xfc, 0xfb]));
    expect(enc).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(enc).not.toContain('+');
    expect(enc).not.toContain('/');
    expect(enc).not.toContain('=');
  });

  it('accepts Uint8Array (not just Buffer)', () => {
    const u8 = new Uint8Array([1, 2, 3, 4]);
    const enc = toBase64Url(u8);
    expect(fromBase64Url(enc).equals(Buffer.from(u8))).toBe(true);
  });

  it('rejects strings with non-base64url chars', () => {
    expect(() => fromBase64Url('***')).toThrow(/invalid base64url/);
    // @ts-expect-error: runtime guard test
    expect(() => fromBase64Url(123)).toThrow(/invalid base64url/);
  });

  it('handles all four padding lengths', () => {
    expect(fromBase64Url(toBase64Url(Buffer.from('a'))).toString()).toBe('a');
    expect(fromBase64Url(toBase64Url(Buffer.from('ab'))).toString()).toBe('ab');
    expect(fromBase64Url(toBase64Url(Buffer.from('abc'))).toString()).toBe('abc');
    expect(fromBase64Url(toBase64Url(Buffer.from('abcd'))).toString()).toBe('abcd');
  });

  it('accepts empty string', () => {
    expect(fromBase64Url('').length).toBe(0);
  });
});

describe('crypto/sha256', () => {
  it('produces stable hex digest', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('accepts Buffer and Uint8Array', () => {
    const ref = sha256Hex('abc');
    expect(sha256Hex(Buffer.from('abc'))).toBe(ref);
    expect(sha256Hex(new Uint8Array(Buffer.from('abc')))).toBe(ref);
  });
});

describe('crypto/hmac', () => {
  it('produces stable HMAC', () => {
    const a = hmacSha256('secret', 'msg');
    const b = hmacSha256('secret', 'msg');
    expect(safeEqual(a, b)).toBe(true);
  });

  it('different secrets → different HMAC', () => {
    expect(safeEqual(hmacSha256('s1', 'm'), hmacSha256('s2', 'm'))).toBe(false);
  });

  it('rejects empty / non-string secret', () => {
    expect(() => hmacSha256('', 'm')).toThrow(/non-empty string/);
    // @ts-expect-error: runtime guard test
    expect(() => hmacSha256(undefined, 'm')).toThrow(/non-empty string/);
  });
});

describe('crypto/safeEqual', () => {
  it('returns true on equal buffers', () => {
    expect(safeEqual(Buffer.from('abc'), Buffer.from('abc'))).toBe(true);
  });

  it('returns false on different content (same length)', () => {
    expect(safeEqual(Buffer.from('abc'), Buffer.from('abd'))).toBe(false);
  });

  it('returns false on different length without throwing', () => {
    expect(safeEqual(Buffer.from('abc'), Buffer.from('abcd'))).toBe(false);
  });
});
