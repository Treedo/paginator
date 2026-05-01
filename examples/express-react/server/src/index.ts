/**
 * Express-сервер: монтує `expressAdapter(ptk)` під `/api/ptk`.
 *
 * Маршрути:
 *   POST /api/ptk/page     — отримати сторінку
 *   GET  /api/ptk/live     — SSE-канал live-подій
 */

import express from 'express';
import cors from 'cors';
import { expressAdapter } from '@paginatorika/server/adapters/express';
import { ptk, setupPaginatorika } from './ptk.js';

const PORT = Number(process.env.PORT ?? 3001);

async function main(): Promise<void> {
  await setupPaginatorika();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '128kb' }));

  app.use('/api/ptk', expressAdapter(ptk));

  app.get('/health', (_req, res) => res.json({ ok: true }));

  app.listen(PORT, () => {
    console.log(`[server] http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
