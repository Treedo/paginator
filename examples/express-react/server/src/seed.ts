/**
 * Сід: 1,000 клієнтів та 100,000 замовлень для прикладу.
 *
 * Запуск:
 *   pnpm seed
 */

import { sql } from './ptk.js';

const CLIENTS = 1_000;
const ORDERS = 100_000;
const BATCH = 5_000;

async function main(): Promise<void> {
  console.log('[seed] truncating...');
  await sql.unsafe('TRUNCATE orders, clients RESTART IDENTITY CASCADE');

  console.log(`[seed] inserting ${CLIENTS} clients...`);
  const clientRows = Array.from({ length: CLIENTS }, (_, i) => ({
    name: `Client #${i + 1} ${randomWord()}`,
  }));
  await sql`INSERT INTO clients ${sql(clientRows, 'name')}`;

  const statuses = await sql<{ id: number }[]>`SELECT id FROM statuses ORDER BY id`;
  const statusIds = statuses.map((s) => s.id);

  console.log(`[seed] inserting ${ORDERS} orders in batches of ${BATCH}...`);
  for (let offset = 0; offset < ORDERS; offset += BATCH) {
    const batch = Array.from({ length: Math.min(BATCH, ORDERS - offset) }, (_, i) => {
      const n = offset + i;
      return {
        client_id: 1 + (n % CLIENTS),
        status_id: statusIds[n % statusIds.length] ?? 1,
        total: Math.round(Math.random() * 100000) / 100,
        created_at: new Date(Date.now() - n * 60_000),
      };
    });
    await sql`INSERT INTO orders ${sql(batch, 'client_id', 'status_id', 'total', 'created_at')}`;
    process.stdout.write(`\r[seed] ${offset + batch.length}/${ORDERS}`);
  }
  process.stdout.write('\n');

  console.log('[seed] done.');
  await sql.end();
}

function randomWord(): string {
  const w = ['Acme', 'Globex', 'Soylent', 'Initech', 'Umbrella', 'Stark', 'Wayne', 'Tyrell'];
  return w[Math.floor(Math.random() * w.length)] ?? 'Co';
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
