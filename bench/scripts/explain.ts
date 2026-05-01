/**
 * Дамп `EXPLAIN (ANALYZE, BUFFERS)` для двох стратегій на сторінці 100,000 —
 * для документації та CI-артефактів.
 */

import { writeFile } from 'node:fs/promises';
import { PAGE_SIZE, makeSql } from './config.js';

const DEEP = 100_000;

async function main(): Promise<void> {
  const sql = makeSql();
  const offset = (DEEP - 1) * PAGE_SIZE;

  const offsetPlan = await sql.unsafe(
    `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
       SELECT id, created_at FROM orders
       ORDER BY created_at DESC, id DESC
       LIMIT ${PAGE_SIZE} OFFSET ${offset};`,
  );

  // anchor для керсета
  const [a] = await sql<{ created_at: Date; id: number }[]>`
    SELECT created_at, id FROM orders
    ORDER BY created_at DESC, id DESC OFFSET ${offset - 1} LIMIT 1
  `;
  if (!a) throw new Error('no anchor');

  const keysetPlan = await sql.unsafe(
    `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
       SELECT id, created_at FROM orders
       WHERE (created_at, id) < ('${a.created_at.toISOString()}', ${a.id})
       ORDER BY created_at DESC, id DESC
       LIMIT ${PAGE_SIZE + 1};`,
  );

  const md = [
    `# EXPLAIN ANALYZE (page ${DEEP.toLocaleString()})`,
    '',
    '## Offset',
    '```',
    ...offsetPlan.map((r: Record<string, unknown>) => String(r['QUERY PLAN'])),
    '```',
    '',
    '## Keyset',
    '```',
    ...keysetPlan.map((r: Record<string, unknown>) => String(r['QUERY PLAN'])),
    '```',
    '',
  ].join('\n');

  await writeFile('explain.md', md);
  console.log('[explain] wrote explain.md');
  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
