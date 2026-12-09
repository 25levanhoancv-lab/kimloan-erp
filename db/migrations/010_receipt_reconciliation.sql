ALTER TABLE stock_documents ADD COLUMN receipt_reconciliation text;
ALTER TABLE stock_documents ADD COLUMN stock_effective_at timestamptz;
ALTER TABLE stock_documents ADD CONSTRAINT receipt_reconciliation_check CHECK (
  (receipt_reconciliation IS NULL AND stock_effective_at IS NULL)
  OR (kind='receipt' AND receipt_reconciliation IS NOT NULL AND (
    (receipt_reconciliation IN ('pending','reflected') AND stock_effective_at IS NULL)
    OR (receipt_reconciliation='additional' AND stock_effective_at IS NOT NULL AND stock_effective_at>=starts_at)
  ))
);
