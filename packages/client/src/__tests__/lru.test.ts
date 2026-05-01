import { describe, expect, it } from 'vitest';
import { LruCache } from '../lru.js';

describe('LruCache', () => {
  it('кидає при некоректній capacity', () => {
    expect(() => new LruCache(0)).toThrow();
    expect(() => new LruCache(-1)).toThrow();
    expect(() => new LruCache(Number.POSITIVE_INFINITY)).toThrow();
  });

  it('зберігає і повертає значення', () => {
    const c = new LruCache<string, number>(3);
    c.set('a', 1);
    expect(c.get('a')).toBe(1);
    expect(c.has('a')).toBe(true);
    expect(c.size).toBe(1);
  });

  it('повертає undefined для відсутнього ключа', () => {
    const c = new LruCache<string, number>(3);
    expect(c.get('x')).toBeUndefined();
  });

  it('витісняє найстаріший при переповненні', () => {
    const c = new LruCache<string, number>(2);
    c.set('a', 1);
    c.set('b', 2);
    c.set('c', 3);
    expect(c.has('a')).toBe(false);
    expect(c.has('b')).toBe(true);
    expect(c.has('c')).toBe(true);
  });

  it('get піднімає ключ у MRU', () => {
    const c = new LruCache<string, number>(2);
    c.set('a', 1);
    c.set('b', 2);
    c.get('a'); // a → MRU
    c.set('c', 3); // витісняти має 'b'
    expect(c.has('a')).toBe(true);
    expect(c.has('b')).toBe(false);
  });

  it('повторний set оновлює recency і значення', () => {
    const c = new LruCache<string, number>(2);
    c.set('a', 1);
    c.set('b', 2);
    c.set('a', 10);
    c.set('c', 3); // витісняти має 'b'
    expect(c.get('a')).toBe(10);
    expect(c.has('b')).toBe(false);
  });

  it('delete + clear', () => {
    const c = new LruCache<string, number>(3);
    c.set('a', 1);
    c.set('b', 2);
    expect(c.delete('a')).toBe(true);
    expect(c.delete('a')).toBe(false);
    c.clear();
    expect(c.size).toBe(0);
  });

  it('keys() повертає в порядку від LRU до MRU', () => {
    const c = new LruCache<string, number>(3);
    c.set('a', 1);
    c.set('b', 2);
    c.set('c', 3);
    c.get('a');
    expect([...c.keys()]).toEqual(['b', 'c', 'a']);
  });
});
