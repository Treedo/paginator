/** Сід ідентичний до express-react. */
import { sql } from './ptk.js';

const CLIENTS = 1_000;
const ORDERS = 100_000;
const BATCH = 5_000;

async function main(): Promise<void> {
  await sql.unsafe('TRUNCATE orders, clients RESTART IDENTITY CASCADE');

  const clientRows = Array.from({ length: CLIENTS }, (_, i) => ({ name: `Client #${i + 1}` }));
  await sql`INSERT INTO clients ${sql(clientRows, 'name')}`;

  const statuses = await sql<{ id: number }[]>`SELECT id FROM statuses ORDER BY id`;
  const statusIds = statuses.map((s) => s.id);

  for (let off = 0; off < ORDERS; off += BATCH) {
    const batch = Array.from({ length: Math.min(BATCH, ORDERS - off) }, (_, i) => {
      const n = off + i;
      return {
        client_id: 1 + (n % CLIENTS),
        status_id: statusIds[n % statusIds.length] ?? 1,
        total: Math.round(Math.random() * 100000) / 100,
        created_at: new Date(Date.now() - n * 60_000),
      };
    });
    await sql`INSERT INTO orders ${sql(batch, 'client_id', 'status_id', 'total', 'created_at')}`;
    process.stdout.write(`\r[seed] ${off + batch.length}/${ORDERS}`);
  }
  process.stdout.write('\n[seed] done.\n');
  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
