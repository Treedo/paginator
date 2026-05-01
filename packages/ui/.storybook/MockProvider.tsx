/**
 * Mock-фабрика `PaginatorikaProvider` для Storybook.
 *
 * Не ходить на сервер. Підставляє `fetch`-stub, який повертає
 * детермінований набір рядків залежно від qid та переданого `cursor`.
 *
 * Дозволяє рендерити повний `<DataGrid>` без живого бекенду.
 */

import { PaginatorikaProvider } from '@paginatorika/react';
import type { ReactNode } from 'react';

export type MockRow = {
  id: number;
  created_at: string;
  client: string;
  status: 'new' | 'paid' | 'shipped' | 'cancelled';
  total: number;
};

const STATUSES: MockRow['status'][] = ['new', 'paid', 'shipped', 'cancelled'];
const CLIENTS = [
  'Acme Inc.', 'Globex Corp.', 'Soylent', 'Initech', 'Umbrella', 'Stark Industries',
  'Wayne Enterprises', 'Tyrell Corp.', 'Cyberdyne', 'Wonka Industries',
];

function makeRows(start: number, count: number): MockRow[] {
  return Array.from({ length: count }, (_, i) => {
    const id = start + i;
    return {
      id,
      created_at: new Date(2024, 0, 1, 0, 0, 0, 0)
        .valueOf() + id * 36_000_000,
      client: CLIENTS[id % CLIENTS.length] ?? 'Unknown',
      status: STATUSES[id % STATUSES.length] ?? 'new',
      total: ((id * 137) % 9999) / 100,
    } as unknown as MockRow;
  });
}

const mockFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : (input as Request).url;
  const body = init?.body ? JSON.parse(String(init.body)) : {};

  if (url.endsWith('/page')) {
    const cursor = body.cursor ? JSON.parse(atob(body.cursor)) : { offset: 0 };
    const offset = cursor.offset ?? 0;
    const pageSize = body.pageSize ?? 50;
    const rows = makeRows(offset, pageSize);
    const next = btoa(JSON.stringify({ offset: offset + pageSize }));
    return new Response(
      JSON.stringify({
        rows,
        cursors: { next, prev: undefined },
        hasNext: offset + pageSize < 1_000,
        hasPrev: offset > 0,
        shape: 'mock-shape',
        serverTime: new Date().toISOString(),
      }),
      { headers: { 'content-type': 'application/json' } },
    );
  }
  return new Response('not-found', { status: 404 });
};

export interface MockProviderProps {
  children: ReactNode;
}

export function MockProvider({ children }: MockProviderProps) {
  return (
    <PaginatorikaProvider endpoint="/__mock__" fetch={mockFetch}>
      {children}
    </PaginatorikaProvider>
  );
}
