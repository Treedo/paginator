#!/usr/bin/env node
/**
 * Local development proxy: translates Neon HTTP SQL API → local PostgreSQL via native TCP.
 *
 * The @neondatabase/serverless `neon()` function sends HTTP POST requests in Neon's format.
 * This proxy receives those requests and forwards them to a local postgres instance using `pg`.
 *
 * Request format (from Neon driver):
 *   POST /sql
 *   Neon-Connection-String: postgres://user:pass@host:port/db
 *   Neon-Raw-Text-Output: true
 *   Neon-Array-Mode: true
 *   Body: { query: string, params: any[] }           (single)
 *      or { queries: [{ query, params }, ...] }       (batch)
 *
 * Response format:
 *   Single: { fields: [{name, dataTypeID}], rows: string[][], rowCount, command }
 *   Batch:  { results: [...] }
 */

import http from 'node:http';
import pg from 'pg';

const PORT = parseInt(process.env.PROXY_PORT ?? '5556', 10);

/** Cache pools by connection string to avoid creating new connections per request */
const pools = new Map();

function getPool(connectionString) {
  if (!pools.has(connectionString)) {
    const pool = new pg.Pool({
      connectionString,
      max: 5,
      ssl: false,
      // Return all values as raw text strings — matches Neon-Raw-Text-Output: true.
      // The Neon client-side driver parses types itself using dataTypeID.
      types: { getTypeParser: (_oid, _format) => (val) => val },
    });
    pool.on('error', (err) => console.error('[proxy] Pool error:', err.message));
    pools.set(connectionString, pool);
  }
  return pools.get(connectionString);
}

async function runQuery(client, query, params) {
  const result = await client.query({
    text: query,
    values: params ?? [],
    rowMode: 'array',
  });
  return {
    fields: result.fields.map((f) => ({ name: f.name, dataTypeID: f.dataTypeID })),
    rows: result.rows,
    rowCount: result.rowCount ?? result.rows.length,
    command: result.command ?? 'SELECT',
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'Method not allowed' }));
    return;
  }

  let body = '';
  for await (const chunk of req) body += chunk;

  try {
    const connectionString = req.headers['neon-connection-string'];
    if (!connectionString) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Missing Neon-Connection-String header' }));
      return;
    }

    const payload = JSON.parse(body);
    const pool = getPool(connectionString);

    if (Array.isArray(payload.queries)) {
      // Batch: run all queries and return { results: [...] }
      const client = await pool.connect();
      try {
        const results = [];
        for (const q of payload.queries) {
          results.push(await runQuery(client, q.query, q.params));
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ results }));
      } finally {
        client.release();
      }
    } else {
      // Single query
      const data = await runQuery(pool, payload.query, payload.params);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    }
  } catch (err) {
    console.error('[proxy] Error:', err.message);
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: err.message }));
  }
});

server.listen(PORT, () => {
  console.log(`[local-db-proxy] Listening on http://localhost:${PORT}/sql`);
  console.log('[local-db-proxy] Translating Neon HTTP API → local PostgreSQL');
});
