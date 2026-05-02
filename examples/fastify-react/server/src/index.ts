/**
 * Fastify-сервер: реєструє `fastifyPlugin(ptk)` під префіксом /api/ptk.
 */

import Fastify from 'fastify';
import cors from '@fastify/cors';
import { fastifyPlugin } from '@paginatorika/server/adapters/fastify';
import { ptk } from './ptk.js';

const PORT = Number(process.env.PORT ?? 3002);

async function main(): Promise<void> {
  await ptk.installTriggers('orders.full');

  const app = Fastify({ logger: true });
  await app.register(cors);
  await app.register(fastifyPlugin(ptk, { prefix: '/api/ptk' }));

  app.get('/', async () => ({
    name: 'paginatorika-fastify-example',
    endpoints: {
      health: '/health',
      api: '/api/ptk',
    },
  }));

  app.get('/health', async () => ({ ok: true }));

  await app.listen({ port: PORT, host: '0.0.0.0' });
  app.log.info(`server ready on http://localhost:${PORT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
