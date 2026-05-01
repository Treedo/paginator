# Migration Guide

Покрокова міграція з популярних табличних бібліотек на `paginatorika`.

::: tip Важливе нагадування
paginatorika — це **fullstack** рішення (server + client). Просто замінити `<Table>` на `<DataGrid>` — недостатньо. Потрібно на сервері зареєструвати qid.
:::

---

## З `@tanstack/react-table` (TanStack Table v8)

TanStack Table — headless, не робить fetch. paginatorika бере той самий core (TanStack Table v8 + Virtual) і додає сервер.

### Що змінюється

| TanStack Table (з нуля) | paginatorika |
|---|---|
| Власний fetcher / TanStack Query | `usePaginatorika({ qid })` робить fetch + кеш |
| Власна keyset-пагінація на бекенді | `ptk.register({ sql, primaryKey, columns })` |
| Власні фільтри в URL/state | `setFilter()` — все автоматично |
| Власний WebSocket для live | `live={true}` + `liveSources` |

### До

```tsx
const { data } = useQuery({
  queryKey: ['orders', filters, sort, page],
  queryFn: () => fetch('/api/orders?...').then(r => r.json()),
});

const table = useReactTable({
  data: data?.rows ?? [],
  columns,
  getCoreRowModel: getCoreRowModel(),
  manualPagination: true,
  pageCount: data?.pageCount,
});

return (
  <table>
    {/* ...власний JSX */}
  </table>
);
```

### Після

**Сервер:**
```ts
ptk.register({
  id: 'orders.list',
  sql: `SELECT o.*, c.name AS client FROM orders o JOIN clients c ON c.id = o.client_id`,
  primaryKey: ['o.id'],
  columns: { id: {...}, created_at: {...}, client: {...}, total: {...} },
});
app.use('/api/ptk', expressAdapter(ptk));
```

**Клієнт:**
```tsx
<DataGrid
  qid="orders.list"
  columns={[
    { key: 'id', title: '#' },
    { key: 'created_at', title: 'Created', format: 'datetime' },
    { key: 'client', title: 'Client', filter: 'text', search: true },
    { key: 'total', title: 'Total', filter: 'range' },
  ]}
  defaultSort={[{ col: 'created_at', dir: 'desc' }]}
  live
/>
```

### Хочу залишити власний UI

Використай headless хук:

```tsx
const { rows, hasNext, fetchNext, setSort, setFilter } = usePaginatorika({
  qid: 'orders.list',
  columns: ['id', 'created_at', 'client'],
});

const table = useReactTable({
  data: rows,
  columns,
  getCoreRowModel: getCoreRowModel(),
  // sorting/filtering — через setSort/setFilter
});
```

---

## З `ag-grid` (Community / Enterprise)

ag-grid має власну Server-Side Row Model (SSRM) — потужну, але важку (1MB+) і платну на enterprise-фічах. Якщо тобі не потрібні pivots/grouping/range-selection — paginatorika легша та швидша.

### Mapping концептів

| ag-grid | paginatorika |
|---|---|
| `ColDef` | `DataGridColumn` |
| `IServerSideDatasource` | автоматичний `client.fetchPage` |
| `getRows({ startRow, endRow, sortModel, filterModel })` | keyset-cursor (без startRow/endRow!) |
| `setRowCount(total)` | `hasNext` (немає COUNT) |
| `cellRenderer` | `column.render` |
| `valueFormatter` | `column.format` |
| `RowGroupColumnDef` | поки що — окремий qid + ваш UI; planned post-1.0 |
| WebSocket transactions | `live={true}` |

### До

```ts
// ag-grid SSRM
const datasource = {
  getRows: (params) => {
    fetch('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        startRow: params.request.startRow,         // ❌ потребує OFFSET — повільно
        endRow: params.request.endRow,
        sortModel: params.request.sortModel,
        filterModel: params.request.filterModel,
      }),
    }).then(r => r.json()).then(({ rows, lastRow }) => {
      params.success({ rowData: rows, rowCount: lastRow }); // ❌ потребує COUNT
    });
  },
};

<AgGridReact
  rowModelType="serverSide"
  serverSideDatasource={datasource}
  columnDefs={[...]}
/>
```

### Після

**Сервер:** той самий `ptk.register({ ... })` як вище.

**Клієнт:**
```tsx
<DataGrid qid="orders.list" columns={[...]} live />
```

Все. Без OFFSET, без COUNT, з live з коробки.

### `cellRenderer` → `render`

```tsx
// ag-grid
{ field: 'status', cellRenderer: (p) => <StatusBadge value={p.value} /> }

// paginatorika
{ key: 'status', title: 'Status', render: (row) => <StatusBadge value={row.status} /> }
```

### `valueFormatter` → `format`

```tsx
// ag-grid
{ field: 'total', valueFormatter: (p) => formatMoney(p.value) }

// paginatorika
{ key: 'total', title: 'Total', format: 'money' }
// або
{ key: 'total', title: 'Total', format: (v) => formatMoney(v) }
```

---

## З `react-data-grid`

| react-data-grid | paginatorika |
|---|---|
| `<DataGrid>` (RDG) | `<DataGrid>` (PTK) |
| `rows` пропс із власного fetch | qid → fetch автоматично |
| `onRowsChange` | live-event → invalidate (а не editable з коробки; для editable — кастомний cell + ваш save handler) |

paginatorika **поки не підтримує inline-edit** (заплановано на v1.1). Якщо це критично — лишайся на RDG, або зроби edit окремою формою.

---

## Чек-лист міграції

- [ ] Перевірити, що PostgreSQL ≥ 13.
- [ ] Створити qid через `ptk.register()` для кожної таблиці.
- [ ] Перевірити Index Advisor вивід → створити пропоновані індекси (`CREATE INDEX CONCURRENTLY`).
- [ ] Замінити frontend-fetcher на `usePaginatorika()` або повний `<DataGrid>`.
- [ ] Прокинути `prepareSession` для RLS, якщо потрібно.
- [ ] Якщо потрібний live — викликати `await ptk.installTriggers()` у startup.
- [ ] Видалити з UI логіку pagination/sorting/filtering — paginatorika її забирає.
- [ ] Прогнати [бенчмарк](/benchmarks) на проді — переконатись, що сторінки `O(log N)`.

## FAQ

**Я не можу змінювати схему БД (legacy). Чи треба тригери?**
Ні. Live-канал опціональний. Без нього все працює, просто без real-time. Або використай `live: { mode: 'polling' }`.

**У мене не Postgres.**
Поки тільки Postgres. MySQL/SQLite — на roadmap (post-1.0).

**Я використовую Drizzle / Prisma.**
paginatorika всередині використовує Kysely + raw SQL — це нижчий рівень, ніж ORM. Тримай Drizzle/Prisma для мутацій, paginatorika — для read-таблиць. Вони не конфліктують.
