/**
 * Адаптер для `postgres` (porsager) → `SqlExecutor`.
 *
 * Цей файл імпортує тип з `postgres` лише для типізації; runtime-залежність
 * від `postgres` пакета — peer (опціонально).
 */

import type { LiveListener, SqlExecOptions, SqlExecutor } from '../types.js';

/**
 * Мінімальний інтерфейс, який ми використовуємо від `postgres` (porsager).
 * Не імпортуємо реальний `Sql` тип — щоб уникнути hard-залежності.
 */
export interface PostgresSqlLike {
  unsafe<T>(query: string, parameters?: readonly unknown[]): Promise<T[]> & {
    catch: <U>(fn: (e: unknown) => U) => Promise<T[] | U>;
  };
  begin<T>(
    fn: (tx: PostgresSqlLike) => T | Promise<T>,
  ): Promise<Awaited<T>>;
  listen?: (
    channel: string,
    onNotify: (payload: string) => void,
  ) => Promise<{ unlisten: () => Promise<void> }>;
}

export interface PostgresExecutorOptions {
  /** За замовчуванням true: для кожного `query()` обгортати в транзакцію
   *  щоб `SET LOCAL statement_timeout` діяв. */
  alwaysTransactional?: boolean;
}

/** Створити `SqlExecutor` з postgres-instance. */
export function createPostgresExecutor(
  pg: PostgresSqlLike,
  opts: PostgresExecutorOptions = {},
): SqlExecutor {
  const wrap = opts.alwaysTransactional ?? true;

  const exec: SqlExecutor = {
    async query<R>(text: string, options: SqlExecOptions): Promise<R[]> {
      const needsTx =
        wrap || options.statementTimeoutMs !== undefined || options.role !== undefined;

      if (!needsTx) {
        return pg.unsafe<R>(text, options.parameters);
      }
      return pg.begin(async (tx) => {
        if (options.role !== undefined) {
          // Лапки не використовуємо щоб роль не була зарезервованим словом;
          // довіряємо що роль валідована вище.
          await tx.unsafe(`SET LOCAL ROLE ${quoteRole(options.role)}`);
        }
        if (options.statementTimeoutMs !== undefined) {
          await tx.unsafe(`SET LOCAL statement_timeout = ${Number(options.statementTimeoutMs) | 0}`);
        }
        return tx.unsafe<R>(text, options.parameters);
      });
    },
    async execute(text: string): Promise<void> {
      await pg.unsafe(text);
    },
  };

  if (pg.listen) {
    exec.listen = async (channel: string, onNotify): Promise<LiveListener> => {
      const sub = await (pg.listen as NonNullable<typeof pg.listen>)(channel, onNotify);
      return { unlisten: () => sub.unlisten() };
    };
  }

  return exec;
}

/** Quote PG-role identifier. Дозволено `[a-zA-Z_][a-zA-Z0-9_]*`. */
function quoteRole(role: string): string {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(role) || role.length > 63) {
    throw new Error(`postgres-adapter: invalid role "${role}"`);
  }
  return `"${role}"`;
}
