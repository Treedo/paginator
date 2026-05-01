/**
 * `usePaginatorika` — headless React-хук поверх `PaginatorikaClient`.
 *
 * Створює клієнт (один раз на `qid` + базові опції), підписується на його
 * стан через `useSyncExternalStore`, проксі-сетери, керує live-підпискою та
 * рахує "live banner" (кількість нових подій з моменту останнього перегляду).
 *
 * Не залежить від конкретної UI-бібліотеки таблиць — повертає `rows`,
 * прапорці завантаження/наявності сторінок, сетери та лічильник live-подій.
 *
 * @example
 * ```tsx
 * const { rows, isLoading, hasNext, fetchNext, setSort, liveBanner } =
 *   usePaginatorika({ qid: 'orders', columns: ['id','total'], live: true });
 * ```
 */

import { PaginatorikaClient, type PaginatorikaClientOptions } from '@paginatorika/client';
import type { FilterNode, LiveEvent, Row, SearchSpec, SortSpec } from '@paginatorika/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { usePaginatorikaContext } from './context.js';
import { useClientState } from './use-client-state.js';

export interface UsePaginatorikaOptions<R extends Row = Row> {
  /** id зареєстрованого SQL-запиту. */
  qid: string;
  /** Whitelist колонок для проєкції. */
  columns: string[];
  /** Початкові фільтри. */
  filters?: FilterNode;
  /** Початкове сортування. */
  sort?: SortSpec[];
  /** Початковий пошук. */
  search?: SearchSpec;
  /** Розмір сторінки. */
  pageSize?: number;
  /** Розмір LRU-кешу сторінок. Default: з провайдера або 50. */
  cacheSize?: number;
  /**
   * Якщо `true` — після кожного `setX(...)` автоматично перезавантажує першу
   * сторінку. Default: `true`.
   */
  autoFetchOnChange?: boolean;
  /**
   * Якщо `true` — підписатися на live-події через SSE та збирати
   * `liveBanner.count`. Default: `false`.
   */
  live?: boolean;
  /**
   * Колбек на live-події (викликається крім дефолтної обробки лічильника).
   */
  onLiveEvent?: (ev: LiveEvent) => void;
  /** Початкове `?ptk=...` зі store/URL — застосовується до першого fetch. */
  initialUrlState?: string;
  /**
   * Передоприсаний клієнт (для тестування). Якщо переданий — хук не створює
   * власного.
   */
  client?: PaginatorikaClient<R>;
}

export interface LiveBanner {
  /** Кількість live-подій з моменту останнього `reveal()` / `dismiss()`. */
  count: number;
  /** Скинути лічильник і перезавантажити першу сторінку. */
  reveal: () => void;
  /** Скинути лічильник без перезавантаження. */
  dismiss: () => void;
}

export interface UsePaginatorikaResult<R extends Row = Row> {
  /** Поточні рядки сторінки (порожній масив до першого fetch). */
  rows: R[];
  /** Завантажується перша сторінка (немає попередньої). */
  isLoading: boolean;
  /** Завантажується наступна сторінка (вже є попередня). */
  isFetchingNext: boolean;
  /** Завантажується попередня сторінка (вже є поточна). */
  isFetchingPrev: boolean;
  /** Чи є наступна сторінка. */
  hasNext: boolean;
  /** Чи є попередня сторінка. */
  hasPrev: boolean;
  /** Помилка останнього запиту, якщо була. */
  error: Error | null;
  /** Поточний shape (хеш стану списку). */
  shape: string;
  /** Серіалізувати поточний стан у `?ptk=...`. */
  toUrlState: (includeCursor?: boolean) => string;

  // Setters
  setFilters: (f: FilterNode | undefined) => void;
  setSort: (s: SortSpec[] | undefined) => void;
  setSearch: (s: SearchSpec | undefined) => void;
  setColumns: (c: string[]) => void;
  setPageSize: (n: number) => void;

  // Pagination
  refetch: () => Promise<void>;
  fetchNext: () => Promise<void>;
  fetchPrev: () => Promise<void>;

  /** Лічильник нових live-подій. */
  liveBanner: LiveBanner;

  /** Базовий клієнт (для просунутих сценаріїв та інтеграцій). */
  client: PaginatorikaClient<R>;
}

