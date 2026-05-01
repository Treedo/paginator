/**
 * @paginatorika/ui
 *
 * Готові UI-компоненти поверх `@paginatorika/react`:
 *
 * - `<DataGrid />` — повна таблиця (TanStack Table v8 + TanStack Virtual,
 *   sticky header, resize/reorder, inline-фільтри, debounced search,
 *   live banner, skeleton, empty/error states).
 *
 * Стилі — `@paginatorika/ui/styles.css` (підключи один раз).
 * Темізація — атрибут `data-theme="dark"`.
 */

export const VERSION = '0.0.0';

export { DataGrid, type DataGridProps } from './data-grid.js';
export type {
  DataGridColumn,
  DataGridEnumOption,
  DataGridFilterType,
} from './column.js';
export {
  buildFilterNode,
  emptyFilterCell,
  type FilterCellState,
  type FilterCellValue,
} from './filters.js';
export { LiveBannerView } from './components/live-banner.js';
export { EmptyState, ErrorState } from './components/states.js';
export { SkeletonRows } from './components/skeleton-rows.js';
export { useDebouncedValue } from './hooks/use-debounced-value.js';
