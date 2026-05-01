/**
 * Smoke-тести для `<DataGrid />`.
 *
 * Перевіряємо, що DataGrid рендерить рядки після першого fetch, показує
 * empty state, проксіює помилки та реагує на live banner.
 */

import { type FetchLike, PaginatorikaClient } from '@paginatorika/client';
import type { PageResponse } from '@paginatorika/core';
import { PaginatorikaProvider } from '@paginatorika/react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DataGridColumn } from '../column.js';
import { DataGrid } from '../data-grid.js';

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
function makePage(rows: unknown[], extra: Partial<PageResponse> = {}): PageResponse {
  return {
    rows: rows as never,
    cursors: {},
    hasNext: false,
    hasPrev: false,
    shape: 'shape-x',
    serverTime: new Date().toISOString(),
    ...extra,
  };
}

const cols: DataGridColumn[] = [
  { id: 'id', header: 'ID', width: 80, filter: 'number' },
  { id: 'name', header: 'Name', width: 200, filter: 'text' },
];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('<DataGrid />', () => {
  it('рендерить header, toolbar та рядки після fetch', async () => {
    const fetchMock = vi.fn(async () =>
      jsonRes(
        makePage([
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' },
        ]),
      ),
    ) as unknown as FetchLike;
    const client = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q1',
      columns: ['id', 'name'],
      fetch: fetchMock,
    });

    render(
      <PaginatorikaProvider endpoint="/api">
        <DataGrid qid="q1" columns={cols} client={client} height={400} />
      </PaginatorikaProvider>,
    );

    // Toolbar з пошуком
    expect(screen.getByLabelText('Глобальний пошук')).toBeDefined();

    // Header — спрацьовує role columnheader
    const headers = await screen.findAllByRole('columnheader');
    expect(headers.length).toBe(2);
    expect(headers[0]?.textContent).toContain('ID');

    // Дочекатися рядків.
    await waitFor(
      () => {
        expect(screen.getAllByRole('gridcell').length).toBeGreaterThan(0);
      },
      { timeout: 3000 },
    );
    expect(screen.getByText('Alice')).toBeDefined();
  });

  it('показує empty state коли результат порожній', async () => {
    const fetchMock = vi.fn(async () => jsonRes(makePage([]))) as unknown as FetchLike;
    const client = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q1',
      columns: ['id', 'name'],
      fetch: fetchMock,
    });

    render(
      <PaginatorikaProvider endpoint="/api">
        <DataGrid qid="q1" columns={cols} client={client} />
      </PaginatorikaProvider>,
    );

    await waitFor(
      () => {
        expect(screen.getByText('Немає даних')).toBeDefined();
      },
      { timeout: 3000 },
    );
  });

  it('показує error state на 500', async () => {
    const fetchMock = vi.fn(async () => jsonRes({}, 500)) as unknown as FetchLike;
    const client = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q1',
      columns: ['id', 'name'],
      fetch: fetchMock,
    });

    render(
      <PaginatorikaProvider endpoint="/api">
        <DataGrid qid="q1" columns={cols} client={client} />
      </PaginatorikaProvider>,
    );

    await waitFor(
      () => {
        expect(screen.getByRole('alert').textContent).toMatch(/Помилка/);
      },
      { timeout: 3000 },
    );
  });

  it('має data-theme та role="grid"', async () => {
    const fetchMock = vi.fn(async () =>
      jsonRes(makePage([{ id: 1, name: 'A' }])),
    ) as unknown as FetchLike;
    const client = new PaginatorikaClient({
      endpoint: '/api',
      qid: 'q1',
      columns: ['id', 'name'],
      fetch: fetchMock,
    });
    render(
      <PaginatorikaProvider endpoint="/api">
        <DataGrid qid="q1" columns={cols} client={client} theme="dark" />
      </PaginatorikaProvider>,
    );
    const grid = screen.getByRole('grid');
    expect(grid.getAttribute('data-theme')).toBe('dark');
  });
});
