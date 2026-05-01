import { describe, expect, it, vi } from 'vitest';
import type { PageResponse } from '@paginatorika/core';
import { PaginatorikaClient, type FetchLike } from '../client.js';
import type { EventSourceLike } from '../sse.js';

interface FakeResponse {
  ok: boolean;
  status: number;
  statusText: string;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
}

function jsonRes(body: unknown, status = 200): FakeResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: 'OK',
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

function makePage(overrides: Partial<PageResponse> = {}): PageResponse {
  return {
    rows: [{ id: 1 }],
    cursors: { next: 'NEXT.SIG', prev: undefined },
    hasNext: true,
    hasPrev: false,
    shape: 'shape-from-server',
    serverTime: new Date().toISOString(),
    ...overrides,
  };
}

class MockEventSource implements EventSourceLike {
  static instances: MockEventSource[] = [];
  readyState = 0;
  onerror: ((ev: unknown) => void) | null = null;
  onopen: ((ev: unknown) => void) | null = null;
  private listeners: Record<string, Array<(ev: { data: string }) => void>> = {};
  closed = false;
  constructor(public url: string) {
    MockEventSource.instances.push(this);
  }
  close(): void {
    this.closed = true;
  }
  addEventListener(type: string, listener: (ev: { data: string }) => void): void {
    (this.listeners[type] ??= []).push(listener);
  }
  emit(type: string, data: unknown): void {
    for (const fn of this.listeners[type] ?? []) fn({ data: JSON.stringify(data) });
  }
}

describe('PaginatorikaClient — fetchPage', () => {
  it('робить POST /page з тілом і обчисленим shape', async () => {
    const fetchMock = vi.fn(async () => jsonRes(makePage())) as unknown as FetchLike;
    const c = new PaginatorikaClient({
      endpoint: '/api/ptk',
      qid: 'orders.full',
      columns: ['id', 'created_at'],
      sort: [{ col: 'created_at', dir: 'desc' }],
      pageSize: 25,
      fetch: fetchMock,
    });
    const initialShape = c.state.shape;
    expect(initialShape).toMatch(/^[0-9a-f]{16}$/);

    await c.fetchPage('reset');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = (fetchMock as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]!;
    expect(call[0]).toBe('/api/ptk/page');
    const init = call[1] as { method: string; body: string; headers: Record<string, string> };
    expect(init.method).toBe('POST');
    expect(init.headers['content-type']).toBe('application/json');
    const body = JSON.parse(init.body);
    expect(body.qid).toBe('orders.full');
    expect(body.pageSize).toBe(25);
    expect(body.columns).toEqual(['id', 'created_at']);
    expect(body.sort).toEqual([{ col: 'created_at', dir: 'desc' }]);
    expect(body.cursor).toBeUndefined();
  });

  it('кешує сторінку за курсором; повторний fetch не йде в мережу', async () => {
    const fetchMock = vi.fn(async () => jsonRes(makePage()));
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: fetchMock as unknown as FetchLike,
    });
    await c.fetchPage('reset');
    await c.fetchPage('reset');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await c.fetchPage('next', 'CUR1');
    await c.fetchPage('next', 'CUR1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('fetchNext / fetchPrev використовують курсори з відповіді', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonRes(makePage({ cursors: { next: 'NX', prev: 'PV' } })))
      .mockResolvedValueOnce(jsonRes(makePage({ cursors: { next: undefined, prev: 'P2' } })))
      .mockResolvedValueOnce(jsonRes(makePage()));
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: fetchMock as unknown as FetchLike,
    });
    await c.fetchPage('reset');
    expect(await c.fetchNext()).not.toBeNull();
    const body = JSON.parse(
      (fetchMock.mock.calls[1]![1] as { body: string }).body,
    );
    expect(body.cursor).toBe('NX');
    expect(await c.fetchNext()).toBeNull();
    expect(await c.fetchPrev()).not.toBeNull();
  });

  it('кидає та emит-ить error на 4xx/5xx', async () => {
    const fetchMock = vi.fn(async () => jsonRes({ error: 'bad' }, 400));
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: fetchMock as unknown as FetchLike,
    });
    const errs: Error[] = [];
    c.on('error', (e) => errs.push(e));
    await expect(c.fetchPage('reset')).rejects.toThrow(/page request failed/);
    expect(errs).toHaveLength(1);
  });

  it('абортить попередній in-flight при повторному виклику', async () => {
    let firstSignal: AbortSignal | undefined;
    const fetchMock = vi.fn((_url: string, init?: { signal?: AbortSignal }) => {
      const sig = init?.signal!;
      if (!firstSignal) firstSignal = sig;
      return new Promise<FakeResponse>((resolve, reject) => {
        sig.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
        // другий виклик резолвить одразу
        if (firstSignal !== sig) resolve(jsonRes(makePage()));
      });
    });
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: fetchMock as unknown as FetchLike,
    });
    const errs: Error[] = [];
    c.on('error', (e) => errs.push(e));
    const p1 = c.fetchPage('reset').catch(() => null);
    const p2 = c.fetchPage('next', 'C').catch(() => null);
    await Promise.all([p1, p2]);
    expect(firstSignal?.aborted).toBe(true);
    // AbortError не повинен світитись як error
    expect(errs).toHaveLength(0);
  });

  it('кидає коли немає глобального fetch і нема опції', async () => {
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: undefined as unknown as FetchLike,
    });
    // глобальний fetch у Node 18+ є — для коректного тесту тимчасово приховаємо
    const original = (globalThis as { fetch?: unknown }).fetch;
    (globalThis as { fetch?: unknown }).fetch = undefined;
    try {
      await expect(c.fetchPage('reset')).rejects.toThrow(/fetch/);
    } finally {
      (globalThis as { fetch?: unknown }).fetch = original;
    }
  });
});

