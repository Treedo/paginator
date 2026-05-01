/**
 * Низькорівневі crypto-примітиви: base64url, sha256, HMAC-SHA256.
 *
 * Використовуємо тільки `node:crypto` — нуль runtime-залежностей.
 */

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';

/** Кодування Buffer → base64url (без `=`). */
export function toBase64Url(buf: Buffer | Uint8Array): string {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  return b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Декодування base64url → Buffer. Кидає, якщо вхід не схожий на base64url. */
export function fromBase64Url(input: string): Buffer {
  if (typeof input !== 'string' || !/^[A-Za-z0-9_-]*$/.test(input)) {
    throw new Error('paginatorika/core: invalid base64url input');
  }
  // padding до кратності 4
  const pad = input.length % 4;
  const padded = pad === 0 ? input : input + '='.repeat(4 - pad);
  const b64 = padded.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(b64, 'base64');
}

/** SHA-256 hex digest. */
export function sha256Hex(input: string | Buffer | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

/** HMAC-SHA256 → Buffer. */
export function hmacSha256(secret: string, message: string | Buffer | Uint8Array): Buffer {
  if (typeof secret !== 'string' || secret.length === 0) {
    throw new Error('paginatorika/core: HMAC secret must be a non-empty string');
  }
  return createHmac('sha256', secret).update(message).digest();
}

/** Constant-time порівняння двох Buffer-ів однакової довжини. */
export function safeEqual(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
