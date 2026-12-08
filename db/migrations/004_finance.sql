CREATE TABLE finance_entries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL CHECK(kind IN ('investment','operating','revenue')),
  entry_date date NOT NULL,
  amount bigint CHECK(amount >= 0),
  cash bigint CHECK(cash >= 0),
  transfer bigint CHECK(transfer >= 0),
  description text,
  category text,
  payer text,
  version integer NOT NULL DEFAULT 1,
  CHECK (
    (kind = 'revenue' AND cash IS NOT NULL AND transfer IS NOT NULL AND amount IS NULL AND description IS NULL AND category IS NULL AND payer IS NULL)
    OR
    (kind <> 'revenue' AND amount IS NOT NULL AND description IS NOT NULL AND category IS NOT NULL AND payer IS NOT NULL AND cash IS NULL AND transfer IS NULL)
  )
);
CREATE UNIQUE INDEX finance_one_revenue_per_day ON finance_entries(entry_date) WHERE kind = 'revenue';
CREATE INDEX finance_entries_period ON finance_entries(kind,entry_date);
CREATE TABLE finance_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entry_id bigint NOT NULL REFERENCES finance_entries,
  actor_id bigint NOT NULL REFERENCES users,
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  before_data jsonb,
  after_data jsonb NOT NULL
);
GRANT SELECT, INSERT, UPDATE ON finance_entries TO kimloan;
GRANT SELECT, INSERT ON finance_audit TO kimloan;
GRANT USAGE, SELECT ON SEQUENCE finance_entries_id_seq, finance_audit_id_seq TO kimloan;
