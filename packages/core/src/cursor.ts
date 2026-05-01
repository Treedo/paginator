/**
 * Cursor codec.
 *
 * Формат: `<base64url(JSON payload)>.<base64url(HMAC-SHA256(payload))>`
 *
 * - JSON компактний (без пробілів).
 * - HMAC рахується по сирому base64url-сегменту payload (а не по його байтах) —
 *   це дозволяє верифікувати підпис без повторної серіалізації JSON.
 * - Підпис обов'язковий і перевіряється constant-time.
 */

import { Buffer } from 'node:buffer';
import {
  fromBase64Url,
  hmacSha256,
  safeEqual,
  toBase64Url,
} from './crypto.js';
import type { CursorPayload } from './types.js';

/** Базовий клас помилок cursor-codec. */
export class CursorError extends Error {
  override readonly name = 'CursorError';
  constructor(
    message: string,
    public readonly code:
      | 'INVALID_FORMAT'
      | 'INVALID_PAYLOAD'
      | 'INVALID_SIGNATURE'
      | 'INVALID_INPUT',
  ) {
    super(message);
  }
}

/** Перевірка структури payload-у (мінімальна — тонке валідування буде на рівні engine). */
function assertPayloadShape(payload: unknown): asserts payload is CursorPayload {
  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload) ||
    typeof (payload as CursorPayload).qid !== 'string' ||
    typeof (payload as CursorPayload).shape !== 'string' ||
    !Array.isArray((payload as CursorPayload).anchor) ||
    ((payload as CursorPayload).dir !== 'next' &&
      (payload as CursorPayload).dir !== 'prev') ||
    typeof (payload as CursorPayload).iat !== 'number' ||
    !Number.isFinite((payload as CursorPayload).iat)
  ) {
    throw new CursorError('cursor payload has invalid shape', 'INVALID_PAYLOAD');
  }
}

/** Закодувати + підписати курсор. */
export function encodeCursor(payload: CursorPayload, secret: string): string {
  assertPayloadShape(payload);
  const json = JSON.stringify(payload);
  const body = toBase64Url(Buffer.from(json, 'utf8'));
  const sig = toBase64Url(hmacSha256(secret, body));
  return `${body}.${sig}`;
}

/**
 * Розкодувати + перевірити підпис.
 * Кидає `CursorError` якщо формат, payload або підпис невалідні.
 */
export function decodeCursor(token: string, secret: string): CursorPayload {
  if (typeof token !== 'string' || token.length === 0) {
    throw new CursorError('cursor must be a non-empty string', 'INVALID_INPUT');
  }
  const dot = token.indexOf('.');
  if (dot < 1 || dot === token.length - 1 || token.indexOf('.', dot + 1) !== -1) {
    throw new CursorError('cursor must have format "<body>.<sig>"', 'INVALID_FORMAT');
  }
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);

  let providedSig: Buffer;
  try {
    providedSig = fromBase64Url(sig);
  } catch {
    throw new CursorError('cursor signature is not valid base64url', 'INVALID_FORMAT');
  }

  const expectedSig = hmacSha256(secret, body);
  if (!safeEqual(providedSig, expectedSig)) {
    throw new CursorError('cursor signature mismatch', 'INVALID_SIGNATURE');
  }

  let bodyBytes: Buffer;
  try {
    bodyBytes = fromBase64Url(body);
  } catch {
    throw new CursorError('cursor body is not valid base64url', 'INVALID_FORMAT');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyBytes.toString('utf8'));
  } catch {
    throw new CursorError('cursor body is not valid JSON', 'INVALID_PAYLOAD');
  }

  assertPayloadShape(parsed);
  return parsed;
}

/**
 * Верифікація без помилок — повертає `null` замість throw.
 * Зручно для адаптерів, які трактують будь-яку проблему як «перша сторінка».
 */
export function tryDecodeCursor(token: string, secret: string): CursorPayload | null {
  try {
    return decodeCursor(token, secret);
  } catch {
    return null;
  }
}
