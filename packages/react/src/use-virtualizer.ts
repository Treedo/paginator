/**
 * `useGridVirtualizer` — тонка обгортка над `@tanstack/react-virtual`.
 *
 * Опціональна: `@tanstack/react-virtual` — peer-залежність. Якщо пакет не
 * встановлений у consumer-проєкті, цей хук не імпортується.
 *
 * @example
 * ```tsx
 * const parentRef = useRef<HTMLDivElement>(null);
 * const v = useGridVirtualizer({ count: rows.length, parentRef, estimateSize: 36 });
 * ```
 */

import { type Virtualizer, useVirtualizer } from '@tanstack/react-virtual';
import type { RefObject } from 'react';

export interface UseGridVirtualizerOptions {
  /** Загальна кількість елементів (зазвичай `rows.length`). */
  count: number;
  /** Ref на скрол-контейнер. */
  parentRef: RefObject<HTMLElement>;
  /** Висота одного рядка (px). Може бути функцією `(index) => height`. */
  estimateSize: number | ((index: number) => number);
  /** Кількість рядків поза вʼюпортом для preloading. Default: 8. */
  overscan?: number;
  /** Горизонтальний режим (Default: false). */
  horizontal?: boolean;
  /**
   * Початковий розмір контейнера (для SSR / jsdom, де `getBoundingClientRect`
   * повертає нулі). Default: `{ width: 800, height: 400 }`.
   */
  initialRect?: { width: number; height: number };
}

export function useGridVirtualizer(
  opts: UseGridVirtualizerOptions,
): Virtualizer<HTMLElement, Element> {
  const {
    count,
    parentRef,
    estimateSize,
    overscan = 8,
    horizontal = false,
    initialRect = { width: 800, height: 400 },
  } = opts;
  return useVirtualizer({
    count,
    getScrollElement: () => parentRef.current,
    estimateSize: typeof estimateSize === 'function' ? estimateSize : () => estimateSize,
    overscan,
    horizontal,
    initialRect,
    // У SSR / jsdom getBoundingClientRect повертає нулі. Якщо реальний rect
    // після монтування все ще 0 — використовуємо `initialRect` як fallback.
    observeElementRect: (instance, cb) => {
      const el = instance.scrollElement as HTMLElement | null;
      const measure = () => {
        const r = el?.getBoundingClientRect();
        const width = r && r.width > 0 ? r.width : initialRect.width;
        const height = r && r.height > 0 ? r.height : initialRect.height;
        cb({ width, height });
      };
      measure();
      if (typeof ResizeObserver === 'undefined' || !el) {
        return () => undefined;
      }
      const ro = new ResizeObserver(() => measure());
      ro.observe(el);
      return () => ro.disconnect();
    },
  });
}

export type { Virtualizer } from '@tanstack/react-virtual';
