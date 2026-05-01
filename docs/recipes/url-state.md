# URL state

Збереження фільтрів/сортування/пошуку в URL — для shareable-посилань.

## React приклад

```tsx
import { useEffect } from 'react';
import { useClientState } from '@paginatorika/react';
import { useSearchParams } from 'react-router-dom';

function SyncUrl() {
  const state = useClientState();
  const [, setParams] = useSearchParams();

  useEffect(() => {
    const ptk = state.client.encodeUrlState();
    setParams({ ptk }, { replace: true });
  }, [state.shape]);

  return null;
}
```

## Hydration з URL

```tsx
<PaginatorikaProvider endpoint="/api/ptk" initialUrlState={location.search}>
  <App />
</PaginatorikaProvider>
```
