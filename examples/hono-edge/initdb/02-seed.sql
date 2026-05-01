-- Базовий сід для edge-прикладу: ~10к рядків (досить для демо).
INSERT INTO clients (name)
SELECT 'Client #' || g FROM generate_series(1, 200) AS g
ON CONFLICT DO NOTHING;

INSERT INTO orders (client_id, status_id, total, created_at)
SELECT
  1 + (g % 200),
  1 + (g % 4),
  round((random() * 100000)::numeric, 2),
  now() - (g || ' minutes')::interval
FROM generate_series(1, 10000) AS g;
