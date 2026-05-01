/**
 * Генерація PG-тригерів `pg_notify('ptk:<qid>', payload)` для
 * `liveSources` зареєстрованого запиту.
 *
 * Формат payload:
 *   { type: 'invalidate', op: 'INSERT'|'UPDATE'|'DELETE', pk: <id> }
 */

import { assertQid, assertSimpleName } from '../identifier.js';
import type { RegisteredQuery } from '../types.js';

export interface TriggerPlan {
  /** SQL-вирази для виконання у транзакції (CREATE FUNCTION + CREATE TRIGGER). */
  statements: string[];
  /** Канал, який слухатиме live channel. */
  channel: string;
}

export interface BuildTriggersOptions {
  /** Назва PK-колонки в JSON-payload (default: 'id'). */
  pkColumn?: string;
}

/** Згенерувати CREATE FUNCTION + CREATE TRIGGER для всіх liveSources. */
export function buildTriggerPlan(
  query: RegisteredQuery,
  opts: BuildTriggersOptions = {},
): TriggerPlan {
  assertQid(query.id);
  const channel = `ptk:${query.id}`;
  const pkCol = opts.pkColumn ?? 'id';
  assertSimpleName(pkCol, 'pk column');

  const fnName = `ptk_notify_${query.id.replace(/\./g, '_')}`;
  assertSimpleName(fnName, 'function name');

  const statements: string[] = [];

  // Функція. Використовуємо `format()` + `quote_literal()` всередині PL/pgSQL —
  // без shell-інжекції.
  statements.push(`
CREATE OR REPLACE FUNCTION ${fnName}() RETURNS trigger AS $$
DECLARE
  rec RECORD;
  pk_val text;
BEGIN
  IF (TG_OP = 'DELETE') THEN
    rec := OLD;
  ELSE
    rec := NEW;
  END IF;
  EXECUTE format('SELECT ($1).%I::text', ${quote(pkCol)}) INTO pk_val USING rec;
  PERFORM pg_notify(
    ${quote(channel)},
    json_build_object('type', 'invalidate', 'op', TG_OP, 'pk', pk_val)::text
  );
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
`.trim());

  for (const source of query.liveSources ?? []) {
    assertSimpleName(source, 'live source table');
    const trigName = `ptk_${query.id.replace(/\./g, '_')}_${source}`;
    assertSimpleName(trigName, 'trigger name');
    statements.push(
      `DROP TRIGGER IF EXISTS ${trigName} ON ${quoteIdent(source)};`,
    );
    statements.push(`
CREATE TRIGGER ${trigName}
AFTER INSERT OR UPDATE OR DELETE ON ${quoteIdent(source)}
FOR EACH ROW EXECUTE FUNCTION ${fnName}();
`.trim());
  }

  return { statements, channel };
}

function quoteIdent(name: string): string {
  return `"${name}"`;
}

function quote(s: string): string {
  return `'${s.replace(/'/g, "''")}'`;
}
