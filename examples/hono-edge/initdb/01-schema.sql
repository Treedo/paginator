CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS clients (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS statuses (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY,
  client_id BIGINT NOT NULL REFERENCES clients(id),
  status_id BIGINT NOT NULL REFERENCES statuses(id),
  total NUMERIC(10, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS orders_keyset ON orders (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS clients_name_trgm ON clients USING GIN (name gin_trgm_ops);

INSERT INTO statuses (title) VALUES ('new'), ('paid'), ('shipped'), ('cancelled')
ON CONFLICT DO NOTHING;
