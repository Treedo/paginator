/**
 * Index Advisor: на основі sort/filter/search-колонок генерує
 * рекомендації `CREATE INDEX` і (опційно) перевіряє їх через `hypopg`.
 */

import type { RegisteredQuery, SqlExecutor } from '../types.js';

export interface IndexRecommendation {
  qid: string;
  /** Логічна назва, наприклад `idx_orders_full_created_at_desc_id_asc`. */
  name: string;
  /** Готовий до виконання DDL. */
  ddl: string;
  /** Причина рекомендації. */
  reason: string;
}

/**
 * Згенерувати рекомендовані індекси для запиту.
 *
 * Стратегія:
 *  - composite index на (sort_cols + pk) — для keyset;
 *  - окремі індекси на filterable колонки (b-tree);
 *  - GIN-індекс для searchable колонок з gin_trgm_ops (якщо `pg_trgm`).
 *
 * УВАГА: ми НЕ знаємо точну таблицю-джерело (запит — довільний SELECT).
 * Тому indexи групуємо по `liveSources` якщо вони є; інакше повертаємо
 * лише textual-recommendation з підказкою юзеру вручну створити індекс
 * по виражених колонках.
 */
export function recommendIndexes(query: RegisteredQuery): IndexRecommendation[] {
  const recs: IndexRecommendation[] = [];
  const sources = query.liveSources ?? [];
  if (sources.length === 0) {
    // Текстова рекомендація.
    recs.push({
      qid: query.id,
      name: `manual_${query.id}`,
      ddl: '-- declare liveSources in register() to get concrete CREATE INDEX suggestions',
      reason: 'no liveSources declared',
    });
    return recs;
  }

  // Композитний індекс для keyset на першому source-і (евристика).
  const primary = sources[0] as string;
  const keysetCols = [
    ...[...query.sortableSet].slice(0, 2),
    ...query.pkDefs.map((p) => p.name),
  ];
  if (keysetCols.length > 0) {
    recs.push({
      qid: query.id,
      name: `idx_${primary}_${query.id.replace(/\./g, '_')}_keyset`,
      ddl: `CREATE INDEX IF NOT EXISTS "idx_${primary}_keyset" ON "${primary}" (${keysetCols.map(c => `"${c}"`).join(', ')});`,
      reason: 'keyset pagination on sort + pk',
    });
  }

  // По одному індексу на filterable колонку.
  for (const col of query.filterableSet) {
    recs.push({
      qid: query.id,
      name: `idx_${primary}_${col}`,
      ddl: `CREATE INDEX IF NOT EXISTS "idx_${primary}_${col}" ON "${primary}" ("${col}");`,
      reason: `filter on "${col}"`,
    });
  }

  // GIN trgm для searchable.
  for (const col of query.searchableSet) {
    recs.push({
      qid: query.id,
      name: `idx_${primary}_${col}_trgm`,
      ddl: `CREATE INDEX IF NOT EXISTS "idx_${primary}_${col}_trgm" ON "${primary}" USING gin ("${col}" gin_trgm_ops);`,
      reason: `search on "${col}" (requires pg_trgm)`,
    });
  }

  return recs;
}

/**
 * Опційна перевірка через `hypopg`: створює гіпотетичний індекс і
 * повертає `EXPLAIN` для прикладного запиту.
 */
export async function explainWithHypopg(
  sql: SqlExecutor,
  ddl: string,
  exampleQuery: string,
): Promise<string[]> {
  if (!sql.execute) {
    throw new Error('advisor: SqlExecutor.execute() required for hypopg integration');
  }
  // hypopg оперує з оригінальним DDL (без IF NOT EXISTS).
  const cleaned = ddl.replace(/IF NOT EXISTS\s+/i, '');
  await sql.execute(`SELECT hypopg_reset();`);
  await sql.execute(`SELECT hypopg_create_index(${quote(cleaned)});`);
  const rows = await sql.query<{ 'QUERY PLAN': string }>(
    `EXPLAIN ${exampleQuery}`,
    { parameters: [] },
  );
  return rows.map((r) => r['QUERY PLAN']);
}

function quote(s: string): string {
  return `'${s.replace(/'/g, "''")}'`;
}
