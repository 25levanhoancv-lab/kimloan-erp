ALTER TABLE finance_entries DROP CONSTRAINT finance_entries_check;
ALTER TABLE finance_entries ADD COLUMN note text;
ALTER TABLE finance_entries ADD CONSTRAINT finance_entries_kind_values CHECK (
  (kind='revenue' AND entry_date IS NOT NULL AND description IS NULL AND category IS NULL AND payer IS NULL AND
    ((amount IS NULL AND cash IS NOT NULL AND transfer IS NOT NULL) OR
     (amount IS NOT NULL AND cash IS NULL AND transfer IS NULL)))
  OR
  (kind<>'revenue' AND amount IS NOT NULL AND description IS NOT NULL AND category IS NOT NULL AND payer IS NOT NULL
    AND cash IS NULL AND transfer IS NULL)
);
ALTER TABLE finance_period_revenue ADD COLUMN resolution text CHECK(resolution IN ('period','daily'));
GRANT UPDATE(resolution) ON finance_period_revenue TO kimloan;
