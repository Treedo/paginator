/**
 * `<DataGrid />` — готова таблиця поверх `usePaginatorika`.
 *
 * Особливості:
 * - TanStack Table v8 (column model + sorting/sizing/ordering state),
 * - TanStack Virtual (row virtualization),
 * - sticky header, resize колонок (drag handle), reorder (HTML5 DnD),
 * - inline-фільтри в шапці (text/number/range/date/enum/boolean),
 * - глобальний пошук (debounced),
 * - live banner («↑ N нових записів»),
 * - skeleton-рядки під час fetch,
 * - empty/error states,
 * - доступність: `role="grid"`, ARIA-атрибути сортування, клавіатура (стрілки).
 *
 * Стилізація: підключи один раз `import '@paginatorika/ui/styles.css'`.
 * Темізація: атрибут `data-theme="dark"` на `<DataGrid>` або на батьку.
 */

import type { Row, SearchMode, SortSpec } from '@paginatorika/core';
import { useGridVirtualizer, usePaginatorika } from '@paginatorika/react';
import type { UsePaginatorikaOptions } from '@paginatorika/react';
import {
  type ColumnDef,
  type ColumnSizingState,
  type SortingState,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  type DragEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { DataGridColumn } from './column.js';
import { FilterCell } from './components/filter-cell.js';
import { LiveBannerView } from './components/live-banner.js';
import { SkeletonRows } from './components/skeleton-rows.js';
import { EmptyState, ErrorState } from './components/states.js';
import { type FilterCellState, buildFilterNode } from './filters.js';
import { useDebouncedValue } from './hooks/use-debounced-value.js';

export interface DataGridProps<R extends Row = Row>
  extends Omit<UsePaginatorikaOptions<R>, 'columns'> {
  /** Опис колонок DataGrid (UI-рівень). */
  columns: DataGridColumn<R>[];
  /** Тема: підставляється у `data-theme`. */
  theme?: 'light' | 'dark';
  /** Висота рядка в px. Default: 36. */
  rowHeight?: number;
  /** Висота шапки в px. Default: 40. */
  headerHeight?: number;
  /** Показувати рядок інлайн-фільтрів. Default: true. */
  showFilterRow?: boolean;
  /** Показувати глобальний пошук у тулбарі. Default: true. */
  showGlobalSearch?: boolean;
  /** Режим пошуку. Default: 'ilike'. */
  searchMode?: SearchMode;
  /** Колонки, по яких шукати глобально. Default: всі. */
  searchColumns?: string[];
  /** Debounce для пошуку та фільтрів (ms). Default: 250. */
  debounceMs?: number;
  /** Ширина DataGrid (CSS значення). Default: '100%'. */
  width?: number | string;
  /** Висота DataGrid (CSS значення). Default: 480. */
  height?: number | string;
  /** Кастомний empty-state. */
  emptyState?: ReactNode;
  /** Підпис для live banner. */
  formatLiveBanner?: (count: number) => string;
  /** Класс на корінь. */
  className?: string;
}

export function DataGrid<R extends Row = Row>(props: DataGridProps<R>): ReactElement {
  const {
    columns,
    theme = 'light',
    rowHeight = 36,
    headerHeight = 40,
    showFilterRow = true,
    showGlobalSearch = true,
    searchMode = 'ilike',
    searchColumns,
    debounceMs = 250,
    width = '100%',
    height = 480,
    emptyState,
    formatLiveBanner,
    className,
    ...usePaginatorikaOpts
  } = props;

  // ── Хук даних ─────────────────────────────────────────────────────────
  const columnIds = useMemo(() => columns.map((c) => c.id), [columns]);
  const grid = usePaginatorika<R>({ ...usePaginatorikaOpts, columns: columnIds });

  // ── TanStack Table: column defs ──────────────────────────────────────
  const tableColumns = useMemo<ColumnDef<R>[]>(
    () =>
      columns.map((c) => ({
        id: c.id,
        header: () => c.header,
        size: c.width ?? 150,
        minSize: c.minWidth ?? 60,
        accessorFn: (row) =>
          c.accessor ? c.accessor(row) : (row as Record<string, unknown>)[c.id],
        cell: (info) => {
          const v = info.getValue();
          return c.render ? c.render(v, info.row.original) : String(v ?? '');
        },
      })),
    [columns],
  );

  // Sorting state — синхронізуємо з grid.setSort
  const [sorting, setSorting] = useState<SortingState>([]);
  useEffect(() => {
    const sortSpec: SortSpec[] = sorting.map((s) => ({
      col: s.id,
      dir: s.desc ? 'desc' : 'asc',
    }));
    grid.setSort(sortSpec.length > 0 ? sortSpec : undefined);
  }, [sorting, grid.setSort]);

  // Column sizing
  const [colSizing, setColSizing] = useState<ColumnSizingState>({});
  // Column ordering
  const [colOrder, setColOrder] = useState<string[]>(columnIds);
  useEffect(() => {
    setColOrder((prev) => {
      // Якщо набір id однаковий — лишаємо поточний порядок.
      const sortedPrev = [...prev].sort().join(',');
      const sortedNew = [...columnIds].sort().join(',');
      return sortedPrev === sortedNew ? prev : columnIds;
    });
  }, [columnIds]);

  const table = useReactTable<R>({
    data: grid.rows,
    columns: tableColumns,
    state: { sorting, columnSizing: colSizing, columnOrder: colOrder },
    onSortingChange: setSorting,
    onColumnSizingChange: setColSizing,
    onColumnOrderChange: setColOrder,
    getCoreRowModel: getCoreRowModel(),
    columnResizeMode: 'onChange',
    enableColumnResizing: true,
  });

  // ── Inline filters ───────────────────────────────────────────────────
  const [filterState, setFilterState] = useState<FilterCellState>({});
  const debouncedFilters = useDebouncedValue(filterState, debounceMs);
  useEffect(() => {
    grid.setFilters(buildFilterNode(debouncedFilters, columns));
  }, [debouncedFilters, columns, grid.setFilters]);

  // ── Global search ────────────────────────────────────────────────────
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, debounceMs);
  useEffect(() => {
    const q = debouncedSearch.trim();
    if (!q) {
      grid.setSearch(undefined);
      return;
    }
    grid.setSearch({
      q,
      mode: searchMode,
      ...(searchColumns && searchColumns.length > 0 ? { in: searchColumns } : {}),
    });
  }, [debouncedSearch, searchMode, searchColumns, grid.setSearch]);

  // ── Virtualizer ──────────────────────────────────────────────────────
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useGridVirtualizer({
    count: grid.rows.length,
    parentRef: scrollRef,
    estimateSize: rowHeight,
    overscan: 8,
  });
  const virtualRows = virtualizer.getVirtualItems();
  const totalHeight = virtualizer.getTotalSize();

  // ── DnD reorder ──────────────────────────────────────────────────────
  const dragSrcRef = useRef<string | null>(null);
  const onDragStart = (id: string) => (e: DragEvent<HTMLDivElement>) => {
    dragSrcRef.current = id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };
  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };
  const onDrop = (targetId: string) => (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const src = dragSrcRef.current;
    dragSrcRef.current = null;
    if (!src || src === targetId) return;
    setColOrder((prev) => {
      const next = [...prev];
      const from = next.indexOf(src);
      const to = next.indexOf(targetId);
      if (from < 0 || to < 0) return prev;
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  };

  // ── Keyboard navigation ──────────────────────────────────────────────
  const [activeCell, setActiveCell] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const onGridKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const cols = table.getVisibleLeafColumns().length;
    const rows = grid.rows.length;
    if (rows === 0 || cols === 0) return;
    let { r, c } = activeCell;
    switch (e.key) {
      case 'ArrowDown':
        r = Math.min(rows - 1, r + 1);
        break;
      case 'ArrowUp':
        r = Math.max(0, r - 1);
        break;
      case 'ArrowRight':
        c = Math.min(cols - 1, c + 1);
        break;
      case 'ArrowLeft':
        c = Math.max(0, c - 1);
        break;
      case 'Home':
        c = 0;
        break;
      case 'End':
        c = cols - 1;
        break;
      case 'PageDown':
        r = Math.min(rows - 1, r + 10);
        break;
      case 'PageUp':
        r = Math.max(0, r - 10);
        break;
      default:
        return;
    }
    e.preventDefault();
    setActiveCell({ r, c });
    virtualizer.scrollToIndex(r, { align: 'auto' });
  };

  // ── Render ───────────────────────────────────────────────────────────
  const headerGroup = table.getHeaderGroups()[0];
  const visibleCols = table.getVisibleLeafColumns();
  const totalWidth = visibleCols.reduce((s, c) => s + c.getSize(), 0);
  const isInitialLoading = grid.isLoading;
  const showEmpty = !isInitialLoading && grid.rows.length === 0 && !grid.error;
  // ARIA: header row (1) + optional filter row (1) + data rows
  const headerRowCount = showFilterRow ? 2 : 1;
  const ariaRowCount = grid.rows.length + headerRowCount;
  // data rows start after header rows (1-based)
  const dataRowIndexOffset = headerRowCount + 1;

  return (
    <div
      className={`ptk-grid${className ? ` ${className}` : ''}`}
      data-theme={theme}
      style={{ width, height }}
      role="grid"
      aria-rowcount={ariaRowCount}
      aria-colcount={visibleCols.length}
      aria-busy={grid.isLoading || grid.isFetchingNext}
      onKeyDown={onGridKeyDown}
      tabIndex={0}
    >
      {showGlobalSearch ? (
        <div className="ptk-toolbar">
          <input
            className="ptk-search"
            type="search"
            placeholder="Пошук..."
            value={searchInput}
            aria-label="Глобальний пошук"
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
      ) : null}

      <LiveBannerView
        count={grid.liveBanner.count}
        onReveal={grid.liveBanner.reveal}
        {...(formatLiveBanner ? { format: formatLiveBanner } : {})}
      />

      <div ref={scrollRef} className="ptk-scroll">
        <div className="ptk-thead" style={{ width: totalWidth }}>
          <div className="ptk-tr-head" role="row" aria-rowindex={1} style={{ height: headerHeight }}>
            {headerGroup?.headers.map((h, idx) => {
              const colId = h.column.id;
              const sort = sorting.find((s) => s.id === colId);
              const ariaSort: 'ascending' | 'descending' | 'none' = sort
                ? sort.desc
                  ? 'descending'
                  : 'ascending'
                : 'none';
              const colMeta = columns.find((c) => c.id === colId);
              const sortable = colMeta?.sortable !== false;
              return (
                <div
                  key={colId}
                  role="columnheader"
                  aria-colindex={idx + 1}
                  aria-sort={ariaSort}
                  className="ptk-th"
                  style={{ width: h.getSize() }}
                  draggable
                  onDragStart={onDragStart(colId)}
                  onDragOver={onDragOver}
                  onDrop={onDrop(colId)}
                  onClick={() => {
                    if (!sortable) return;
                    h.column.toggleSorting();
                  }}
                  onKeyDown={(ev) => {
                    if ((ev.key === 'Enter' || ev.key === ' ') && sortable) {
                      ev.preventDefault();
                      h.column.toggleSorting();
                    }
                  }}
                  tabIndex={0}
                >
                  <span className="ptk-th-label">
                    {flexRender(h.column.columnDef.header, h.getContext())}
                  </span>
                  {sortable ? (
                    <span className="ptk-sort" aria-hidden="true">
                      {ariaSort === 'ascending' ? '▲' : ariaSort === 'descending' ? '▼' : '↕'}
                    </span>
                  ) : null}
                  <span
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Resize column"
                    className={`ptk-resize-handle${
                      h.column.getIsResizing() ? ' ptk-is-resizing' : ''
                    }`}
                    onMouseDown={h.getResizeHandler()}
                    onTouchStart={h.getResizeHandler()}
                    onClick={(ev) => ev.stopPropagation()}
                  />
                </div>
              );
            })}
          </div>

          {showFilterRow ? (
            <div className="ptk-tr-filters" role="row" aria-rowindex={2}>
              {headerGroup?.headers.map((h) => {
                const colMeta = columns.find((c) => c.id === h.column.id);
                if (!colMeta) return null;
                return (
                  <div key={h.column.id} className="ptk-th-filter" style={{ width: h.getSize() }}>
                    <FilterCell
                      column={colMeta}
                      value={filterState[colMeta.id]}
                      onChange={(next) =>
                        setFilterState((prev) => ({ ...prev, [colMeta.id]: next }))
                      }
                    />
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        {grid.error ? (
          <ErrorState error={grid.error} onRetry={grid.refetch} />
        ) : isInitialLoading ? (
          <SkeletonRows
            count={Math.max(
              6,
              Math.ceil(((typeof height === 'number' ? height : 480) - headerHeight) / rowHeight),
            )}
            columns={visibleCols.map((c) => ({ id: c.id, width: c.getSize() }))}
            rowHeight={rowHeight}
          />
        ) : showEmpty ? (
          <EmptyState message={emptyState} />
        ) : (
          <div className="ptk-tbody" style={{ height: totalHeight, width: totalWidth }}>
            {virtualRows.map((vr) => {
              const row = table.getRowModel().rows[vr.index];
              if (!row) return null;
              return (
                <div
                  key={row.id}
                  role="row"
                  aria-rowindex={vr.index + dataRowIndexOffset}
                  className="ptk-tr"
                  style={{ height: vr.size, transform: `translateY(${vr.start}px)` }}
                >
                  {row.getVisibleCells().map((cell, cIdx) => (
                    <div
                      key={cell.id}
                      role="gridcell"
                      aria-colindex={cIdx + 1}
                      className="ptk-td"
                      style={{ width: cell.column.getSize() }}
                      data-active={
                        activeCell.r === vr.index && activeCell.c === cIdx ? 'true' : undefined
                      }
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="ptk-footer">
        <span>
          {grid.rows.length} {grid.rows.length === 1 ? 'рядок' : 'рядків'}
          {grid.isFetchingNext ? ' (оновлення...)' : ''}
        </span>
        <span style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            disabled={!grid.hasPrev || grid.isLoading}
            onClick={grid.fetchPrev}
            aria-label="Попередня сторінка"
          >
            ← Назад
          </button>
          <button
            type="button"
            disabled={!grid.hasNext || grid.isLoading}
            onClick={grid.fetchNext}
            aria-label="Наступна сторінка"
          >
            Далі →
          </button>
        </span>
      </div>
    </div>
  );
}
