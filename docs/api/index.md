# API Reference

paginatorika складається з 5 пакетів. Кожен має власну сторінку:

| Пакет | Розмір (gzip) | Вміст |
|---|---|---|
| [`@paginatorika/core`](./core)     | ~3 KB | типи, cursor codec, shape hash, validators |
| [`@paginatorika/server`](./server) | ~22 KB | SQL engine, registry, live, http-адаптери |
| [`@paginatorika/client`](./client) | ~6 KB | LRU, SSE, state, URL codec |
| [`@paginatorika/react`](./react)   | ~4 KB | provider, hooks, virtualizer |
| [`@paginatorika/ui`](./ui)         | ~14 KB | DataGrid, filter cells, banners |

Повний `.d.ts`-API згенеровано через TypeDoc — він живе у [./typedoc/](./typedoc/) (генерується у CI).
