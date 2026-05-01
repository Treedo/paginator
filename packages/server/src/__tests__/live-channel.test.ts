import { describe, expect, it, vi } from 'vitest';
import { LiveChannel } from '../live/channel.js';
import type { LiveListener, SqlExecutor } from '../types.js';

function mockExecutor(opts: { withListen?: boolean } = { withListen: true }): {
  exec: SqlExecutor;
  emit: (channel: string, payload: string) => void;
  listenCalls: number;
  unlistenCalls: number;
} {
  let handler: ((p: string) => void) | null = null;
  let lastChannel = '';
  let listenCalls = 0;
  let unlistenCalls = 0;

  const exec: SqlExecutor = {
    async query() {
      return [];
    },
  };
  if (opts.withListen) {
    exec.listen = async (channel, h): Promise<LiveListener> => {
      handler = h;
      lastChannel = channel;
      listenCalls++;
      return {
        unlisten: async () => {
          unlistenCalls++;
          handler = null;
        },
      };
    };
  }
  return {
    exec,
    emit: (channel, payload) => {
      if (channel === lastChannel) handler?.(payload);
    },
    get listenCalls() {
      return listenCalls;
    },
    get unlistenCalls() {
      return unlistenCalls;
    },
  } as ReturnType<typeof mockExecutor>;
}

describe('LiveChannel', () => {
  it('subscribes, debounces, batches, dedupes', async () => {
    vi.useFakeTimers();
    const m = mockExecutor();
    const ch = new LiveChannel({ sql: m.exec, debounceMs: 50 });
    const events: unknown[] = [];
    const unsub = await ch.subscribe('orders.full', (batch) => events.push(batch));
    expect(m.listenCalls).toBe(1);

    m.emit(
      'ptk:orders.full',
      JSON.stringify({ type: 'invalidate', op: 'INSERT', pk: '1' }),
    );
    m.emit(
      'ptk:orders.full',
      JSON.stringify({ type: 'invalidate', op: 'INSERT', pk: '1' }), // dup
    );
    m.emit(
      'ptk:orders.full',
      JSON.stringify({ type: 'invalidate', op: 'UPDATE', pk: '2' }),
    );

    expect(events).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(60);
    expect(events).toHaveLength(1);
    expect((events[0] as unknown[]).length).toBe(2);

    await unsub();
    expect(m.unlistenCalls).toBe(1);
    vi.useRealTimers();
  });

  it('publish() works without driver listen', async () => {
    vi.useFakeTimers();
    const m = mockExecutor({ withListen: false });
    const ch = new LiveChannel({ sql: m.exec });
    const events: unknown[] = [];
    await ch.subscribe('q.x', (b) => events.push(b));
    ch.publish('q.x', { type: 'shape-stale', qid: 'q.x' });
    await vi.advanceTimersByTimeAsync(100);
    expect(events).toHaveLength(1);
    vi.useRealTimers();
  });

  it('ignores invalid payload', async () => {
    vi.useFakeTimers();
    const m = mockExecutor();
    const ch = new LiveChannel({ sql: m.exec, debounceMs: 10 });
    const events: unknown[] = [];
    await ch.subscribe('q.x', (b) => events.push(b));
    m.emit('ptk:q.x', 'not json');
    m.emit('ptk:q.x', JSON.stringify({ type: 'unknown' }));
    await vi.advanceTimersByTimeAsync(50);
    expect(events).toHaveLength(0);
    vi.useRealTimers();
  });
});
