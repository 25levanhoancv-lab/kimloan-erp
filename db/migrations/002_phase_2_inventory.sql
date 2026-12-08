CREATE TABLE warehouse_clock (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  opened_at timestamptz NOT NULL,
  version integer NOT NULL DEFAULT 1
);
CREATE TABLE opening_stock (
  product_id bigint PRIMARY KEY REFERENCES products,
  quantity bigint NOT NULL CHECK (quantity >= 0)
);
CREATE TABLE stock_permissions (
  user_id bigint NOT NULL REFERENCES users,
  permission text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  PRIMARY KEY (user_id, permission)
);
CREATE TABLE stock_documents (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('receipt', 'sale_day', 'sale_period', 'count')),
  code text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  note text NOT NULL DEFAULT '',
  actor_id bigint NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1,
  canceled boolean NOT NULL DEFAULT false,
  UNIQUE (kind, code),
  CHECK (ends_at IS NULL OR ends_at > starts_at),
  CHECK (kind <> 'sale_period' OR ends_at IS NOT NULL)
);
CREATE TABLE stock_document_lines (
  document_id bigint NOT NULL REFERENCES stock_documents,
  version integer NOT NULL,
  product_id bigint NOT NULL REFERENCES products,
  quantity bigint NOT NULL CHECK (quantity >= 0),
  unit_price bigint CHECK (unit_price >= 0),
  entered_total bigint CHECK (entered_total >= 0),
  system_quantity bigint,
  snapshot_hash text,
  reason text NOT NULL DEFAULT '',
  PRIMARY KEY (document_id, version, product_id)
);
CREATE INDEX stock_lines_product ON stock_document_lines (product_id, document_id, version);
CREATE INDEX stock_documents_by_time ON stock_documents (kind, starts_at);
CREATE TABLE stock_adjustments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  count_id bigint NOT NULL REFERENCES stock_documents,
  product_id bigint NOT NULL REFERENCES products,
  quantity bigint NOT NULL CHECK (quantity <> 0),
  reason text NOT NULL,
  requested_by bigint NOT NULL REFERENCES users,
  requested_at timestamptz NOT NULL DEFAULT now(),
  approved_by bigint REFERENCES users,
  approved_at timestamptz,
  before_quantity bigint,
  after_quantity bigint,
  UNIQUE (count_id, product_id),
  CHECK ((approved_by IS NULL) = (approved_at IS NULL))
);
CREATE INDEX stock_adjustment_product ON stock_adjustments (product_id);
CREATE TABLE stock_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id bigint NOT NULL REFERENCES users,
  happened_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  entity text NOT NULL,
  entity_id text NOT NULL,
  operation text NOT NULL,
  before_data jsonb,
  after_data jsonb,
  reason text NOT NULL DEFAULT ''
);
CREATE TABLE stock_excel_imports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category text NOT NULL,
  sha256 text NOT NULL,
  file_name text NOT NULL,
  row_count integer NOT NULL,
  actor_id bigint NOT NULL REFERENCES users,
  imported_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (category, sha256)
);
GRANT SELECT, INSERT, UPDATE ON warehouse_clock, opening_stock, stock_permissions, stock_documents, stock_adjustments TO kimloan;
GRANT SELECT, INSERT ON stock_document_lines, stock_audit, stock_excel_imports TO kimloan;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kimloan;
