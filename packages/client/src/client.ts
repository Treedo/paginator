/**
 * `PaginatorikaClient` — фреймворк-агностик ядро клієнта.
 *
 * Тримає поточний стан списку (filters/sort/search/columns/pageSize), кеш
 * сторінок (LRU за курсором), in-flight `AbortController`, і опціональну
 * SSE-підписку.
 *
 * Інтеграційні фреймворки (`@paginatorika/react`, ...) обгортають цей клас.
 */

import {
  computeShape,
  type CursorDirection,
  type FilterNode,
  type LiveEvent,
  type PageRequest,
  type PageResponse,
  type Row,
  type SearchSpec,
  type SortSpec,
} from '@paginatorika/core';

import { Emitter } from './emitter.js';
import { LruCache } from './lru.js';
import {
  type EventSourceFactory,
  type ReconnectOptions,
  SseSubscriber,
} from './sse.js';
import {
  decodeUrlState,
  encodeUrlState,
  tryDecodeUrlState,
  URL_PARAM,
  type UrlState,
} from './url-codec.js';

export type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<{
  ok: boolean;
  status: number;
  statusText: string;
  json(): Promise<unknown>;
  text(): Promise<string>;
}>;

export interface PaginatorikaClientOptions {
  /** Базовий ендпоінт сервера (без хвостового слешу). Напр. `'/api/ptk'`. */
  endpoint: string;
  /** id зареєстрованого SQL-запиту. */
  qid: string;
  /** Whitelist колонок для проєкції. */
  columns: string[];
  pageSize?: number;
  filters?: FilterNode;
  sort?: SortSpec[];
  search?: SearchSpec;
  /** Розмір LRU-кешу сторінок. Default: 50. */
  cacheSize?: number;
  /** Auto-fetch першої сторінки після кожного `setX(...)`. Default: false. */
  autoFetchOnChange?: boolean;
  /** Ін'єктований fetch (для тестів / Node < 18). Default: глобальний `fetch`. */
  fetch?: FetchLike;
  /** Фабрика `EventSource` (обов'язково для live в Node). */
  eventSource?: EventSourceFactory;
  /** Headers для page-запитів. Може бути синхронною або асинхронною. */
  headers?:
    | Record<string, string>
    | (() => Record<string, string> | Promise<Record<string, string>>);
  /** Параметри backoff для SSE. */
  reconnect?: ReconnectOptions;
}

/** Внутрішній знімок стану. */
export interface ClientState<R extends Row = Row> {
  qid: string;
  columns: string[];
  pageSize: number;
  filters?: FilterNode;
  sort?: SortSpec[];
  search?: SearchSpec;
  /** Локально обчислений shape — детектить рассинхрон з сервером. */
  shape: string;
  /** Поточна (остання успішно завантажена) сторінка. */
  page?: PageResponse<R>;
  /** Курсор, з яким завантажена `page` (undefined = перша сторінка). */
  pageCursor?: string;
  isFetching: boolean;
}

export interface ClientEvents<R extends Row = Row> extends Record<string, unknown> {
  change: ClientState<R>;
  invalidate: LiveEvent;
  error: Error;
}

const FIRST_PAGE_KEY = '__first__';

export class PaginatorikaClient<R extends Row = Row> {
  private readonly emitter = new Emitter<ClientEvents<R>>();
  private readonly cache: LruCache<string, PageResponse<R>>;
  private inflight: AbortController | null = null;
  private sse: SseSubscriber | null = null;

  private columns: string[];
  private pageSize: number;
  private filters: FilterNode | undefined;
  private sort: SortSpec[] | undefined;
  private search: SearchSpec | undefined;
  private shape: string;

  private currentPage: PageResponse<R> | undefined;
  private currentPageCursor: string | undefined;
  private fetching = false;

  constructor(private readonly opts: PaginatorikaClientOptions) {
    this.columns = [...opts.columns];
    this.pageSize = opts.pageSize ?? 50;
    this.filters = opts.filters;
    this.sort = opts.sort ? [...opts.sort] : undefined;
    this.search = opts.search;
    this.shape = this.computeShape();
    this.cache = new LruCache<string, PageResponse<R>>(opts.cacheSize ?? 50);
  }

  // ── Public state ─────────────────────────────────────────────────────────

  get state(): ClientState<R> {
    return {
      qid: this.opts.qid,
      columns: [...this.columns],
      pageSize: this.pageSize,
      filters: this.filters,
      sort: this.sort ? [...this.sort] : undefined,
      search: this.search,
      shape: this.shape,
      page: this.currentPage,
      pageCursor: this.currentPageCursor,
      isFetching: this.fetching,
    };
  }

  on<K extends keyof ClientEvents<R>>(
    event: K,
    fn: (payload: ClientEvents<R>[K]) => void,
  ): () => void {
    return this.emitter.on(event, fn);
  }

  off<K extends keyof ClientEvents<R>>(
    event: K,
    fn: (payload: ClientEvents<R>[K]) => void,
  ): void {
    this.emitter.off(event, fn);
  }

