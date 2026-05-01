/**
 * Express adapter — повертає `RequestHandler`, який монтується на
 * `app.use('/api/ptk', expressAdapter(ptk))`.
 *
 * Без runtime-залежності від Express: типи задані структурно.
 */

import type { LiveEvent, PageRequest } from '@paginatorika/core';
import type { Paginatorika } from '../paginatorika.js';
import type { PageContext } from '../types.js';

interface ExpressReq {
  method?: string;
  url?: string;
  path?: string;
  originalUrl?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  on(event: 'close', cb: () => void): void;
}

interface ExpressRes {
  setHeader(name: string, value: string | number | readonly string[]): void;
  status(code: number): ExpressRes;
  json(body: unknown): void;
  end(data?: string): void;
  write(chunk: string): boolean;
  flushHeaders?(): void;
}

type ExpressNext = (err?: unknown) => void;
type ExpressHandler = (req: ExpressReq, res: ExpressRes, next: ExpressNext) => void;

export interface ExpressAdapterOptions {
  basePath?: string;
  contextProvider?: (req: ExpressReq) => PageContext | undefined | Promise<PageContext | undefined>;
  sseHeartbeatMs?: number;
}

export function expressAdapter(
  ptk: Paginatorika,
  opts: ExpressAdapterOptions = {},
): ExpressHandler {
  const base = opts.basePath ?? '';
  const heartbeatMs = opts.sseHeartbeatMs ?? 25_000;

  return (req, res, next) => {
    const path = (req.path ?? req.url ?? '').split('?')[0] ?? '';
    const method = req.method ?? 'GET';

    if (method === 'POST' && path === `${base}/page`) {
      void handlePage(ptk, req, res, opts).catch(next);
      return;
    }
    if (method === 'GET' && path === `${base}/live`) {
      void handleLive(ptk, req, res, heartbeatMs).catch(next);
      return;
    }
    next();
  };
}

async function handlePage(
  ptk: Paginatorika,
  req: ExpressReq,
  res: ExpressRes,
  opts: ExpressAdapterOptions,
): Promise<void> {
  try {
    const body = req.body as PageRequest;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'invalid JSON body' });
      return;
    }
    const context = opts.contextProvider ? await opts.contextProvider(req) : undefined;
    const response = await ptk.getPage(body, context);
    res.status(200).json(response);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
}

async function handleLive(
  ptk: Paginatorika,
  req: ExpressReq,
  res: ExpressRes,
  heartbeatMs: number,
): Promise<void> {
  const qid = (() => {
    const q = req.query?.['qid'];
    if (typeof q === 'string') return q;
    if (Array.isArray(q) && typeof q[0] === 'string') return q[0];
    return null;
  })();

  if (!qid) {
    res.status(400).json({ error: 'qid query param required' });
    return;
  }

  res.setHeader('content-type', 'text/event-stream');
  res.setHeader('cache-control', 'no-cache, no-transform');
  res.setHeader('connection', 'keep-alive');
  res.flushHeaders?.();

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  let unsubscribe: (() => Promise<void>) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  try {
    unsubscribe = await ptk.subscribeLive(qid, (events: LiveEvent[]) => {
      for (const ev of events) send('event', ev);
    });
    send('open', { qid, ts: Date.now() });
    heartbeat = setInterval(() => {
      res.write(`: heartbeat\n\n`);
    }, heartbeatMs);
  } catch (err) {
    send('error', { message: err instanceof Error ? err.message : String(err) });
    res.end();
    return;
  }

  req.on('close', () => {
    if (heartbeat) clearInterval(heartbeat);
    if (unsubscribe) void unsubscribe();
    res.end();
  });
}