export function usePaginatorika<R extends Row = Row>(
  options: UsePaginatorikaOptions<R>,
): UsePaginatorikaResult<R> {
  const ctx = usePaginatorikaContext();

  // Тримаємо клієнта в ref, перестворюємо лише при зміні qid/endpoint.
  const clientRef = useRef<PaginatorikaClient<R> | null>(null);
  const clientKey = `${ctx.endpoint}::${options.qid}`;
  const lastKeyRef = useRef<string>('');

  if (options.client) {
    clientRef.current = options.client;
  } else if (lastKeyRef.current !== clientKey || !clientRef.current) {
    const init: PaginatorikaClientOptions = {
      endpoint: ctx.endpoint,
      qid: options.qid,
      columns: options.columns,
      pageSize: options.pageSize ?? ctx.defaultPageSize,
      cacheSize: options.cacheSize ?? ctx.defaultCacheSize,
      autoFetchOnChange: options.autoFetchOnChange ?? true,
    };
    if (options.filters !== undefined) init.filters = options.filters;
    if (options.sort !== undefined) init.sort = options.sort;
    if (options.search !== undefined) init.search = options.search;
    if (ctx.headers !== undefined) init.headers = ctx.headers;
    if (ctx.fetch !== undefined) init.fetch = ctx.fetch;
    if (ctx.eventSource !== undefined) init.eventSource = ctx.eventSource;
    if (ctx.reconnect !== undefined) init.reconnect = ctx.reconnect;
    clientRef.current = new PaginatorikaClient<R>(init);
    if (options.initialUrlState) {
      try {
        clientRef.current.applyUrlState(options.initialUrlState);
      } catch {
        /* ігноруємо побитий URL */
      }
    }
    lastKeyRef.current = clientKey;
  }

  const client = clientRef.current as PaginatorikaClient<R>;
  const state = useClientState<R>(client);

  // Відслідковуємо напрям останнього fetch, щоб коректно розрізняти
  // isFetchingNext та isFetchingPrev (ClientState зберігає лише прапор isFetching).
  const fetchDirectionRef = useRef<'reset' | 'next' | 'prev'>('reset');

  // Перша сторінка + підписка на помилки.
  const [error, setError] = useState<Error | null>(null);
  const firstFetchRef = useRef(false);
  useEffect(() => {
    const offErr = client.on('error', (e) => setError(e));
    if (!firstFetchRef.current) {
      firstFetchRef.current = true;
      fetchDirectionRef.current = 'reset';
      void client.fetchPage('reset').catch(() => undefined);
    }
    return () => {
      offErr();
    };
  }, [client]);

  // Live banner — лічильник подій з моменту останнього reveal/dismiss.
  const [liveCount, setLiveCount] = useState(0);
  const onLiveEventRef = useRef(options.onLiveEvent);
  onLiveEventRef.current = options.onLiveEvent;

  useEffect(() => {
    if (!options.live) return;
    const off = client.on('invalidate', (ev) => {
      onLiveEventRef.current?.(ev);
      // INSERT — нові записи; UPDATE/DELETE теж змінюють список → теж рахуємо.
      if (ev.type === 'invalidate') setLiveCount((c) => c + 1);
    });
    let stopSse: (() => void) | undefined;
    try {
      stopSse = client.subscribeLive();
    } catch {
      /* fallback: live недоступний */
    }
    return () => {
      off();
      stopSse?.();
    };
  }, [client, options.live]);

  // Setters — мемоізуємо.
  const setFilters = useCallback(
    (f: FilterNode | undefined) => {
      setError(null);
      client.setFilters(f);
    },
    [client],
  );
  const setSort = useCallback(
    (s: SortSpec[] | undefined) => {
      setError(null);
      client.setSort(s);
    },
    [client],
  );
  const setSearch = useCallback(
    (s: SearchSpec | undefined) => {
      setError(null);
      client.setSearch(s);
    },
    [client],
  );
  const setColumns = useCallback(
    (c: string[]) => {
      setError(null);
      client.setColumns(c);
    },
    [client],
  );
  const setPageSize = useCallback(
    (n: number) => {
      setError(null);
      client.setPageSize(n);
    },
    [client],
  );

  const refetch = useCallback(async () => {
    setError(null);
    setLiveCount(0);
    fetchDirectionRef.current = 'reset';
    await client.fetchPage('reset').catch(() => undefined);
  }, [client]);
  const fetchNext = useCallback(async () => {
    setError(null);
    fetchDirectionRef.current = 'next';
    await client.fetchNext().catch(() => undefined);
  }, [client]);
  const fetchPrev = useCallback(async () => {
    setError(null);
    fetchDirectionRef.current = 'prev';
    await client.fetchPrev().catch(() => undefined);
  }, [client]);

  const liveBanner: LiveBanner = useMemo(
    () => ({
      count: liveCount,
      reveal: () => {
        setLiveCount(0);
        void client.fetchPage('reset').catch(() => undefined);
      },
      dismiss: () => setLiveCount(0),
    }),
    [client, liveCount],
  );

  const rows = (state.page?.rows ?? []) as R[];
  const hasPage = state.page !== undefined;
  const isLoading = state.isFetching && !hasPage;
  const isFetchingNext =
    state.isFetching && hasPage && fetchDirectionRef.current === 'next';
  const isFetchingPrev =
    state.isFetching && hasPage && fetchDirectionRef.current === 'prev';

  const toUrlState = useCallback(
    (includeCursor = false) => client.toUrlState(includeCursor),
    [client],
  );

  return {
    rows,
    isLoading,
    isFetchingNext,
    isFetchingPrev,
    hasNext: state.page?.hasNext ?? false,
    hasPrev: state.page?.hasPrev ?? false,
    error,
    shape: state.shape,
    toUrlState,
    setFilters,
    setSort,
    setSearch,
    setColumns,
    setPageSize,
    refetch,
    fetchNext,
    fetchPrev,
    liveBanner,
    client,
  };
}
