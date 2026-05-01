/**
 * Tests для `usePaginatorika` + `PaginatorikaProvider`.
 *
 * Використовуємо ін'єктований `client` для повного контролю над станом.
 */

import { type FetchLike, PaginatorikaClient } from '@paginatorika/client';
import type { PageResponse } from '@paginatorika/core';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PaginatorikaProvider } from '../provider.js';
import { usePaginatorika } from '../use-paginatorika.js';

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
    rows: [{ id: 1 }, { id: 2 }],
    cursors: { next: 'NEXT', prev: undefined },
    hasNext: true,
    hasPrev: false,
    shape: 'shape-x',
    serverTime: new Date().toISOString(),
    ...overrides,
  };
}

function Harness(props: {
  client: PaginatorikaClient;
  onState: (s: ReturnType<typeof usePaginatorika>) => void;
}) {
  const r = usePaginatorika({
    qid: 'q1',
    columns: ['id'],
    client: props.client,
  });
  props.onState(r);
  return (
    <div>
      <span data-testid="rows">{r.rows.length}</span>
      <span data-testid="loading">{r.isLoading ? 'y' : 'n'}</span>
      <span data-testid="error">{r.error?.message ?? ''}</span>
    </div>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('usePaginatorika', () => {
  it('викидає помилку якщо немає <PaginatorikaProvider>', () => {
    expect(() => render(<Harness client={makeClient()} onState={() => undefined} />)).toThrow(
      /PaginatorikaProvider/,
    );
  });

  it('завантажує першу сторінку при монтуванні + проксіює setSort', async () => {
    const fetchMock = vi.fn(async () => jsonRes(makePage())) as unknown as FetchLike;
    const client = makeClient(fetchMock);
    const refs: ReturnType<typeof usePaginatorika>[] = [];
    render(
      <PaginatorikaProvider endpoint="/api">
        <Harness client={client} onState={(s) => refs.push(s)} />
      </PaginatorikaProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('rows').textContent).toBe('2');
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const last = refs[refs.length - 1];
    expect(last).toBeDefined();
    await act(async () => {
      // @ts-expect-error — Last гарантовано є після waitFor
      last.setSort([{ col: 'id', dir: 'desc' }]);
      await Promise.resolve();
    });
    // autoFetchOnChange увімкнений за замовчуванням → перезапит
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('обробляє помилку fetch і виставляє error', async () => {
    const fetchMock = vi.fn(async () => jsonRes({ err: 1 }, 500)) as unknown as FetchLike;
    const client = makeClient(fetchMock);
    render(
      <PaginatorikaProvider endpoint="/api">
        <Harness client={client} onState={() => undefined} />
      </PaginatorikaProvider>,
    );
    await waitFor(
      () => {
        expect(screen.getByTestId('error').textContent).toMatch(/page request failed/);
      },
      { timeout: 3000 },
    );
  });
});

function makeClient(fetchMock?: FetchLike): PaginatorikaClient {
  const opts = {
    endpoint: '/api',
    qid: 'q1',
    columns: ['id'] as string[],
    autoFetchOnChange: true,
  };
  return fetchMock
    ? new PaginatorikaClient({ ...opts, fetch: fetchMock })
    : new PaginatorikaClient({
        ...opts,
        fetch: (async () => jsonRes(makePage())) as unknown as FetchLike,
      });
}
