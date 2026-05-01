-- Базова схема для прикладу `express-react`.
-- Запуск: автоматично через docker-entrypoint-initdb.d при першому старті контейнера.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE clients (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE statuses (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL UNIQUE
);

CREATE TABLE orders (
  id BIGSERIAL PRIMARY KEY,
  client_id BIGINT NOT NULL REFERENCES clients(id),
  status_id BIGINT NOT NULL REFERENCES statuses(id),
  total NUMERIC(10, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX orders_keyset ON orders (created_at DESC, id DESC);
CREATE INDEX orders_status ON orders (status_id);
CREATE INDEX orders_client ON orders (client_id);
CREATE INDEX clients_name_trgm ON clients USING GIN (name gin_trgm_ops);

INSERT INTO statuses (title) VALUES ('new'), ('paid'), ('shipped'), ('cancelled');
