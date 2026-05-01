/**
 * Опис колонки для `<DataGrid />`.
 *
 * Базова інформація про колонку: `id`, заголовок, ширина, тип фільтра,
 * акcесор значення та кастомний рендер. Тип фільтра визначає, який inline-
 * input буде показано в шапці.
 */

import type { Row, Scalar } from '@paginatorika/core';
import type { ReactNode } from 'react';

export type DataGridFilterType = 'none' | 'text' | 'number' | 'range' | 'date' | 'enum' | 'boolean';

export interface DataGridEnumOption {
  label: string;
  value: Scalar;
}

export interface DataGridColumn<R extends Row = Row> {
  /** Унікальний id колонки (відповідає назві в `columns` register). */
  id: string;
  /** Заголовок (string або кастомний ReactNode). */
  header: ReactNode;
  /** Стартова ширина в px. Default: 150. */
  width?: number;
  /** Мінімальна ширина при resize. Default: 60. */
  minWidth?: number;
  /** Чи можна сортувати клікнувши по шапці. Default: true. */
  sortable?: boolean;
  /** Тип inline-фільтра в шапці. Default: 'none'. */
  filter?: DataGridFilterType;
  /** Опції для `filter: 'enum'`. */
  enumOptions?: DataGridEnumOption[];
  /** Кастомний рендер ячейки. Default: `String(value)`. */
  render?: (value: unknown, row: R) => ReactNode;
  /** Аcessor значення. Default: `row[id]`. */
  accessor?: (row: R) => unknown;
}
