ALTER TABLE users ADD COLUMN active boolean NOT NULL DEFAULT true;
CREATE TABLE account_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  event text NOT NULL CHECK(event IN ('password_changed','account_created','account_disabled'))
);
GRANT UPDATE(password_hash) ON users TO kimloan;
GRANT SELECT, INSERT ON account_audit TO kimloan;
GRANT USAGE, SELECT ON SEQUENCE account_audit_id_seq TO kimloan;
