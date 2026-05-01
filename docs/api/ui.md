# `@paginatorika/ui`

## `<DataGrid />`

Див. [Guide / DataGrid](/guide/ui-datagrid) — повний список props.

## Допоміжні компоненти

```tsx
import {
  DataGrid,
  LiveBannerView,
  EmptyState,
  ErrorState,
  SkeletonRows,
  buildFilterNode,
  emptyFilterCell,
} from '@paginatorika/ui';
```

| Компонент | Опис |
|---|---|
| `<LiveBannerView count={n} onClick={refetch} />` | banner «↑ N нових записів» |
| `<EmptyState />` | empty-стан |
| `<ErrorState error={err} onRetry={...} />` | error-стан |
| `<SkeletonRows count={10} />` | placeholder під час fetch |

## Стилі

```ts
import '@paginatorika/ui/styles.css';
```

Темізація — [Guide / Theming](/guide/ui-theming).
