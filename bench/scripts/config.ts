/**
 * Спільна конфігурація для всіх bench-скриптів.
 */
import postgres from 'postgres';

export const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgres://bench:bench@localhost:5444/bench';

export const TOTAL_ROWS = Number(process.env.BENCH_ROWS ?? 10_000_000);
export const PAGE_SIZE = Number(process.env.BENCH_PAGE ?? 50);
export const ITERATIONS = Number(process.env.BENCH_ITER ?? 10);

/** Глибини сторінок для тесту. */
export const DEPTHS = [1, 10, 100, 1_000, 10_000, 100_000];

export function makeSql(): ReturnType<typeof postgres> {
  return postgres(DATABASE_URL, { max: 4, idle_timeout: 20, prepare: false });
}
