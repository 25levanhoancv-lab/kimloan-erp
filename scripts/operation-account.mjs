import assert from 'node:assert/strict';
import {randomBytes,scryptSync} from 'node:crypto';
import pg from 'pg';

const db=new pg.Client({database:'kimloan_business_tuy_loan'});
const credentials = [
  ['kiet','Kiệt','owner',process.env.KIMLOAN_INITIAL_OWNER_PASSWORD],
  ['quan-ly','Quản lý','manager',process.env.KIMLOAN_INITIAL_MANAGER_PASSWORD],
];
delete process.env.KIMLOAN_INITIAL_OWNER_PASSWORD;
delete process.env.KIMLOAN_INITIAL_MANAGER_PASSWORD;
const databasePassword=process.env.KIMLOAN_OPERATION_DATABASE_PASSWORD;
delete process.env.KIMLOAN_OPERATION_DATABASE_PASSWORD;
assert.match(databasePassword??'',/^[A-Za-z0-9+/=]{40,128}$/);
await db.connect();
try {
  await db.query('BEGIN');
  await db.query('SELECT pg_advisory_xact_lock(490071)');
  for(const [username,displayName,role,password] of credentials) {
    assert.ok(password && password.length>=20);
    const existing=(await db.query("SELECT role,active,password_hash FROM users WHERE username=$1",[username])).rows[0];
    if(existing) {
      assert.equal(existing.role,role);
      assert.equal(existing.active,true);
      const [salt,storedHash]=existing.password_hash.split(':');
      assert.equal(scryptSync(password,salt,64).toString('hex'),storedHash);
      continue;
    }
    const salt=randomBytes(16).toString('hex');
    const hash=salt+':'+scryptSync(password,salt,64).toString('hex');
    const {rows:[created]}=await db.query('INSERT INTO users(username,display_name,role,password_hash) VALUES($1,$2,$3,$4) RETURNING id',[username,displayName,role,hash]);
    await db.query("INSERT INTO account_audit(user_id,event) VALUES($1,'account_created')",[created.id]);
  }
  await db.query("INSERT INTO account_audit(user_id,event) SELECT id,'account_disabled' FROM users WHERE active AND username='kiet-test'");
  await db.query("UPDATE users SET active=false WHERE username='kiet-test'");
  await db.query("UPDATE sessions SET expires_at=now() WHERE user_id IN (SELECT id FROM users WHERE NOT active) AND expires_at>now()");
  await db.query('GRANT SELECT, INSERT, UPDATE ON products, warehouse_clock, opening_stock, stock_permissions, stock_documents, stock_adjustments TO kimloan');
  await db.query('GRANT SELECT, INSERT ON product_prices, audit_logs, stock_document_lines, stock_audit, stock_excel_imports TO kimloan');
  await db.query(`DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='kimloan_operating') THEN
      CREATE ROLE kimloan_operating LOGIN INHERIT;
    END IF;
  END $$`);
  const {rows:[{password_sql}]}=await db.query('SELECT quote_literal($1::text) AS password_sql',[databasePassword]);
  await db.query('ALTER ROLE kimloan_operating PASSWORD '+password_sql);
  await db.query('GRANT kimloan TO kimloan_operating');
  await db.query('GRANT CONNECT ON DATABASE kimloan_business_tuy_loan TO kimloan_operating');
  await db.query('REVOKE CONNECT ON DATABASE kimloan_business_tuy_loan FROM kimloan');
  await db.query('REVOKE INSERT, UPDATE ON import_sync_batches FROM kimloan');
  await db.query('REVOKE INSERT ON import_sync_records, import_sync_audit FROM kimloan');
  await db.query('COMMIT');
  await db.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity
    WHERE datname=current_database() AND usename='kimloan' AND state='idle'`);
  console.log('Tài khoản vận hành đã sẵn sàng và tài khoản thử đã ngừng đăng nhập.');
} catch(error) {await db.query('ROLLBACK');throw error;}
finally {await db.end();}
