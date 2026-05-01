/**
 * SSE-підписка з auto-reconnect (експоненційний backoff + jitter).
 *
 * `EventSource` ін'єктовний — у Node-середовищі тестів передається mock,
 * у браузері — глобальний `EventSource`.
 */

import type { LiveEvent } from '@paginatorika/core';

/**
 * Мінімальний контракт `EventSource`, що нам потрібен. Сумісний як з нативним
 * браузерним `EventSource`, так і з npm-пакетом `eventsource` для Node.
 */
export interface EventSourceLike {
  readonly readyState: number;
  close(): void;
  addEventListener(type: string, listener: (ev: { data: string }) => void): void;
  onerror: ((ev: unknown) => void) | null;
  onopen: ((ev: unknown) => void) | null;
}

export type EventSourceFactory = (url: string) => EventSourceLike;

export interface ReconnectOptions {
  /** Початкова затримка перед першим reconnect, ms. Default: 500. */
  initialDelayMs?: number;
  /** Верхня межа затримки, ms. Default: 30_000. */
  maxDelayMs?: number;
  /** Множник для експоненти. Default: 2. */
  factor?: number;
  /** Додавати випадковий джиттер (±25%). Default: true. */
  jitter?: boolean;
  /** Максимальна кількість послідовних спроб (0 = ∞). Default: 0. */
  maxAttempts?: number;
}

export interface SseSubscriberOptions {
  url: string;
  factory: EventSourceFactory;
  reconnect?: ReconnectOptions;
  onEvent: (ev: LiveEvent) => void;
  onError?: (err: Error) => void;
  onOpen?: () => void;
  /** Ін'єктований таймер (для тестів). Default — глобальний `setTimeout`. */
  setTimeoutFn?: (fn: () => void, ms: number) => unknown;
  clearTimeoutFn?: (id: unknown) => void;
  /** Ін'єктована функція для джиттеру (для детерміністичних тестів). */
  random?: () => number;
}

export class SseSubscriber {
  private es: EventSourceLike | null = null;
  private attempt = 0;
  private timer: unknown = null;
  private closed = false;
  private readonly opts: Required<ReconnectOptions>;
  private readonly setTimeoutFn: (fn: () => void, ms: number) => unknown;
  private readonly clearTimeoutFn: (id: unknown) => void;
  private readonly random: () => number;

  constructor(private readonly cfg: SseSubscriberOptions) {
    this.opts = {
      initialDelayMs: cfg.reconnect?.initialDelayMs ?? 500,
      maxDelayMs: cfg.reconnect?.maxDelayMs ?? 30_000,
      factor: cfg.reconnect?.factor ?? 2,
      jitter: cfg.reconnect?.jitter ?? true,
      maxAttempts: cfg.reconnect?.maxAttempts ?? 0,
    };
    this.setTimeoutFn =
      cfg.setTimeoutFn ?? ((fn, ms) => setTimeout(fn, ms) as unknown);
    this.clearTimeoutFn =
      cfg.clearTimeoutFn ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
    this.random = cfg.random ?? Math.random;
  }

  start(): void {
    if (this.closed) return;
    this.openConnection();
  }

  close(): void {
    this.closed = true;
    if (this.timer !== null) {
      this.clearTimeoutFn(this.timer);
      this.timer = null;
    }
    if (this.es) {
      try {
        this.es.close();
      } catch {
        /* ignore */
      }
      this.es = null;
    }
  }

  /** Поточна кількість невдалих спроб поспіль (0 після успіху). */
  get failedAttempts(): number {
    return this.attempt;
  }

  private openConnection(): void {
    let es: EventSourceLike;
    try {
      es = this.cfg.factory(this.cfg.url);
    } catch (err) {
      this.handleFailure(err);
      return;
    }
    this.es = es;

    es.onopen = () => {
      this.attempt = 0;
      this.cfg.onOpen?.();
    };

    es.addEventListener('event', (ev) => {
      try {
        const data = JSON.parse(ev.data) as LiveEvent;
        this.cfg.onEvent(data);
      } catch (err) {
        this.cfg.onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    });

    es.addEventListener('error', (ev) => {
      // Сервер прислав явну помилку через named-event "error"
      try {
        const payload = JSON.parse(ev.data) as { message?: string };
        this.cfg.onError?.(new Error(payload.message ?? 'sse server error'));
      } catch {
        this.cfg.onError?.(new Error('sse server error'));
      }
    });

    es.onerror = () => {
      // транспортна помилка — закриваємо, плануємо reconnect
      this.handleFailure(new Error('sse connection error'));
    };
  }

  private handleFailure(err: unknown): void {
    if (this.es) {
      try {
        this.es.close();
      } catch {
        /* ignore */
      }
      this.es = null;
    }
    this.cfg.onError?.(err instanceof Error ? err : new Error(String(err)));
    if (this.closed) return;
    this.attempt++;
    if (this.opts.maxAttempts > 0 && this.attempt > this.opts.maxAttempts) {
      this.closed = true;
      return;
    }
    const delay = this.computeDelay(this.attempt);
    this.timer = this.setTimeoutFn(() => {
      this.timer = null;
      this.openConnection();
    }, delay);
  }

  /** Повертає затримку перед спробою номер `attempt` (1-індекс). */
  computeDelay(attempt: number): number {
    const base = Math.min(
      this.opts.maxDelayMs,
      this.opts.initialDelayMs * this.opts.factor ** (attempt - 1),
    );
    if (!this.opts.jitter) return base;
    // ±25% jitter
    const jitter = base * 0.5 * (this.random() - 0.5);
    return Math.max(0, Math.round(base + jitter));
  }
}
