CREATE TABLE import_sync_batches (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source text NOT NULL,
  external_batch text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('json','mcp')),
  kind text NOT NULL,
  content_hash text NOT NULL,
  payload jsonb NOT NULL,
  preview jsonb NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','applied')),
  submitted_by bigint REFERENCES users,
  reviewed_by bigint REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now(),
  applied_at timestamptz,
  UNIQUE (source,external_batch)
);
CREATE TABLE import_sync_records (
  source text NOT NULL,
  kind text NOT NULL,
  external_id text NOT NULL,
  content_hash text NOT NULL,
  target_id text NOT NULL,
  batch_id bigint NOT NULL REFERENCES import_sync_batches(id),
  PRIMARY KEY (source,kind,external_id)
);
CREATE TABLE import_sync_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  batch_id bigint NOT NULL REFERENCES import_sync_batches(id),
  actor_id bigint REFERENCES users,
  action text NOT NULL CHECK (action IN ('stage','preview','apply')),
  channel text NOT NULL,
  event_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  details jsonb NOT NULL
);
GRANT SELECT, INSERT, UPDATE ON import_sync_batches TO kimloan;
GRANT SELECT, INSERT ON import_sync_records, import_sync_audit TO kimloan;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kimloan;
