import { describe, expect, it, vi } from 'vitest';
import type { EventSourceLike } from '../sse.js';
import { SseSubscriber } from '../sse.js';

class MockEventSource implements EventSourceLike {
  static instances: MockEventSource[] = [];
  readyState = 0;
  onerror: ((ev: unknown) => void) | null = null;
  onopen: ((ev: unknown) => void) | null = null;
  private listeners: Record<string, Array<(ev: { data: string }) => void>> = {};
  closed = false;
  constructor(public url: string) {
    MockEventSource.instances.push(this);
  }
  close(): void {
    this.closed = true;
  }
  addEventListener(type: string, listener: (ev: { data: string }) => void): void {
    (this.listeners[type] ??= []).push(listener);
  }
  emit(type: string, data: unknown): void {
    const list = this.listeners[type];
    if (!list) return;
    for (const fn of list) fn({ data: JSON.stringify(data) });
  }
  emitRaw(type: string, data: string): void {
    const list = this.listeners[type];
    if (!list) return;
    for (const fn of list) fn({ data });
  }
  triggerError(): void {
    this.onerror?.({});
  }
  triggerOpen(): void {
    this.onopen?.({});
  }
}

function makeFakeTimers() {
  type Pending = { fn: () => void; ms: number; id: number };
  let pending: Pending[] = [];
  let nextId = 1;
  return {
    set: (fn: () => void, ms: number) => {
      const id = nextId++;
      pending.push({ fn, ms, id });
      return id;
    },
    clear: (id: unknown) => {
      pending = pending.filter((p) => p.id !== id);
    },
    flush: () => {
      const items = pending;
      pending = [];
      for (const it of items) it.fn();
    },
    pending: () => pending.slice(),
  };
}

describe('SseSubscriber', () => {
  it('відкриває з\'єднання і парсить event', () => {
    MockEventSource.instances = [];
    const events: unknown[] = [];
    const sub = new SseSubscriber({
      url: '/live?qid=x',
      factory: (u) => new MockEventSource(u),
      onEvent: (ev) => events.push(ev),
      reconnect: { jitter: false },
    });
    sub.start();
    const inst = MockEventSource.instances[0]!;
    inst.triggerOpen();
    inst.emit('event', { type: 'invalidate', qid: 'x', pk: 1, op: 'INSERT' });
    expect(events).toHaveLength(1);
    expect((events[0] as { qid: string }).qid).toBe('x');
    sub.close();
    expect(inst.closed).toBe(true);
  });

  it('обробляє некоректний JSON через onError', () => {
    MockEventSource.instances = [];
    const errs: Error[] = [];
    const sub = new SseSubscriber({
      url: '/live',
      factory: (u) => new MockEventSource(u),
      onEvent: () => {},
      onError: (e) => errs.push(e),
    });
    sub.start();
    const inst = MockEventSource.instances[0]!;
    inst.emitRaw('event', '{ broken');
    expect(errs.length).toBeGreaterThan(0);
    sub.close();
  });

  it('обробляє server-sent event "error"', () => {
    MockEventSource.instances = [];
    const errs: Error[] = [];
    const sub = new SseSubscriber({
      url: '/live',
      factory: (u) => new MockEventSource(u),
      onEvent: () => {},
      onError: (e) => errs.push(e),
    });
    sub.start();
    const inst = MockEventSource.instances[0]!;
    inst.emit('error', { message: 'qid not found' });
    expect(errs[0]?.message).toBe('qid not found');
    inst.emitRaw('error', 'not json');
    expect(errs[1]?.message).toBe('sse server error');
    sub.close();
  });

  it('переплановує reconnect з backoff', () => {
    MockEventSource.instances = [];
    const timers = makeFakeTimers();
    const sub = new SseSubscriber({
      url: '/live',
      factory: (u) => new MockEventSource(u),
      onEvent: () => {},
      reconnect: { initialDelayMs: 100, factor: 2, jitter: false },
      setTimeoutFn: timers.set,
      clearTimeoutFn: timers.clear,
    });
    sub.start();
    expect(MockEventSource.instances).toHaveLength(1);
    MockEventSource.instances[0]!.triggerError();
    expect(timers.pending()[0]?.ms).toBe(100);
    timers.flush();
    expect(MockEventSource.instances).toHaveLength(2);
    MockEventSource.instances[1]!.triggerError();
    expect(timers.pending()[0]?.ms).toBe(200);
    timers.flush();
    expect(MockEventSource.instances).toHaveLength(3);
    // успішний open скидає лічильник
    MockEventSource.instances[2]!.triggerOpen();
    expect(sub.failedAttempts).toBe(0);
    sub.close();
  });

  it('обмежує maxDelayMs', () => {
    const sub = new SseSubscriber({
      url: '/live',
      factory: () => {
        throw new Error('skip');
      },
      onEvent: () => {},
      reconnect: { initialDelayMs: 1000, factor: 10, maxDelayMs: 5000, jitter: false },
    });
    expect(sub.computeDelay(1)).toBe(1000);
    expect(sub.computeDelay(2)).toBe(5000);
    expect(sub.computeDelay(10)).toBe(5000);
  });

  it('jitter в межах ±25%', () => {
    const sub = new SseSubscriber({
      url: '/live',
      factory: () => {
        throw new Error('skip');
      },
      onEvent: () => {},
      reconnect: { initialDelayMs: 1000, factor: 1, maxDelayMs: 10_000, jitter: true },
      random: () => 1, // верхня межа
    });
    const high = sub.computeDelay(1);
    const sub2 = new SseSubscriber({
      url: '/live',
      factory: () => {
        throw new Error('skip');
      },
      onEvent: () => {},
      reconnect: { initialDelayMs: 1000, factor: 1, maxDelayMs: 10_000, jitter: true },
      random: () => 0, // нижня межа
    });
    const low = sub2.computeDelay(1);
    expect(high).toBeGreaterThan(1000);
    expect(low).toBeLessThan(1000);
    expect(low).toBeGreaterThanOrEqual(750);
    expect(high).toBeLessThanOrEqual(1250);
  });

  it('помилка фабрики тригерить onError і backoff', () => {
    const timers = makeFakeTimers();
    let calls = 0;
    const errs: Error[] = [];
    const sub = new SseSubscriber({
      url: '/live',
      factory: () => {
        calls++;
        throw new Error('boom');
      },
      onEvent: () => {},
      onError: (e) => errs.push(e),
      reconnect: { initialDelayMs: 10, factor: 1, jitter: false, maxAttempts: 2 },
      setTimeoutFn: timers.set,
      clearTimeoutFn: timers.clear,
    });
    sub.start();
    expect(calls).toBe(1);
    expect(errs).toHaveLength(1);
    timers.flush();
    expect(calls).toBe(2);
    timers.flush();
    expect(calls).toBe(3);
    // після maxAttempts subscriber закривається — більше планувань нема
    expect(timers.pending()).toHaveLength(0);
  });

  it('close() під час очікування backoff скасовує таймер', () => {
    const timers = makeFakeTimers();
    MockEventSource.instances = [];
    const sub = new SseSubscriber({
      url: '/live',
      factory: (u) => new MockEventSource(u),
      onEvent: () => {},
      reconnect: { initialDelayMs: 100, jitter: false },
      setTimeoutFn: timers.set,
      clearTimeoutFn: timers.clear,
    });
    sub.start();
    MockEventSource.instances[0]!.triggerError();
    expect(timers.pending()).toHaveLength(1);
    sub.close();
    expect(timers.pending()).toHaveLength(0);
  });
});
