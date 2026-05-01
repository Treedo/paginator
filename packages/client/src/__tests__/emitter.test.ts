import { describe, expect, it, vi } from 'vitest';
import { Emitter } from '../emitter.js';

interface Events extends Record<string, unknown> {
  ping: number;
  pong: string;
}

describe('Emitter', () => {
  it('реєструє і викликає listeners для конкретної події', () => {
    const e = new Emitter<Events>();
    const fn = vi.fn();
    e.on('ping', fn);
    e.emit('ping', 1);
    e.emit('ping', 2);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn).toHaveBeenLastCalledWith(2);
  });

  it('повертає функцію відписки з on()', () => {
    const e = new Emitter<Events>();
    const fn = vi.fn();
    const off = e.on('ping', fn);
    off();
    e.emit('ping', 1);
    expect(fn).not.toHaveBeenCalled();
  });

  it('off знімає конкретний listener', () => {
    const e = new Emitter<Events>();
    const a = vi.fn();
    const b = vi.fn();
    e.on('ping', a);
    e.on('ping', b);
    e.off('ping', a);
    e.emit('ping', 5);
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledWith(5);
  });

  it('off на неіснуючий event — не падає', () => {
    const e = new Emitter<Events>();
    expect(() => e.off('ping', vi.fn())).not.toThrow();
  });

  it('emit без listeners — no-op', () => {
    const e = new Emitter<Events>();
    expect(() => e.emit('ping', 1)).not.toThrow();
  });

  it('перехоплює помилки в listeners і не блокує наступні', () => {
    const e = new Emitter<Events>();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const a = vi.fn(() => {
      throw new Error('boom');
    });
    const b = vi.fn();
    e.on('ping', a);
    e.on('ping', b);
    e.emit('ping', 1);
    expect(b).toHaveBeenCalledWith(1);
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it('listenerCount + removeAll', () => {
    const e = new Emitter<Events>();
    e.on('ping', vi.fn());
    e.on('ping', vi.fn());
    e.on('pong', vi.fn());
    expect(e.listenerCount('ping')).toBe(2);
    e.removeAll('ping');
    expect(e.listenerCount('ping')).toBe(0);
    expect(e.listenerCount('pong')).toBe(1);
    e.removeAll();
    expect(e.listenerCount('pong')).toBe(0);
  });
});
