ALTER TABLE finance_entries DROP CONSTRAINT finance_entries_kind_values;
ALTER TABLE finance_entries ADD CONSTRAINT finance_entries_kind_values CHECK (
  (kind='revenue' AND entry_date IS NOT NULL AND description IS NULL AND category IS NULL AND payer IS NULL AND
    (amount IS NOT NULL OR cash IS NOT NULL AND transfer IS NOT NULL) AND (cash IS NULL)=(transfer IS NULL))
  OR
  (kind<>'revenue' AND amount IS NOT NULL AND description IS NOT NULL AND category IS NOT NULL AND payer IS NOT NULL
    AND cash IS NULL AND transfer IS NULL)
);
