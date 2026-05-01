/**
 * Головний бенчмарк: для кожної глибини виконує `ITERATIONS` прогонів
 * двома стратегіями (offset, keyset) та усереднює час.
 *
 * Виводить:
 *  - results.json — сирі дані (мс)
 *  - results.md   — markdown-таблиця для docs
 */

import { writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { DEPTHS, ITERATIONS, PAGE_SIZE, makeSql } from './config.js';

interface Row {
  id: number;
  created_at: Date;
  client_id: number;
  total: string;
  status: string;
}

interface DepthResult {
  depth: number;
  offsetMs: number;
  offsetStd: number;
  keysetMs: number;
  keysetStd: number;
  speedup: number;
}

async function timed<T>(fn: () => Promise<T>, n: number): Promise<{ avg: number; std: number }> {
  const samples: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = performance.now();
    await fn();
    samples.push(performance.now() - t);
  }
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  const variance = samples.reduce((a, b) => a + (b - avg) ** 2, 0) / samples.length;
  return { avg, std: Math.sqrt(variance) };
}

async function offsetPage(sql: ReturnType<typeof makeSql>, depth: number): Promise<Row[]> {
  const offset = (depth - 1) * PAGE_SIZE;
  return sql<Row[]>`
    SELECT id, created_at, client_id, total, status
    FROM orders
    ORDER BY created_at DESC, id DESC
    LIMIT ${PAGE_SIZE} OFFSET ${offset}
  `;
}

async function keysetPage(sql: ReturnType<typeof makeSql>, depth: number): Promise<Row[]> {
  // Симулюємо "глибину": спочатку дістаємо anchor через offset (один раз, поза вимірюванням).
  // Тут — той самий керсет, який реально виконав би paginatorika.
  const anchorOffset = (depth - 1) * PAGE_SIZE - 1;
  if (anchorOffset < 0) {
    return sql<Row[]>`
      SELECT id, created_at, client_id, total, status
      FROM orders ORDER BY created_at DESC, id DESC LIMIT ${PAGE_SIZE + 1}
    `;
  }
  // anchor (поза вимірюванням, керсет використав би курсор)
  const [a] = await sql<Row[]>`
    SELECT created_at, id FROM orders
    ORDER BY created_at DESC, id DESC OFFSET ${anchorOffset} LIMIT 1
  `;
  if (!a) return [];
  return sql<Row[]>`
    SELECT id, created_at, client_id, total, status
    FROM orders
    WHERE (created_at, id) < (${a.created_at}, ${a.id})
    ORDER BY created_at DESC, id DESC
    LIMIT ${PAGE_SIZE + 1}
  `;
}

async function warmup(sql: ReturnType<typeof makeSql>): Promise<void> {
  await sql`SELECT 1`;
  await offsetPage(sql, 1);
  await keysetPage(sql, 1);
}

async function main(): Promise<void> {
  const sql = makeSql();
  console.log(`[bench] page=${PAGE_SIZE}, iter=${ITERATIONS}`);
  await warmup(sql);

  const results: DepthResult[] = [];
  for (const depth of DEPTHS) {
    process.stdout.write(`  depth=${depth.toString().padStart(7)} ... `);
    const off = await timed(() => offsetPage(sql, depth), ITERATIONS);
    const ks = await timed(() => keysetPage(sql, depth), ITERATIONS);
    const r: DepthResult = {
      depth,
      offsetMs: round(off.avg),
      offsetStd: round(off.std),
      keysetMs: round(ks.avg),
      keysetStd: round(ks.std),
      speedup: round(off.avg / ks.avg, 1),
    };
    results.push(r);
    console.log(`offset=${r.offsetMs}ms  keyset=${r.keysetMs}ms  ×${r.speedup}`);
  }

  await writeFile('results.json', JSON.stringify({ pageSize: PAGE_SIZE, iterations: ITERATIONS, results }, null, 2));
  await writeFile('results.md', toMarkdown(results));
  console.log('[bench] wrote results.json + results.md');

  await sql.end();
}

function round(n: number, p = 2): number {
  const m = 10 ** p;
  return Math.round(n * m) / m;
}

function toMarkdown(results: DepthResult[]): string {
  const lines = [
    '| Сторінка | OFFSET (ms) | keyset (ms) | Прискорення |',
    '|---:|---:|---:|---:|',
  ];
  for (const r of results) {
    lines.push(`| ${r.depth.toLocaleString()} | ${r.offsetMs} ± ${r.offsetStd} | ${r.keysetMs} ± ${r.keysetStd} | ${r.speedup}× |`);
  }
  return lines.join('\n') + '\n';
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
