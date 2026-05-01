/**
 * `<LiveBannerView />` — банер «↑ N нових записів».
 */

import type { ReactElement } from 'react';

export interface LiveBannerViewProps {
  count: number;
  onReveal: () => void;
  /** Текст: `(n) => '...'` для i18n. */
  format?: (count: number) => string;
}

export function LiveBannerView(props: LiveBannerViewProps): ReactElement | null {
  const { count, onReveal, format } = props;
  if (count <= 0) return null;
  const label = format
    ? format(count)
    : `↑ ${count} ${count === 1 ? 'новий запис' : 'нових записів'}`;
  return (
    <button type="button" className="ptk-live-banner" onClick={onReveal} aria-live="polite">
      {label}
    </button>
  );
}