describe('PaginatorikaClient — state setters', () => {
  it('setFilters міняє shape і чистить кеш', async () => {
    const fetchMock = vi.fn(async () => jsonRes(makePage()));
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: fetchMock as unknown as FetchLike,
    });
    const before = c.state.shape;
    await c.fetchPage('reset');
    c.setFilters({ col: 'id', op: 'eq', value: 1 });
    const after = c.state.shape;
    expect(after).not.toBe(before);
    // після зміни shape кеш порожній → повторний fetch йде в мережу
    await c.fetchPage('reset');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('setSort / setSearch / setColumns — теж міняють shape', () => {
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: (async () => jsonRes(makePage())) as unknown as FetchLike,
    });
    const s0 = c.state.shape;
    c.setSort([{ col: 'id', dir: 'asc' }]);
    const s1 = c.state.shape;
    expect(s1).not.toBe(s0);
    c.setSearch({ q: 'x', mode: 'ilike' });
    const s2 = c.state.shape;
    expect(s2).not.toBe(s1);
    c.setColumns(['id', 'name']);
    const s3 = c.state.shape;
    expect(s3).not.toBe(s2);
  });

  it('setPageSize чистить кеш але не міняє shape', async () => {
    const fetchMock = vi.fn(async () => jsonRes(makePage()));
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: fetchMock as unknown as FetchLike,
    });
    const s0 = c.state.shape;
    await c.fetchPage('reset');
    c.setPageSize(100);
    expect(c.state.shape).toBe(s0);
    await c.fetchPage('reset');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(() => c.setPageSize(0)).toThrow();
  });

  it('emit change при кожній зміні стану', async () => {
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: (async () => jsonRes(makePage())) as unknown as FetchLike,
    });
    const changes: number[] = [];
    c.on('change', () => changes.push(1));
    c.setFilters(undefined);
    c.setSort([{ col: 'id', dir: 'asc' }]);
    await c.fetchPage('reset');
    expect(changes.length).toBeGreaterThanOrEqual(3);
  });

  it('autoFetchOnChange — автоматично тригерить перший fetch', async () => {
    const fetchMock = vi.fn(async () => jsonRes(makePage()));
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: fetchMock as unknown as FetchLike,
      autoFetchOnChange: true,
    });
    c.setFilters({ col: 'id', op: 'eq', value: 1 });
    // дати микротаскам відпрацювати
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    c.setPageSize(10);
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('headers як функція мерджаться у запит', async () => {
    const fetchMock = vi.fn(async () => jsonRes(makePage()));
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: fetchMock as unknown as FetchLike,
      headers: async () => ({ authorization: 'Bearer T' }),
    });
    await c.fetchPage('reset');
    const calls = fetchMock.mock.calls as unknown as Array<[string, { headers: Record<string, string> }]>;
    const headers = calls[0]![1].headers;
    expect(headers.authorization).toBe('Bearer T');
    expect(headers['content-type']).toBe('application/json');
  });
});

