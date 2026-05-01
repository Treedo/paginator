/**
 * Web-Standard HTTP adapter.
 *
 * Експортує функцію, що приймає `Request` і повертає `Response`. Працює в
 * будь-якому середовищі з fetch-стандартом (Hono, Next.js Route Handlers,
 * Cloudflare Workers, Deno, Bun).
 */

import type { LiveEvent, PageRequest } from '@paginatorika/core';
import type { Paginatorika } from '../paginatorika.js';
import type { PageContext } from '../types.js';

export interface HttpAdapterOptions {
  /** Базовий шлях, перед `/page` і `/live`. Default: ''. */
  basePath?: string;
  /** Витягти context (роль, statement timeout) з request. */
  contextProvider?: (req: Request) => PageContext | undefined | Promise<PageContext | undefined>;
  /** CORS-заголовки додати до всіх відповідей. */
  cors?: boolean | { origin?: string; headers?: string };
  /** Heartbeat-інтервал (ms) для SSE. Default: 25_000. */
  sseHeartbeatMs?: number;
}

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

function corsHeaders(opts: HttpAdapterOptions): Record<string, string> {
  if (!opts.cors) return {};
  const origin = (typeof opts.cors === 'object' && opts.cors.origin) || '*';
  const headers = (typeof opts.cors === 'object' && opts.cors.headers) || 'content-type';
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': headers,
  };
}

/** Створити Web-Standard handler. */
export function createHttpHandler(
  ptk: Paginatorika,
  opts: HttpAdapterOptions = {},
): (req: Request) => Promise<Response> {
  const base = opts.basePath ?? '';

  return async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    const path = url.pathname;

    if (req.method === 'OPTIONS' && opts.cors) {
      return new Response(null, { status: 204, headers: corsHeaders(opts) });
    }

    if (path === `${base}/page` && req.method === 'POST') {
      return handlePage(ptk, req, opts);
    }
    if (path === `${base}/live` && req.method === 'GET') {
      return handleLive(ptk, req, opts);
    }
    return jsonResponse({ error: 'not found' }, 404, opts);
  };
}

async function handlePage(
  ptk: Paginatorika,
  req: Request,
  opts: HttpAdapterOptions,
): Promise<Response> {
  let body: PageRequest;
  try {
    body = (await req.json()) as PageRequest;
  } catch {
    return jsonResponse({ error: 'invalid JSON body' }, 400, opts);
  }
  try {
    const context = opts.contextProvider ? await opts.contextProvider(req) : undefined;
    const response = await ptk.getPage(body, context);
    return jsonResponse(response, 200, opts);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : String(err) },
      400,
      opts,
    );
  }
}

async function handleLive(
  ptk: Paginatorika,
  req: Request,
  opts: HttpAdapterOptions,
): Promise<Response> {
  const url = new URL(req.url);
  const qid = url.searchParams.get('qid');
  if (!qid) return jsonResponse({ error: 'qid query param required' }, 400, opts);

  let unsubscribe: (() => Promise<void>) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  const heartbeatMs = opts.sseHeartbeatMs ?? 25_000;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };
      try {
        unsubscribe = await ptk.subscribeLive(qid, (events: LiveEvent[]) => {
          for (const ev of events) send('event', ev);
        });
        send('open', { qid, ts: Date.now() });
        heartbeat = setInterval(() => {
          controller.enqueue(encoder.encode(`: heartbeat\n\n`));
        }, heartbeatMs);
      } catch (err) {
        send('error', { message: err instanceof Error ? err.message : String(err) });
        controller.close();
      }

      req.signal?.addEventListener('abort', () => {
        if (heartbeat) clearInterval(heartbeat);
        if (unsubscribe) void unsubscribe();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      if (unsubscribe) void unsubscribe();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      ...corsHeaders(opts),
    },
  });
}

function jsonResponse(body: unknown, status: number, opts: HttpAdapterOptions): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, ...corsHeaders(opts) },
  });
}
