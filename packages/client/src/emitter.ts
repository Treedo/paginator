/**
 * Мінімалістичний типізований event-emitter без runtime-залежностей.
 *
 * Кожен виклик `emit` ізольовано перехоплює помилки слухачів і прокидає їх через
 * консоль (інакше один зламаний listener зриває весь broadcast).
 */

export type Listener<T> = (payload: T) => void;

export type EventMap = Record<string, unknown>;

export class Emitter<E extends EventMap> {
  private readonly listeners = new Map<keyof E, Set<Listener<E[keyof E]>>>();

  on<K extends keyof E>(event: K, fn: Listener<E[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as Listener<E[keyof E]>);
    return () => this.off(event, fn);
  }

  off<K extends keyof E>(event: K, fn: Listener<E[K]>): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.delete(fn as Listener<E[keyof E]>);
    if (set.size === 0) this.listeners.delete(event);
  }

  emit<K extends keyof E>(event: K, payload: E[K]): void {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;
    // snapshot — listener може зняти підписку в callback
    for (const fn of [...set]) {
      try {
        (fn as Listener<E[K]>)(payload);
      } catch (err) {
        // біль одного listener'а не повинна вбивати інших
        // eslint-disable-next-line no-console
        console.error('[paginatorika] listener threw', err);
      }
    }
  }

  removeAll(event?: keyof E): void {
    if (event === undefined) this.listeners.clear();
    else this.listeners.delete(event);
  }

  listenerCount(event: keyof E): number {
    return this.listeners.get(event)?.size ?? 0;
  }
}