  // ── State setters ────────────────────────────────────────────────────────

  setFilters(filters: FilterNode | undefined): void {
    this.filters = filters;
    this.onShapeChanged();
  }

  setSort(sort: SortSpec[] | undefined): void {
    this.sort = sort ? [...sort] : undefined;
    this.onShapeChanged();
  }

  setSearch(search: SearchSpec | undefined): void {
    this.search = search;
    this.onShapeChanged();
  }

  setColumns(columns: string[]): void {
    this.columns = [...columns];
    this.onShapeChanged();
  }

  setPageSize(pageSize: number): void {
    if (!Number.isInteger(pageSize) || pageSize < 1) {
      throw new Error('setPageSize: pageSize must be positive integer');
    }
    this.pageSize = pageSize;
    // pageSize не входить у shape, але впливає на сторінку — теж інвалідуємо кеш
    this.cache.clear();
    this.abortInflight();
    this.emitChange();
    if (this.opts.autoFetchOnChange) void this.fetchPage('reset').catch(noop);
  }

  /** Застосувати стан з URL (`?ptk=...` або сам base64url). */
  applyUrlState(input: string | UrlState | URL): void {
    let st: UrlState | null;
    if (typeof input === 'string') {
      // допускаємо як «сирий» base64url, так і повний URL
      if (input.includes('?') || input.startsWith('http')) {
        try {
          const url = new URL(input, 'http://_');
          const raw = url.searchParams.get(URL_PARAM);
          st = tryDecodeUrlState(raw);
        } catch {
          st = tryDecodeUrlState(input);
        }
      } else {
        st = tryDecodeUrlState(input);
      }
    } else if (input instanceof URL) {
      st = tryDecodeUrlState(input.searchParams.get(URL_PARAM));
    } else {
      st = input;
    }
    if (!st) return;
    if (st.columns !== undefined) this.columns = [...st.columns];
    if (st.filters !== undefined) this.filters = st.filters;
    if (st.sort !== undefined) this.sort = [...st.sort];
    if (st.search !== undefined) this.search = st.search;
    if (st.pageSize !== undefined) this.pageSize = st.pageSize;
    this.shape = this.computeShape();
    this.cache.clear();
    this.currentPage = undefined;
    this.currentPageCursor = st.cursor;
    this.abortInflight();
    this.emitChange();
  }

  /** Серіалізувати поточний стан у base64url-рядок для `?ptk=`. */
  toUrlState(includeCursor = false): string {
    const st: UrlState = {
      columns: [...this.columns],
      pageSize: this.pageSize,
    };
    if (this.filters !== undefined) st.filters = this.filters;
    if (this.sort !== undefined && this.sort.length > 0) st.sort = [...this.sort];
    if (this.search !== undefined) st.search = this.search;
    if (includeCursor && this.currentPageCursor !== undefined) {
      st.cursor = this.currentPageCursor;
    }
    return encodeUrlState(st);
  }

  // ── Pagination ───────────────────────────────────────────────────────────

  /**
   * Завантажити сторінку. `direction = 'reset'` — перша сторінка (без курсора).
   * Якщо результат уже в кеші (за ключем cursor / `__first__`) — повертається
   * миттєво.
   */
  async fetchPage(
    direction: CursorDirection | 'reset' = 'reset',
    cursor?: string,
  ): Promise<PageResponse<R>> {
    let cacheKey: string;
    let effectiveCursor: string | undefined;
    if (direction === 'reset' || cursor === undefined) {
      effectiveCursor = direction === 'reset' ? undefined : cursor;
      cacheKey = effectiveCursor ?? FIRST_PAGE_KEY;
    } else {
      effectiveCursor = cursor;
      cacheKey = cursor;
    }

    const cached = this.cache.get(cacheKey);
    if (cached) {
      this.currentPage = cached;
      this.currentPageCursor = effectiveCursor;
      this.emitChange();
      return cached;
    }

    this.abortInflight();
    const ctrl = new AbortController();
    this.inflight = ctrl;
    this.fetching = true;
    this.emitChange();

    const body: PageRequest = {
      qid: this.opts.qid,
      pageSize: this.pageSize,
      columns: [...this.columns],
    };
    if (effectiveCursor !== undefined) body.cursor = effectiveCursor;
    if (this.filters !== undefined) body.filters = this.filters;
    if (this.sort !== undefined && this.sort.length > 0) body.sort = [...this.sort];
    if (this.search !== undefined) body.search = this.search;

    const fetchFn = this.opts.fetch ?? (globalThis.fetch as unknown as FetchLike);
    if (!fetchFn) {
      const err = new Error('fetch is not available; pass `fetch` option');
      this.fetching = false;
      this.inflight = null;
      this.emitter.emit('error', err);
      throw err;
    }

    let headers: Record<string, string> = { 'content-type': 'application/json' };
    if (this.opts.headers) {
      const h =
        typeof this.opts.headers === 'function'
          ? await this.opts.headers()
          : this.opts.headers;
      headers = { ...headers, ...h };
    }

    try {
      const res = await fetchFn(`${this.opts.endpoint}/page`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        const txt = await safeReadText(res);
        throw new Error(
          `paginatorika: page request failed ${res.status} ${res.statusText} ${txt}`,
        );
      }
      const page = (await res.json()) as PageResponse<R>;
      // Якщо ми все ще актуальний controller — комітимо результат
      if (this.inflight === ctrl) {
        this.cache.set(cacheKey, page);
        this.currentPage = page;
        this.currentPageCursor = effectiveCursor;
        this.fetching = false;
        this.inflight = null;
        this.emitChange();
      }
      return page;
    } catch (err) {
      if (this.inflight === ctrl) {
        this.fetching = false;
        this.inflight = null;
      }
      // AbortError — не помилка для споживача, просто скасування
      const isAbort =
        err instanceof Error &&
        (err.name === 'AbortError' || /aborted/i.test(err.message));
      if (!isAbort) {
        this.emitter.emit('error', err instanceof Error ? err : new Error(String(err)));
      }
      // Завжди повідомляємо про зміну `isFetching`
      this.emitChange();
      throw err;
    }
  }

