/**
 * Підписка на `PaginatorikaClient` через `useSyncExternalStore`.
 *
 * Повертає актуальний знімок `ClientState`. Використовується внутрішньо в
 * `usePaginatorika`.
 */

import type { ClientState, PaginatorikaClient } from '@paginatorika/client';
import type { Row } from '@paginatorika/core';
import { useCallback, useRef, useSyncExternalStore } from 'react';

export function useClientState<R extends Row = Row>(client: PaginatorikaClient<R>): ClientState<R> {
  // Кешуємо snapshot — повертаємо той самий об'єкт між викликами, поки
  // клієнт не згенерує `change`. Інакше `getSnapshot` повертатиме щоразу
  // новий `client.state` → нескінченні re-render'и.
  const cached = useRef<ClientState<R> | null>(null);
  if (cached.current === null) cached.current = client.state;

  const subscribe = useCallback(
    (cb: () => void) => {
      const off = client.on('change', (s) => {
        cached.current = s;
        cb();
      });
      return off;
    },
    [client],
  );
  const getSnapshot = useCallback(() => {
    if (cached.current === null) cached.current = client.state;
    return cached.current;
  }, [client]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
