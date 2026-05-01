/**
 * @paginatorika/client — публічний API.
 *
 * Фреймворк-агностик клієнт: state, LRU-кеш сторінок, SSE з auto-reconnect,
 * URL state codec.
 */

export const VERSION = '0.0.0';

export {
  type ClientEvents,
  type ClientState,
  decodeUrlState,
  Emitter,
  encodeUrlState,
  type EventSourceFactory,
  type EventSourceLike,
  type FetchLike,
  LruCache,
  PaginatorikaClient,
  type PaginatorikaClientOptions,
  type ReconnectOptions,
  SseSubscriber,
  type SseSubscriberOptions,
  tryDecodeUrlState,
  URL_PARAM,
  type UrlState,
} from './client.js';
