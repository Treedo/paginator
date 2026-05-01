/**
 * Fastify plugin: реєструє `POST /page` і `GET /live` під заданим prefix.
 *
 * Без runtime-залежності від Fastify: типи структурні.
 */

import type { LiveEvent, PageRequest } from '@paginatorika/core';
import type { Paginatorika } from '../paginatorika.js';
import type { PageContext } from '../types.js';

interface FastifyRequest {
  body?: unknown;
  query?: unknown;
  raw: { on(event: 'close', cb: () => void): void };
}

interface FastifyReply {
  code(code: number): FastifyReply;
  header(name: string, value: string): FastifyReply;
  send(body?: unknown): unknown;
  raw: {
    write(chunk: string): boolean;
    end(): void;
    setHeader(name: string, value: string): void;
    flushHeaders?(): void;
  };
  hijack?(): void;
}

interface FastifyInstance {
  post(
    path: string,
    handler: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown> | unknown,
  ): void;
  get(
    path: string,
    handler: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown> | unknown,
  ): void;
}

export interface FastifyAdapterOptions {
  prefix?: string;
  contextProvider?: (req: FastifyRequest) => PageContext | undefined | Promise<PageContext | undefined>;
  sseHeartbeatMs?: number;
}

export function fastifyPlugin(ptk: Paginatorika, opts: FastifyAdapterOptions = {}) {
  const prefix = opts.prefix ?? '';
  const heartbeatMs = opts.sseHeartbeatMs ?? 25_000;

  return async function plugin(fastify: FastifyInstance): Promise<void> {
    fastify.post(`${prefix}/page`, async (req, reply) => {
      try {
        const body = req.body as PageRequest;
        const context = opts.contextProvider ? await opts.contextProvider(req) : undefined;
        const response = await ptk.getPage(body, context);
        reply.code(200);
        return response;
      } catch (err) {
        reply.code(400);
        return { error: err instanceof Error ? err.message : String(err) };
      }
    });

    fastify.get(`${prefix}/live`, async (req, reply) => {
      const q = (req.query as { qid?: string } | undefined)?.qid;
      if (!q) {
        reply.code(400);
        return { error: 'qid query param required' };
      }
      reply.hijack?.();
      const raw = reply.raw;
      raw.setHeader('content-type', 'text/event-stream');
      raw.setHeader('cache-control', 'no-cache, no-transform');
      raw.setHeader('connection', 'keep-alive');
      raw.flushHeaders?.();

      const send = (event: string, data: unknown) => {
        raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      let unsubscribe: (() => Promise<void>) | null = null;
      let heartbeat: ReturnType<typeof setInterval> | null = null;
      try {
        unsubscribe = await ptk.subscribeLive(q, (events: LiveEvent[]) => {
          for (const ev of events) send('event', ev);
        });
        send('open', { qid: q, ts: Date.now() });
        heartbeat = setInterval(() => raw.write(`: heartbeat\n\n`), heartbeatMs);
      } catch (err) {
        send('error', { message: err instanceof Error ? err.message : String(err) });
        raw.end();
        return;
      }

      req.raw.on('close', () => {
        if (heartbeat) clearInterval(heartbeat);
        if (unsubscribe) void unsubscribe();
        raw.end();
      });
    });
  };
}
