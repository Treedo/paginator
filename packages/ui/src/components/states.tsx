/**
 * Empty / Error плейсхолдери для DataGrid.
 */

import type { ReactElement, ReactNode } from 'react';

export function EmptyState(props: { message?: ReactNode }): ReactElement {
  return (
    <div className="ptk-state" role="status">
      <span>{props.message ?? 'Немає даних'}</span>
    </div>
  );
}

export function ErrorState(props: {
  error: Error;
  onRetry?: () => void;
}): ReactElement {
  return (
    <div className="ptk-state ptk-state-error" role="alert">
      <span>Помилка: {props.error.message}</span>
      {props.onRetry ? (
        <button type="button" onClick={props.onRetry}>
          Спробувати ще
        </button>
      ) : null}
    </div>
  );
}
