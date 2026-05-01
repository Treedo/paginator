import { PaginatorikaProvider } from '@paginatorika/react';
import { DataGrid } from '@paginatorika/ui';

export function App() {
  return (
    <PaginatorikaProvider endpoint="/api/ptk">
      <header style={{ padding: '12px 16px', borderBottom: '1px solid #e5e7eb' }}>
        <h1 style={{ margin: 0, fontSize: 18 }}>🪄 paginatorika · Express + React</h1>
        <p style={{ margin: '4px 0 0', color: '#6b7280', fontSize: 13 }}>
          100k orders, keyset pagination, live updates
        </p>
      </header>

      <main style={{ padding: 16 }}>
        <DataGrid
          qid="orders.full"
          columns={[
            { id: 'id',         header: '#',       width: 80 },
            { id: 'created_at', header: 'Created', width: 180 },
            { id: 'client',     header: 'Client',  width: 220, filter: 'text' },
            { id: 'status',     header: 'Status',  width: 140, filter: 'enum',
              enumOptions: [
                { value: 'new',       label: 'New' },
                { value: 'paid',      label: 'Paid' },
                { value: 'shipped',   label: 'Shipped' },
                { value: 'cancelled', label: 'Cancelled' },
              ] },
            { id: 'total',      header: 'Total',   width: 120, filter: 'range' },
          ]}
          defaultSort={[{ col: 'created_at', dir: 'desc' }]}
          live
          height={640}
        />
      </main>
    </PaginatorikaProvider>
  );
}
