CREATE TABLE finance_period_revenue (
  period_ref text PRIMARY KEY,
  starts_on date NOT NULL,
  ends_on date NOT NULL CHECK(ends_on>=starts_on),
  amount bigint NOT NULL CHECK(amount>=0),
  confirmed_by bigint NOT NULL REFERENCES users,
  confirmed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
GRANT SELECT, INSERT ON finance_period_revenue TO kimloan;
