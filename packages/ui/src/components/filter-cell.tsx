/**
 * `<FilterCell />` — inline-фільтр для конкретного типу колонки.
 */

import type { ChangeEvent, ReactElement } from 'react';

import type { DataGridColumn } from '../column.js';
import type { FilterCellValue } from '../filters.js';

export interface FilterCellProps<R extends import('@paginatorika/core').Row> {
  column: DataGridColumn<R>;
  value: FilterCellValue | undefined;
  onChange: (next: FilterCellValue | undefined) => void;
}

export function FilterCell<R extends import('@paginatorika/core').Row>(
  props: FilterCellProps<R>,
): ReactElement | null {
  const { column, value, onChange } = props;
  const t = column.filter ?? 'none';
  if (t === 'none') return null;

  const placeholder = typeof column.header === 'string' ? column.header : column.id;

  if (t === 'text') {
    const v = value?.type === 'text' ? value.q : '';
    return (
      <input
        type="text"
        value={v}
        placeholder={placeholder}
        aria-label={`${placeholder} filter`}
        onChange={(e: ChangeEvent<HTMLInputElement>) =>
          onChange({ type: 'text', q: e.target.value })
        }
      />
    );
  }

  if (t === 'number') {
    const v = value?.type === 'number' ? value.eq : '';
    return (
      <input
        type="number"
        value={v}
        placeholder={placeholder}
        aria-label={`${placeholder} filter`}
        onChange={(e: ChangeEvent<HTMLInputElement>) =>
          onChange({ type: 'number', eq: e.target.value })
        }
      />
    );
  }

  if (t === 'range' || t === 'date') {
    const v =
      value && (value.type === 'range' || value.type === 'date')
        ? value
        : { type: t, from: '', to: '' };
    const inputType = t === 'date' ? 'date' : 'number';
    return (
      <div className="ptk-th-filter-range">
        <input
          type={inputType}
          value={v.from}
          aria-label={`${placeholder} from`}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            onChange({ type: t, from: e.target.value, to: v.to })
          }
        />
        <input
          type={inputType}
          value={v.to}
          aria-label={`${placeholder} to`}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            onChange({ type: t, from: v.from, to: e.target.value })
          }
        />
      </div>
    );
  }

  if (t === 'enum') {
    const v = value?.type === 'enum' ? value.values : [];
    return (
      <select
        multiple
        aria-label={`${placeholder} filter`}
        value={v.map(String)}
        onChange={(e) => {
          const opts = Array.from(e.target.selectedOptions).map((o) => o.value);
          const matches = (column.enumOptions ?? [])
            .filter((opt) => opts.includes(String(opt.value)))
            .map((opt) => opt.value);
          onChange({ type: 'enum', values: matches });
        }}
      >
        {(column.enumOptions ?? []).map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }

  if (t === 'boolean') {
    const v = value?.type === 'boolean' ? value.value : null;
    return (
      <select
        aria-label={`${placeholder} filter`}
        value={v === null ? '' : v ? 'true' : 'false'}
        onChange={(e) => {
          const raw = e.target.value;
          const next: boolean | null = raw === '' ? null : raw === 'true';
          onChange({ type: 'boolean', value: next });
        }}
      >
        <option value="">—</option>
        <option value="true">Так</option>
        <option value="false">Ні</option>
      </select>
    );
  }

  return null;
}