describe('PaginatorikaClient — URL state', () => {
  it('toUrlState / applyUrlState round-trip', () => {
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['a', 'b'],
      sort: [{ col: 'a', dir: 'asc' }],
      filters: { col: 'a', op: 'eq', value: 1 },
      pageSize: 33,
      fetch: (async () => jsonRes(makePage())) as unknown as FetchLike,
    });
    const enc = c.toUrlState();
    const c2 = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['x'],
      fetch: (async () => jsonRes(makePage())) as unknown as FetchLike,
    });
    c2.applyUrlState(enc);
    expect(c2.state.columns).toEqual(['a', 'b']);
    expect(c2.state.pageSize).toBe(33);
    expect(c2.state.shape).toBe(c.state.shape);
  });

  it('applyUrlState приймає URL і query-рядок', () => {
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['x'],
      fetch: (async () => jsonRes(makePage())) as unknown as FetchLike,
    });
    const ref = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['a'],
      pageSize: 7,
      fetch: (async () => jsonRes(makePage())) as unknown as FetchLike,
    });
    const enc = ref.toUrlState();
    c.applyUrlState(`?ptk=${enc}`);
    expect(c.state.pageSize).toBe(7);
    const url = new URL(`http://x/?ptk=${enc}`);
    const c2 = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['x'],
      fetch: (async () => jsonRes(makePage())) as unknown as FetchLike,
    });
    c2.applyUrlState(url);
    expect(c2.state.pageSize).toBe(7);
  });

  it('applyUrlState ігнорує невалідний вхід', () => {
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['x'],
      fetch: (async () => jsonRes(makePage())) as unknown as FetchLike,
    });
    const before = c.state.shape;
    c.applyUrlState('not-base64!!!');
    expect(c.state.shape).toBe(before);
  });

  it('toUrlState includeCursor=true пише курсор', async () => {
    const fetchMock = vi.fn(async () => jsonRes(makePage()));
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: fetchMock as unknown as FetchLike,
    });
    await c.fetchPage('next', 'CUR-A');
    const enc = c.toUrlState(true);
    const c2 = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: fetchMock as unknown as FetchLike,
    });
    c2.applyUrlState(enc);
    expect(c2.state.pageCursor).toBe('CUR-A');
  });
});

describe('PaginatorikaClient — live', () => {
  it('subscribeLive відкриває SSE і ретранслює invalidate подію', () => {
    MockEventSource.instances = [];
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: (async () => jsonRes(makePage())) as unknown as FetchLike,
      eventSource: (u) => new MockEventSource(u),
    });
    const events: unknown[] = [];
    c.on('invalidate', (e) => events.push(e));
    const off = c.subscribeLive();
    expect(MockEventSource.instances).toHaveLength(1);
    expect(MockEventSource.instances[0]!.url).toContain('/api/live?qid=q');
    MockEventSource.instances[0]!.emit('event', {
      type: 'invalidate',
      qid: 'q',
      pk: 1,
      op: 'INSERT',
    });
    expect(events).toHaveLength(1);
    // подія для іншого qid ігнорується
    MockEventSource.instances[0]!.emit('event', {
      type: 'invalidate',
      qid: 'other',
      pk: 1,
      op: 'INSERT',
    });
    expect(events).toHaveLength(1);
    off();
    expect(MockEventSource.instances[0]!.closed).toBe(true);
  });

  it('shape-stale чистить кеш', async () => {
    MockEventSource.instances = [];
    const fetchMock = vi.fn(async () => jsonRes(makePage()));
    const c = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q',
      columns: ['id'],
      fetch: fetchMock as unknown as FetchLike,
      eventSource: (u) => new MockEventSource(u),
    });
    await c.fetchPage('reset');
    c.subscribeLive();
    MockEventSource.instances[0]!.emit('event', { type: 'shape-stale', qid: 'q' });
    await c.fetchPage('reset');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('кидає якщо нема EventSource і нема опції', () => {
    const original = (globalThis as { EventSource?: unknown }).EventSource;
    (globalThis as { EventSource?: unknown }).EventSource = undefined;
    try {
      const c = new PaginatorikaClient({
        endpoint: '/api',
        qid: 'q',
        columns: ['id'],
        fetch: (async () => jsonRes(makePage())) as unknown as FetchLike,
      });
      c.on('error', () => {});
      expect(() => c.subscribeLive()).toThrow(/EventSource/);
    } finally {
      (globalThis as { EventSource?: unknown }).EventSource = original;
    }
  });
});
