/**
 * Live channel — підписка на PostgreSQL `LISTEN/NOTIFY` та доставка
 * подій до підписників (SSE-адаптерів).
 *
 * Один процес = один логічний LISTEN на канал `ptk:<qid>`.
 * Усі підписники дістають копію подій з debounce-батчингом.
 */

import type { LiveEvent, Scalar } from '@paginatorika/core';
import type { LiveListener, PtkLogger, SqlExecutor } from '../types.js';

export interface LiveChannelOptions {
  sql: SqlExecutor;
  /** Дебаунс батчу подій (мс). Default: 50. */
  debounceMs?: number;
  logger?: PtkLogger;
}

type Subscriber = (events: LiveEvent[]) => void;

interface ChannelState {
  /** Активний listener від driver-а. */
  listener: LiveListener | null;
  /** Підписники цього `qid`. */
  subs: Set<Subscriber>;
  /** Накопичений батч до flush. */
  pending: LiveEvent[];
  /** Активний debounce-таймер. */
  timer: ReturnType<typeof setTimeout> | null;
  /** Дедуплікація: ключ = `${type}:${op}:${pk}`. */
  seen: Set<string>;
}

export class LiveChannel {
  private readonly opts: LiveChannelOptions;
  private readonly channels = new Map<string, ChannelState>();

  constructor(opts: LiveChannelOptions) {
    this.opts = opts;
  }

  /** Підписатися на події `qid`. Повертає функцію скасування. */
  async subscribe(qid: string, sub: Subscriber): Promise<() => Promise<void>> {
    let state = this.channels.get(qid);
    if (!state) {
      state = {
        listener: null,
        subs: new Set(),
        pending: [],
        timer: null,
        seen: new Set(),
      };
      this.channels.set(qid, state);
      await this.attach(qid, state);
    }
    state.subs.add(sub);

    return async () => {
      const s = this.channels.get(qid);
      if (!s) return;
      s.subs.delete(sub);
      if (s.subs.size === 0) {
        if (s.timer) clearTimeout(s.timer);
        if (s.listener) await s.listener.unlisten();
        this.channels.delete(qid);
      }
    };
  }

  /** Внутрішнє: підняти LISTEN для `qid`. */
  private async attach(qid: string, state: ChannelState): Promise<void> {
    if (!this.opts.sql.listen) {
      this.opts.logger?.warn?.(
        `live: SqlExecutor does not implement listen(), live updates disabled for "${qid}"`,
      );
      return;
    }
    const channel = `ptk:${qid}`;
    state.listener = await this.opts.sql.listen(channel, (payload: string) => {
      const event = parseEvent(qid, payload);
      if (event) this.enqueue(qid, state, event);
    });
  }

  /** Опублікувати подію вручну (для тестів / альтернативних транспортів). */
  publish(qid: string, event: LiveEvent): void {
    const state = this.channels.get(qid);
    if (!state) return;
    this.enqueue(qid, state, event);
  }

  private enqueue(qid: string, state: ChannelState, event: LiveEvent): void {
    const key = dedupKey(event);
    if (state.seen.has(key)) return;
    state.seen.add(key);
    state.pending.push(event);
    if (state.timer) return;
    const debounce = this.opts.debounceMs ?? 50;
    state.timer = setTimeout(() => this.flush(qid), debounce);
  }

  private flush(qid: string): void {
    const state = this.channels.get(qid);
    if (!state) return;
    const batch = state.pending;
    state.pending = [];
    state.seen.clear();
    state.timer = null;
    if (batch.length === 0) return;
    for (const sub of state.subs) {
      try {
        sub(batch);
      } catch (err) {
        this.opts.logger?.error?.(`live: subscriber threw: ${String(err)}`);
      }
    }
  }

  /** Закрити всі підписки. */
  async close(): Promise<void> {
    for (const [, state] of this.channels) {
      if (state.timer) clearTimeout(state.timer);
      if (state.listener) await state.listener.unlisten();
      state.subs.clear();
    }
    this.channels.clear();
  }
}

function dedupKey(e: LiveEvent): string {
  if (e.type === 'shape-stale') return `shape:${e.qid}`;
  const pk = Array.isArray(e.pk) ? (e.pk as Scalar[]).join('|') : String(e.pk);
  return `inv:${e.op}:${pk}`;
}

function parseEvent(qid: string, payload: string): LiveEvent | null {
  try {
    const parsed = JSON.parse(payload) as Partial<LiveEvent> & { op?: string };
    if (parsed && parsed.type === 'shape-stale') {
      return { type: 'shape-stale', qid };
    }
    if (
      parsed &&
      parsed.type === 'invalidate' &&
      (parsed.op === 'INSERT' || parsed.op === 'UPDATE' || parsed.op === 'DELETE') &&
      'pk' in parsed
    ) {
      return {
        type: 'invalidate',
        qid,
        pk: parsed.pk as Scalar | Scalar[],
        op: parsed.op,
      };
    }
    return null;
  } catch {
    return null;
  }
}
