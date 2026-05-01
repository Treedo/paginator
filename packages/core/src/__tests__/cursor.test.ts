import { Buffer } from 'node:buffer';
import { describe, expect, it } from 'vitest';
import { hmacSha256, toBase64Url } from '../crypto.js';
import { CursorError, decodeCursor, encodeCursor, tryDecodeCursor } from '../cursor.js';
import type { CursorPayload } from '../types.js';

const SECRET = 'test-secret-do-not-use';

const payload: CursorPayload = {
  qid: 'orders.full',
  shape: 'abc1234567890def',
  anchor: ['2026-05-01T00:00:00Z', 42],
  dir: 'next',
  iat: 1735689600,
};

describe('cursor/encode+decode', () => {
  it('roundtrips a valid payload', () => {
    const token = encodeCursor(payload, SECRET);
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    const decoded = decodeCursor(token, SECRET);
    expect(decoded).toEqual(payload);
  });

  it('produces deterministic output for the same input', () => {
    expect(encodeCursor(payload, SECRET)).toBe(encodeCursor(payload, SECRET));
  });

  it('different secrets produce different signatures', () => {
    const a = encodeCursor(payload, 'secret-a');
    const b = encodeCursor(payload, 'secret-b');
    expect(a.split('.')[0]).toBe(b.split('.')[0]);
    expect(a.split('.')[1]).not.toBe(b.split('.')[1]);
  });

  it('supports both directions', () => {
    const fwd = encodeCursor({ ...payload, dir: 'next' }, SECRET);
    const back = encodeCursor({ ...payload, dir: 'prev' }, SECRET);
    expect(decodeCursor(fwd, SECRET).dir).toBe('next');
    expect(decodeCursor(back, SECRET).dir).toBe('prev');
  });

  it('supports empty anchor (very first page) and various scalar types', () => {
    const variants: CursorPayload[] = [
      { ...payload, anchor: [] },
      { ...payload, anchor: [null, true, false, 0, -1, 1.5, ''] },
    ];
    for (const v of variants) {
      expect(decodeCursor(encodeCursor(v, SECRET), SECRET)).toEqual(v);
    }
  });
});

describe('cursor/encode validation', () => {
  it('rejects payload missing fields', () => {
    // @ts-expect-error: missing fields
    expect(() => encodeCursor({ qid: 'q' }, SECRET)).toThrow(CursorError);
  });

  it('rejects non-object payload', () => {
    // @ts-expect-error
    expect(() => encodeCursor(null, SECRET)).toThrow(CursorError);
    // @ts-expect-error
    expect(() => encodeCursor([], SECRET)).toThrow(CursorError);
  });

  it('rejects non-finite iat', () => {
    expect(() => encodeCursor({ ...payload, iat: Number.NaN }, SECRET)).toThrow(CursorError);
  });

  it('rejects invalid dir', () => {
    // @ts-expect-error
    expect(() => encodeCursor({ ...payload, dir: 'sideways' }, SECRET)).toThrow(CursorError);
  });
});

describe('cursor/decode failures', () => {
  it('rejects empty input', () => {
    expect(() => decodeCursor('', SECRET)).toThrow(/non-empty/);
    // @ts-expect-error
    expect(() => decodeCursor(undefined, SECRET)).toThrow(/non-empty/);
  });

  it('rejects missing dot', () => {
    expect(() => decodeCursor('nodothere', SECRET)).toThrow(/format/);
  });

  it('rejects more than one dot', () => {
    expect(() => decodeCursor('a.b.c', SECRET)).toThrow(/format/);
  });

  it('rejects empty body or sig', () => {
    expect(() => decodeCursor('.sig', SECRET)).toThrow(/format/);
    expect(() => decodeCursor('body.', SECRET)).toThrow(/format/);
  });

  it('rejects non-base64url signature', () => {
    expect(() => decodeCursor('body.***', SECRET)).toThrow(/signature is not valid base64url/);
  });

  it('rejects tampered signature', () => {
    const t = encodeCursor(payload, SECRET);
    const dot = t.indexOf('.');
    const body = t.slice(0, dot);
    const sig = t.slice(dot + 1);
    const lastChar = sig.slice(-1);
    const tampered = `${body}.${sig.slice(0, -1)}${lastChar === 'A' ? 'B' : 'A'}`;
    expect(() => decodeCursor(tampered, SECRET)).toThrow(/signature mismatch/);
  });

  it('rejects wrong secret', () => {
    const t = encodeCursor(payload, SECRET);
    expect(() => decodeCursor(t, 'wrong-secret')).toThrow(/signature mismatch/);
  });

  it('rejects body that is correctly signed but not valid base64url', () => {
    // Defensive path: signature ok, but body bytes are not decodable.
    const fakeBody = '!!!';
    const sig = toBase64Url(hmacSha256(SECRET, fakeBody));
    expect(() => decodeCursor(`${fakeBody}.${sig}`, SECRET)).toThrow(/body is not valid base64url/);
  });

  it('rejects body that is not valid JSON', () => {
    // Кодуємо «not json» байти, рахуємо підпис правильно — отримуємо INVALID_PAYLOAD.
    const body = toBase64Url(Buffer.from('not-json'));
    const sig = toBase64Url(hmacSha256(SECRET, body));
    expect(() => decodeCursor(`${body}.${sig}`, SECRET)).toThrow(/JSON|shape/);
  });

  it('rejects body that is JSON but wrong shape', () => {
    const body = toBase64Url(Buffer.from(JSON.stringify({ foo: 'bar' })));
    const sig = toBase64Url(hmacSha256(SECRET, body));
    expect(() => decodeCursor(`${body}.${sig}`, SECRET)).toThrow(/shape/);
  });
});

describe('cursor/tryDecodeCursor', () => {
  it('returns payload on success', () => {
    const t = encodeCursor(payload, SECRET);
    expect(tryDecodeCursor(t, SECRET)).toEqual(payload);
  });

  it('returns null on any failure', () => {
    expect(tryDecodeCursor('garbage', SECRET)).toBeNull();
    expect(tryDecodeCursor(encodeCursor(payload, SECRET), 'wrong')).toBeNull();
  });
});

describe('CursorError', () => {
  it('exposes code and name', () => {
    expect.assertions(3);
    try {
      decodeCursor('nodot', SECRET);
    } catch (e) {
      expect(e).toBeInstanceOf(CursorError);
      expect((e as CursorError).code).toBe('INVALID_FORMAT');
      expect((e as CursorError).name).toBe('CursorError');
    }
  });
});
