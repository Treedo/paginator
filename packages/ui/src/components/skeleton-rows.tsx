/**
 * Skeleton-рядки під час завантаження.
 */

import type { ReactElement } from 'react';

export interface SkeletonRowsProps {
  count: number;
  columns: { id: string; width: number }[];
  rowHeight: number;
}

export function SkeletonRows(props: SkeletonRowsProps): ReactElement {
  const { count, columns, rowHeight } = props;
  const rows = Array.from({ length: count }, (_, i) => i);
  return (
    <div aria-hidden="true">
      {rows.map((i) => (
        <div key={i} className="ptk-tr" style={{ position: 'relative', height: rowHeight }}>
          {columns.map((c) => (
            <div key={c.id} className="ptk-td" style={{ width: c.width }}>
              <span className="ptk-skeleton" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
