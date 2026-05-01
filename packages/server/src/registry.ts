/**
 * Registry — store зареєстрованих SQL-запитів за `qid`.
 */

import { assertColumnExpr, assertQid, assertSimpleName, assertSqlType } from './identifier.js';
import type { RegisteredQuery, RegisterOptions } from './types.js';

export class RegistryError extends Error {
  override readonly name = 'RegistryError';
}

export class QueryRegistry {
  private readonly map = new Map<string, RegisteredQuery>();

  register(opts: RegisterOptions): RegisteredQuery {
    assertQid(opts.id);
    if (this.map.has(opts.id)) {
      throw new RegistryError(`qid "${opts.id}" already registered`);
    }
    if (typeof opts.sql !== 'string' || opts.sql.trim().length === 0) {
      throw new RegistryError(`qid "${opts.id}": sql must be a non-empty string`);
    }
    if (!Array.isArray(opts.primaryKey) || opts.primaryKey.length === 0) {
      throw new RegistryError(`qid "${opts.id}": primaryKey must be non-empty array`);
    }
    if (!opts.columns || typeof opts.columns !== 'object') {
      throw new RegistryError(`qid "${opts.id}": columns must be an object`);
    }

    const filterable = new Set<string>();
    const sortable = new Set<string>();
    const searchable = new Set<string>();

    for (const [name, def] of Object.entries(opts.columns)) {
      assertSimpleName(name, 'column name');
      if (!def || typeof def !== 'object') {
        throw new RegistryError(`column "${name}": invalid definition`);
      }
      assertColumnExpr(def.expr);
      assertSqlType(def.type);
      if (def.filterable) filterable.add(name);
      if (def.sortable) sortable.add(name);
      if (def.searchable) searchable.add(name);
    }

    const pkDefs = opts.primaryKey.map((name) => {
      const def = opts.columns[name];
      if (!def) {
        throw new RegistryError(
          `qid "${opts.id}": primaryKey column "${name}" must be declared in columns`,
        );
      }
      return { name, def };
    });

    const reg: RegisteredQuery = {
      ...opts,
      filterableSet: filterable,
      sortableSet: sortable,
      searchableSet: searchable,
      pkDefs,
    };
    this.map.set(opts.id, reg);
    return reg;
  }

  get(qid: string): RegisteredQuery {
    const q = this.map.get(qid);
    if (!q) throw new RegistryError(`qid "${qid}" is not registered`);
    return q;
  }

  has(qid: string): boolean {
    return this.map.has(qid);
  }

  list(): RegisteredQuery[] {
    return [...this.map.values()];
  }
}
