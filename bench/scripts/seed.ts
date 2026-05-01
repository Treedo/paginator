/**
 * Сід 10M `orders` через `generate_series` — займає ~5–10 хв.
 *
 * Структура збігається з прикладом `examples/express-react`, тому ті самі
 * SQL-запити можна використовувати в обох контекстах.
 */

import { makeSql, TOTAL_ROWS } from './config.js';

async function main(): Promise<void> {
  const sql = makeSql();
  console.log('[seed] dropping & creating schema...');

  await sql.unsafe(`
    DROP TABLE IF EXISTS orders CASCADE;
    CREATE TABLE orders (
      id BIGSERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL,
      client_id BIGINT NOT NULL,
      total NUMERIC(10, 2) NOT NULL,
      status TEXT NOT NULL
    );
  `);

  console.log(`[seed] inserting ${TOTAL_ROWS.toLocaleString()} rows via generate_series...`);
  const start = Date.now();
  // generate_series у Postgres швидше за будь-який Node-loop
  await sql.unsafe(
    `INSERT INTO orders (created_at, client_id, total, status)
     SELECT
       now() - (g || ' seconds')::interval,
       1 + (g % 10000)::bigint,
       round((random() * 100000)::numeric, 2),
       (ARRAY['new','paid','shipped','cancelled'])[1 + (g % 4)]
     FROM generate_series(1, ${TOTAL_ROWS}) AS g;`,
  );
  console.log(`[seed] inserted in ${((Date.now() - start) / 1000).toFixed(1)}s`);

  console.log('[seed] creating index (created_at desc, id desc)...');
  await sql.unsafe(`CREATE INDEX orders_keyset ON orders (created_at DESC, id DESC);`);

  console.log('[seed] vacuum analyze...');
  await sql.unsafe(`VACUUM ANALYZE orders;`);

  await sql.end();
  console.log('[seed] done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
