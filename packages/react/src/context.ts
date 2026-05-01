/**
 * React-контекст для глобальної конфігурації Paginatorika.
 *
 * Зберігає `endpoint`, опції автентифікації (headers), `fetch` / `EventSource`
 * factory, дефолтний `pageSize` та `cacheSize`. Споживається `usePaginatorika()`.
 */

import type { EventSourceFactory, FetchLike, ReconnectOptions } from '@paginatorika/client';
import { createContext, useContext } from 'react';

export interface PaginatorikaContextValue {
  /** Базовий ендпоінт сервера, напр. `/api/ptk`. */
  endpoint: string;
  /** Headers для page-запитів (статичні або асинхронні). */
  headers?:
    | Record<string, string>
    | (() => Record<string, string> | Promise<Record<string, string>>);
  /** Ін'єктований fetch (тести / Node). */
  fetch?: FetchLike;
  /** Фабрика EventSource (потрібна для live в Node-середовищі). */
  eventSource?: EventSourceFactory;
  /** Дефолтний pageSize для нових клієнтів. */
  defaultPageSize?: number;
  /** Дефолтний LRU-кеш сторінок. */
  defaultCacheSize?: number;
  /** Параметри SSE backoff. */
  reconnect?: ReconnectOptions;
}

export const PaginatorikaContext = createContext<PaginatorikaContextValue | null>(null);

export function usePaginatorikaContext(): PaginatorikaContextValue {
  const ctx = useContext(PaginatorikaContext);
  if (!ctx) {
    throw new Error('usePaginatorika: <PaginatorikaProvider> is missing in the React tree');
  }
  return ctx;
}
