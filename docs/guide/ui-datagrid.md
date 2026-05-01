# DataGrid

Готова таблиця.

## Базове використання

```tsx
import { DataGrid } from '@paginatorika/ui';
import '@paginatorika/ui/styles.css';

<DataGrid
  qid="orders.full"
  columns={[
    { key: 'id',         title: '#',        width: 80 },
    { key: 'created_at', title: 'Created',  format: 'datetime', sortable: true },
    { key: 'client',     title: 'Client',   filter: 'text', search: true },
    { key: 'status',     title: 'Status',   filter: 'enum', options: [
      { value: 'new',    label: 'New' },
      { value: 'paid',   label: 'Paid' },
      { value: 'shipped',label: 'Shipped' },
    ]},
    { key: 'total',      title: 'Total',    filter: 'range', format: 'money' },
  ]}
  defaultSort={[{ col: 'created_at', dir: 'desc' }]}
  live
  height={600}
/>
```

## Колонка `DataGridColumn`

```ts
type DataGridColumn = {
  key: string;
  title: string;
  width?: number;
  minWidth?: number;
  align?: 'left' | 'center' | 'right';
  sortable?: boolean;
  filter?: 'text' | 'number' | 'range' | 'date' | 'date-range' | 'enum' | 'boolean';
  search?: boolean;
  format?: 'datetime' | 'date' | 'money' | 'percent' | ((v: unknown) => string);
  options?: { value: string; label: string }[];   // для filter: 'enum'
  render?: (row: Row) => ReactNode;               // повний override клітинки
  resizable?: boolean;                            // default true
  reorderable?: boolean;                          // default true
};
```

## Опції `DataGrid`

| Prop | Default | Опис |
|---|---|---|
| `qid` | — | qid сервера |
| `columns` | — | масив `DataGridColumn` |
| `defaultSort` | `[]` | початкове сортування |
| `defaultFilters` | `null` | початковий `FilterNode` |
| `live` | `false` | відкривати SSE |
| `theme` | `'light'` | `'light'` \| `'dark'` |
| `rowHeight` | `36` | px |
| `headerHeight` | `40` | px |
| `pageSize` | (server default) | overrides |
| `showFilterRow` | `true` | inline-фільтри в шапці |
| `showGlobalSearch` | `true` | поле пошуку в тулбарі |
| `searchMode` | `'ilike'` | `ilike` \| `trgm` \| `fts` |
| `debounceMs` | `250` | для пошуку та фільтрів |
| `height` / `width` | `480` / `'100%'` | CSS значення |
| `emptyState` / `errorState` | дефолтні | кастомні React-ноди |
| `formatLiveBanner` | `(n) => '↑ ' + n` | лейбл live banner |

## Доступність

- `role="grid"` на корінь
- `role="columnheader"` + `aria-sort="ascending|descending|none"`
- `role="row"` + `role="gridcell"`
- Клавіатура: ↑ ↓ ← → + Home / End / PgUp / PgDn
