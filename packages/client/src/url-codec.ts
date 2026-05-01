/**
 * URL state codec — серіалізує/десеріалізує користувацький стан списку у
 * компактний рядок для query-параметра (`?ptk=...`).
 *
 * Формат: `base64url(JSON.stringify(state))`.
 *
 * Кодек браузер-сумісний: використовує `btoa`/`atob` через `TextEncoder`.
 */

import type { FilterNode, SearchSpec, SortSpec } from '@paginatorika/core';

/** Те, що клієнт зберігає у URL. Поля відсутні при дефолтних значеннях. */
export interface UrlState {
  filters?: FilterNode;
  sort?: SortSpec[];
  search?: SearchSpec;
  columns?: string[];
  pageSize?: number;
  cursor?: string;
}

/** Default назва query-параметра. */
export const URL_PARAM = 'ptk';

function utf8ToBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i] as number);
  }
  // btoa існує і в Node 18+, і в браузерах
  const b64 = btoa(bin);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(input: string): string {
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Закодувати стан → рядок для `?ptk=`. */
export function encodeUrlState(state: UrlState): string {
  // викидаємо undefined, аби рядок був мінімальним
  const compact: Record<string, unknown> = {};
  if (state.filters !== undefined) compact.f = state.filters;
  if (state.sort !== undefined && state.sort.length > 0) compact.s = state.sort;
  if (state.search !== undefined) compact.q = state.search;
  if (state.columns !== undefined) compact.c = state.columns;
  if (state.pageSize !== undefined) compact.ps = state.pageSize;
  if (state.cursor !== undefined) compact.cur = state.cursor;
  return utf8ToBase64Url(JSON.stringify(compact));
}

/** Декодувати рядок з `?ptk=` назад у стан. Кидає на невалідному вводі. */
export function decodeUrlState(encoded: string): UrlState {
  if (!encoded) return {};
  const json = base64UrlToUtf8(encoded);
  const raw = JSON.parse(json) as Record<string, unknown>;
  const out: UrlState = {};
  if (raw.f !== undefined) out.filters = raw.f as FilterNode;
  if (raw.s !== undefined) out.sort = raw.s as SortSpec[];
  if (raw.q !== undefined) out.search = raw.q as SearchSpec;
  if (raw.c !== undefined) out.columns = raw.c as string[];
  if (raw.ps !== undefined) out.pageSize = raw.ps as number;
  if (raw.cur !== undefined) out.cursor = raw.cur as string;
  return out;
}

/** Безпечна версія `decodeUrlState` — повертає `null` при помилці. */
export function tryDecodeUrlState(encoded: string | null | undefined): UrlState | null {
  if (!encoded) return null;
  try {
    return decodeUrlState(encoded);
  } catch {
    return null;
  }
}
