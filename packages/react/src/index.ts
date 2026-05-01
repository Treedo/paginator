/**
 * @paginatorika/react
 *
 * React-хуки поверх `@paginatorika/client`:
 *
 * - `<PaginatorikaProvider>` — глобальна конфігурація (endpoint, headers, ...).
 * - `usePaginatorika({ qid, columns, ... })` — headless-хук зі станом, сетерами
 *   та live-banner.
 * - `useGridVirtualizer(...)` — опціональна обгортка над TanStack Virtual.
 */

export const VERSION = '0.0.0';

export { PaginatorikaProvider, type PaginatorikaProviderProps } from './provider.js';
export {
  PaginatorikaContext,
  type PaginatorikaContextValue,
  usePaginatorikaContext,
} from './context.js';
export { useClientState } from './use-client-state.js';
export {
  type LiveBanner,
  usePaginatorika,
  type UsePaginatorikaOptions,
  type UsePaginatorikaResult,
} from './use-paginatorika.js';
export {
  useGridVirtualizer,
  type UseGridVirtualizerOptions,
  type Virtualizer,
} from './use-virtualizer.js';
