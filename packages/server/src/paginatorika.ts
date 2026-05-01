/**
 * Головний клас `Paginatorika` — реєстрація запитів, виконання сторінок,
 * live-канал, advisor.
 */

import type { LiveEvent, PageRequest, PageResponse, Row } from '@paginatorika/core';
import { recommendIndexes, type IndexRecommendation } from './advisor/index-advisor.js';
import { executePage } from './engine.js';
import { LiveChannel } from './live/channel.js';
import { buildTriggerPlan, type BuildTriggersOptions, type TriggerPlan } from './live/triggers.js';
import { QueryRegistry } from './registry.js';
import type {
  PageContext,
  PaginatorikaConfig,
  PtkLogger,
  RegisteredQuery,
  RegisterOptions,
} from './types.js';

const DEFAULT_LOGGER: PtkLogger = {
  warn: (m) => console.warn(`[paginatorika] ${m}`),
  info: (m) => console.info(`[paginatorika] ${m}`),
  error: (m) => console.error(`[paginatorika] ${m}`),
};

export class Paginatorika {
  readonly registry = new QueryRegistry();
  readonly live: LiveChannel;
  readonly config: PaginatorikaConfig;
  readonly logger: PtkLogger;

  /** Чи доступне `pg_trgm`. Заповнюється в `init()`, або з config.extensions. */
  private hasTrgm: boolean;
  /** Чи доступне `hypopg`. */
  private hasHypopg: boolean;
  private initialized = false;

  constructor(config: PaginatorikaConfig) {
    if (!config || !config.sql) {
      throw new Error('Paginatorika: `sql` executor is required');
    }
    if (typeof config.secret !== 'string' || config.secret.length < 16) {
      throw new Error('Paginatorika: `secret` must be a string of ≥16 chars');
    }
    this.config = config;
    this.logger = config.logger ?? DEFAULT_LOGGER;
    this.live = new LiveChannel({
      sql: config.sql,
      ...(config.liveDebounceMs !== undefined ? { debounceMs: config.liveDebounceMs } : {}),
      logger: this.logger,
    });
    this.hasTrgm = config.extensions?.pg_trgm ?? false;
    this.hasHypopg = config.extensions?.hypopg ?? false;
  }

  register(opts: RegisterOptions): RegisteredQuery {
    return this.registry.register(opts);
  }

  /**
   * Опціональна ініціалізація: auto-detect розширень.
   * Якщо не викликати — використовуються значення з `config.extensions`.
   */
  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    if (this.config.extensions?.pg_trgm === undefined) {
      this.hasTrgm = await detectExtension(this.config, 'pg_trgm');
      if (!this.hasTrgm) {
        this.logger.warn('pg_trgm extension not found — `trgm` search mode will fallback to ILIKE');
      }
    }
    if (this.config.extensions?.hypopg === undefined) {
      this.hasHypopg = await detectExtension(this.config, 'hypopg');
    }
  }

  hasExtension(name: 'pg_trgm' | 'hypopg'): boolean {
    return name === 'pg_trgm' ? this.hasTrgm : this.hasHypopg;
  }

  /** Виконати запит сторінки. */
  async getPage<R extends Row = Row>(
    request: PageRequest,
    context?: PageContext,
  ): Promise<PageResponse<R>> {
    if (typeof request?.qid !== 'string') {
      throw new Error('Paginatorika.getPage: request.qid is required');
    }
    const query = this.registry.get(request.qid);
    return executePage<R>({
      config: this.config,
      query,
      request,
      ...(context !== undefined ? { context } : {}),
      hasTrgm: this.hasTrgm,
    });
  }

  /** Підписатися на live-події (для SSE-адаптера). */
  async subscribeLive(qid: string, handler: (events: LiveEvent[]) => void): Promise<() => Promise<void>> {
    this.registry.get(qid); // throw якщо не зареєстровано
    return this.live.subscribe(qid, handler);
  }

  /** Згенерувати рекомендації індексів для всіх зареєстрованих запитів. */
  recommendIndexes(): IndexRecommendation[] {
    return this.registry.list().flatMap((q) => recommendIndexes(q));
  }

  /** Згенерувати план тригерів для одного `qid`. */
  buildTriggers(qid: string, opts?: BuildTriggersOptions): TriggerPlan {
    return buildTriggerPlan(this.registry.get(qid), opts);
  }

  /** Розгорнути тригери у БД (виконує DDL з buildTriggers). */
  async installTriggers(qid: string, opts?: BuildTriggersOptions): Promise<void> {
    if (!this.config.sql.execute) {
      throw new Error('installTriggers: SqlExecutor.execute() is required');
    }
    const plan = this.buildTriggers(qid, opts);
    for (const stmt of plan.statements) {
      await this.config.sql.execute(stmt);
    }
  }

  /** Закрити всі live-підписки. */
  async close(): Promise<void> {
    await this.live.close();
  }
}

async function detectExtension(
  config: PaginatorikaConfig,
  name: string,
): Promise<boolean> {
  try {
    const rows = await config.sql.query<{ exists: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = $1) AS exists`,
      { parameters: [name] },
    );
    return rows[0]?.exists === true;
  } catch {
    return false;
  }
}
