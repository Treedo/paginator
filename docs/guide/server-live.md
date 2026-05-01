# Live-канал

paginatorika використовує PostgreSQL `LISTEN/NOTIFY` + SSE. Без полінгу.

## Як це влаштовано

1. `register({ liveSources: ['orders'] })` → `Paginatorika.installTriggers()` створює:
   ```sql
   CREATE TRIGGER ptk_orders_live
   AFTER INSERT OR UPDATE OR DELETE ON orders
   FOR EACH ROW EXECUTE FUNCTION ptk_notify('orders.full');
   ```
2. Функція `ptk_notify` робить `pg_notify('ptk:orders.full', json_build_object('op', TG_OP, 'pk', NEW.id)::text)`.
3. На стороні Node — один `LISTEN ptk:orders.full` на процес (через `postgres.listen`).
4. Channel дедуплікує + батчить події (debounce 50 ms) → пуш у SSE-канал.
5. Клієнт (`@paginatorika/client`) точково інвалідує кеш або показує banner.

## Встановлення тригерів

```ts
await ptk.installTriggers();   // ідемпотентно
```

Можна викликати в startup-скрипті або як окрему міграцію.

## Опція `live` на клієнті

```tsx
<DataGrid qid="orders.full" live />
```

При `live={true}` клієнт відкриває SSE-канал автоматично і:
- При `op: 'UPDATE'` — оновлює рядок у поточній сторінці без re-fetch.
- При `op: 'INSERT'` — інкрементує counter «↑ N нових записів» (banner).
- При `op: 'DELETE'` — прибирає рядок із UI.

## Polling fallback

Якщо `LISTEN/NOTIFY` недоступний (наприклад, з'єднання через PgBouncer transaction-pool), увімкни:

```ts
new Paginatorika({ sql, live: { mode: 'polling', intervalMs: 5_000 } });
```
