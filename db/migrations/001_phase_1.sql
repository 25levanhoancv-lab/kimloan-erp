CREATE TABLE users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username text NOT NULL UNIQUE,
  display_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'manager')),
  password_hash text NOT NULL
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id),
  expires_at timestamptz NOT NULL
);

CREATE TABLE products (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sku text NOT NULL UNIQUE,
  name text NOT NULL,
  unit text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1
);

CREATE TABLE product_prices (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES products(id),
  purchase_price bigint CHECK (purchase_price >= 0),
  retail_price bigint CHECK (retail_price >= 0),
  effective_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  changed_by bigint REFERENCES users(id)
);

CREATE INDEX product_prices_lookup ON product_prices (product_id, effective_at DESC, id DESC);

CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id bigint NOT NULL REFERENCES users(id),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  product_id bigint NOT NULL REFERENCES products(id),
  event text NOT NULL CHECK (event IN ('create', 'edit')),
  before_data jsonb,
  after_data jsonb NOT NULL,
  reason text NOT NULL
);