  /** Завантажити наступну сторінку відносно поточної. */
  async fetchNext(): Promise<PageResponse<R> | null> {
    const next = this.currentPage?.cursors.next;
    if (!next) return null;
    return this.fetchPage('next', next);
  }

  /** Завантажити попередню сторінку відносно поточної. */
  async fetchPrev(): Promise<PageResponse<R> | null> {
    const prev = this.currentPage?.cursors.prev;
    if (!prev) return null;
    return this.fetchPage('prev', prev);
  }

  /** Скасувати in-flight запит, якщо є. */
  abortInflight(): void {
    if (this.inflight) {
      this.inflight.abort();
      this.inflight = null;
      this.fetching = false;
    }
  }

  // ── Live ─────────────────────────────────────────────────────────────────

  /**
   * Підписатися на live-події. Повертає функцію відписки. За замовчуванням
   * використовує глобальний `EventSource`; для Node — передай `eventSource`
   * у опції клієнта.
   */
  subscribeLive(): () => void {
    this.unsubscribeLive();
    const factory =
      this.opts.eventSource ??
      (typeof globalThis !== 'undefined' &&
      typeof (globalThis as { EventSource?: unknown }).EventSource === 'function'
        ? (url: string) =>
            new (globalThis as { EventSource: new (u: string) => unknown }).EventSource(
              url,
            ) as never
        : undefined);
    if (!factory) {
      const err = new Error(
        'EventSource is not available; pass `eventSource` factory in options',
      );
      this.emitter.emit('error', err);
      throw err;
    }
    const url = `${this.opts.endpoint}/live?qid=${encodeURIComponent(this.opts.qid)}`;
    this.sse = new SseSubscriber({
      url,
      factory,
      reconnect: this.opts.reconnect,
      onEvent: (ev) => this.handleLiveEvent(ev),
      onError: (err) => this.emitter.emit('error', err),
    });
    this.sse.start();
    return () => this.unsubscribeLive();
  }

  unsubscribeLive(): void {
    if (this.sse) {
      this.sse.close();
      this.sse = null;
    }
  }

  private handleLiveEvent(ev: LiveEvent): void {
    if (ev.qid !== this.opts.qid) return;
    if (ev.type === 'shape-stale') {
      // повна інвалідація: shape у нас не змінився, але серверу тригернуло DDL/etc
      this.cache.clear();
    }
    this.emitter.emit('invalidate', ev);
  }

  // ── Internals ────────────────────────────────────────────────────────────

  private onShapeChanged(): void {
    const next = this.computeShape();
    if (next === this.shape) {
      // навіть якщо shape не змінився (нп. setColumns на ту саму проєкцію) —
      // все одно дамо `change`
      this.emitChange();
      return;
    }
    this.shape = next;
    this.cache.clear();
    this.currentPage = undefined;
    this.currentPageCursor = undefined;
    this.abortInflight();
    this.emitChange();
    if (this.opts.autoFetchOnChange) {
      void this.fetchPage('reset').catch(noop);
    }
  }

  private computeShape(): string {
    return computeShape({
      columns: this.columns,
      filters: this.filters,
      sort: this.sort,
      search: this.search,
    });
  }

  private emitChange(): void {
    this.emitter.emit('change', this.state);
  }
}

function noop(): void {
  /* swallow */
}

async function safeReadText(res: { text(): Promise<string> }): Promise<string> {
  try {
    return await res.text();
  } catch {
    return '';
  }
}

// re-exports для зручності
export { decodeUrlState, encodeUrlState, tryDecodeUrlState, URL_PARAM } from './url-codec.js';
export type { UrlState } from './url-codec.js';
export { LruCache } from './lru.js';
export { Emitter } from './emitter.js';
export { SseSubscriber } from './sse.js';
export type {
  EventSourceFactory,
  EventSourceLike,
  ReconnectOptions,
  SseSubscriberOptions,
} from './sse.js';
