/**
 * Hono adapter — використовує Web-Standard handler.
 */

import type { Paginatorika } from '../paginatorika.js';
import { createHttpHandler, type HttpAdapterOptions } from './http-core.js';

interface HonoLike {
  all(path: string, handler: (c: { req: { raw: Request } }) => Promise<Response>): void;
}

/** Зареєструвати маршрути paginatorika на Hono-сумісному роутері. */
export function honoAdapter(ptk: Paginatorika, opts: HttpAdapterOptions = {}) {
  const handler = createHttpHandler(ptk, opts);
  return (app: HonoLike, mountPath = '/*'): void => {
    app.all(mountPath, async (c) => handler(c.req.raw));
  };
}

export { createHttpHandler } from './http-core.js';
