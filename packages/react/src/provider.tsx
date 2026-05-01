/**
 * `<PaginatorikaProvider />` — корневий провайдер конфігурації.
 *
 * Передає `endpoint`, `headers`, `fetch`/`eventSource` та дефолтні опції
 * вниз по дереву через React Context.
 *
 * @example
 * ```tsx
 * <PaginatorikaProvider endpoint="/api/ptk" headers={{ authorization: token }}>
 *   <App />
 * </PaginatorikaProvider>
 * ```
 */

import type { ReactNode } from 'react';
import { PaginatorikaContext, type PaginatorikaContextValue } from './context.js';

export interface PaginatorikaProviderProps extends PaginatorikaContextValue {
  children: ReactNode;
}

export function PaginatorikaProvider(props: PaginatorikaProviderProps): JSX.Element {
  const { children, ...value } = props;
  return <PaginatorikaContext.Provider value={value}>{children}</PaginatorikaContext.Provider>;
}
