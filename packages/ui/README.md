# @paginatorika/ui

Готові React-компоненти поверх `@paginatorika/react`:

- **`<DataGrid />`** — повна таблиця з:
  - TanStack Table v8 (column model, sort/size/order state),
  - TanStack Virtual (row virtualization),
  - sticky header, resize/reorder колонок (HTML5 DnD),
  - inline-фільтрами в шапці (`text` / `number` / `range` / `date` / `enum`
    / `boolean`),
  - debounced глобальним пошуком,
  - live banner («↑ N нових записів»),
  - skeleton-рядками під час завантаження,
  - empty/error станами,
  - ARIA grid pattern + клавіатурною навігацією (стрілки, PgUp/PgDn,
    Home/End).

## Встановлення

```bash
pnpm add @paginatorika/ui @paginatorika/react @paginatorika/client \
         @paginatorika/core @tanstack/react-table @tanstack/react-virtual
```

```ts
// один раз у застосунку
import '@paginatorika/ui/styles.css';
```

## Приклад

```tsx
import { PaginatorikaProvider } from '@paginatorika/react';
import { DataGrid, type DataGridColumn } from '@paginatorika/ui';
import '@paginatorika/ui/styles.css';

const columns: DataGridColumn[] = [
  { id: 'id', header: 'ID', width: 80, filter: 'number' },
  { id: 'name', header: 'Імʼя', width: 240, filter: 'text' },
  { id: 'role', header: 'Роль', width: 120, filter: 'enum',
    enumOptions: [
      { label: 'Admin', value: 'admin' },
      { label: 'User', value: 'user' },
    ],
  },
  { id: 'created_at', header: 'Створено', width: 160, filter: 'date' },
];

export default function App() {
  return (
    <PaginatorikaProvider endpoint="/api/ptk">
      <DataGrid
        qid="users"
        columns={columns}
        live
        theme="light"
        height={520}
      />
    </PaginatorikaProvider>
  );
}
```

## Темізація

Тема — атрибут `data-theme="dark"` на самому `<DataGrid>` або на батьку.
Всі кольори/розміри визначені через CSS Variables (`--ptk-bg`,
`--ptk-fg`, `--ptk-accent`, `--ptk-row-h`, ...) — перевизначай як
звичайні CSS-перемінні у своєму застосунку.

