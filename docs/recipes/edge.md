# Деплой на edge (Hono)

`@paginatorika/server` працює на Cloudflare Workers / Deno Deploy через адаптер Hono — за умови, що твій `postgres()` driver працює на edge (наприклад, `@neondatabase/serverless`).

## Cloudflare Workers + Neon

```ts
import { Hono } from 'hono';
import { neon } from '@neondatabase/serverless';
import { Paginatorika } from '@paginatorika/server';
import { honoAdapter } from '@paginatorika/server/adapters/hono';

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const sql = neon(env.DATABASE_URL);
    const ptk = new Paginatorika({
      sql,
      secret: env.PTK_SECRET,
      live: { mode: 'polling', intervalMs: 5_000 },   // на edge LISTEN недоступний
    });
    ptk.register({ /* ... */ });

    const app = new Hono();
    app.route('/api/ptk', honoAdapter(ptk));
    return app.fetch(req, env);
  },
};
```

## Caveats edge

- **Live**: `LISTEN/NOTIFY` потребує persistent-конекшну → недоступний. Use `polling`.
- **Connection pooling**: Neon pooler (PgBouncer transaction-mode) — нормально, RLS працює.
- **CPU limits**: важкі SQL можуть впертись у Workers CPU limit (50ms для free tier). Тримай SQL легким.
