# `@paginatorika/server`

## Класи

### `Paginatorika`

```ts
new Paginatorika({
  sql,                       // postgres() instance
  secret,                    // HMAC secret
  defaultPageSize?: 50,
  maxPageSize?: 500,
  statementTimeoutMs?: 5_000,
  live?: { mode: 'listen' | 'polling'; intervalMs?: number },
  advisor?: { useHypopg?: boolean },
});

ptk.register(spec): void
ptk.unregister(qid): void
ptk.fetchPage(req): Promise<PageResponse>
ptk.subscribeLive(qid, handler): () => void
ptk.installTriggers(): Promise<void>
ptk.runAdvisor({ explain? }): Promise<AdvisorReport>
ptk.close(): Promise<void>
```

### `QueryRegistry` / `RegistryError`

Низькорівневий доступ до зареєстрованих специфікацій.

## Builder primitives

```ts
import { sql, raw, join, compile } from '@paginatorika/server';

const fragment = sql`SELECT * FROM ${raw('orders')} WHERE id = ${42}`;
const compiled = compile(fragment);  // { sql: '...$1...', values: [42] }
```

## Compilers

```ts
import { compileFilter, compileSearch, buildKeysetPredicate, buildOrderBy } from '@paginatorika/server';
```

## Адаптери

```ts
import { httpCoreAdapter } from '@paginatorika/server/adapters/http';
import { expressAdapter }  from '@paginatorika/server/adapters/express';
import { fastifyPlugin }   from '@paginatorika/server/adapters/fastify';
import { honoAdapter }     from '@paginatorika/server/adapters/hono';
```

Усі адаптери приймають другим аргументом опції:

```ts
{
  basePath?: string;                 // default: '/'
  prepareSession?: (sql, req) => Promise<void>;   // RLS, SET LOCAL ...
  authorize?: (qid, req) => boolean | Promise<boolean>;
  rateLimit?: (req) => number;
}
```
