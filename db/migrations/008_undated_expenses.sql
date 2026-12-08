ALTER TABLE finance_entries ALTER COLUMN entry_date DROP NOT NULL;
ALTER TABLE finance_entries ADD COLUMN source_ref text UNIQUE;
ALTER TABLE finance_entries ADD COLUMN recorded_at timestamptz NOT NULL DEFAULT clock_timestamp();
ALTER TABLE finance_entries ADD COLUMN voided_at timestamptz;
