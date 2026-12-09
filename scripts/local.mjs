import { spawn } from 'node:child_process';
import { createHash, randomBytes, scryptSync } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import pg from 'pg';
import { applyPhase2 } from './migration-phase-2.mjs';
import { applyIntegration } from './migration-integration.mjs';
import { applyFinance } from './migration-finance.mjs';
import { applyAccounts } from './migration-accounts.mjs';
import { applyPeriodRevenue } from './migration-period-revenue.mjs';
import { applyDailyRevenue } from './migration-daily-revenue.mjs';
import { applyUndatedExpenses } from './migration-undated-expenses.mjs';
import { applyRevenueTotalOnly } from './migration-revenue-total-only.mjs';
import { applyReceiptReconciliation } from './migration-receipt-reconciliation.mjs';

const port = Number(process.env.KIMLOAN_DB_PORT ?? '55435');
const directory = resolve('private-data/postgresql');
const bin = resolve('tools/postgresql-18/pgsql/bin');
const adminPassword = process.env.KIMLOAN_ADMIN_PASSWORD;
const appPassword = process.env.KIMLOAN_DB_PASSWORD;
const { Client } = pg;
const childEnv = { ...process.env, KIMLOAN_DB_PORT: String(port) };
for (const key of ['KIMLOAN_ADMIN_PASSWORD', 'KIMLOAN_OWNER_PASSWORD', 'KIMLOAN_MANAGER_PASSWORD']) delete childEnv[key];

function command(name, args) {
  return new Promise((done, reject) => {
    const child = spawn(resolve(bin, name + '.exe'), args, {
      stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true,
      env: { ...childEnv, KIMLOAN_DB_PASSWORD: '' },
    });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? done() : reject(new Error(name + ' thất bại: ' + code)));
  });
}

async function initializeDatabase() {
  const pipe = '\\\\.\\pipe\\kimloan-init-' + randomBytes(24).toString('hex');
  const server = createServer(socket => socket.end(adminPassword + '\n'));
  await new Promise((ready, reject) => {
    server.once('error', reject);
    server.listen(pipe, ready);
  });
  try {
    await command('initdb', ['-D', directory, '-U', 'kimloan_admin', '--auth=scram-sha-256',
      '--encoding=UTF8', '--locale=C', '--no-clean', '--pwfile=' + pipe]);
  } finally {
    server.close();
  }
}

function connect(user, database, password) {
  return new Client({ host: '127.0.0.1', port, user, database, password, connectionTimeoutMillis: 2000 });
}

function passwordHash(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}

async function existingServer() {
  const client = connect('kimloan_admin', 'postgres', adminPassword);
  try {
    await client.connect();
    const result = await client.query("SELECT current_setting('data_directory') AS path");
    if (resolve(result.rows[0].path).toLowerCase() !== directory.toLowerCase()) {
      throw new Error('Cổng PostgreSQL đang được dùng bởi cụm dữ liệu khác.');
    }
    return true;
  } catch (error) {
    if (error.code === 'ECONNREFUSED') return false;
    throw error;
  } finally {
    await client.end();
  }
}

async function setup() {
  if (!adminPassword || !appPassword || !process.env.KIMLOAN_OWNER_PASSWORD || !process.env.KIMLOAN_MANAGER_PASSWORD) {
    throw new Error('Hãy chạy qua scripts/local.ps1 để nạp cấu hình được bảo vệ.');
  }
  mkdirSync(resolve('private-data'), { recursive: true });
  if (!existsSync(resolve(directory, 'PG_VERSION'))) {
    await initializeDatabase();
  }
  if (!await existingServer()) {
    await command('pg_ctl', ['-D', directory, '-l', resolve('work/postgresql-start-' + Date.now() + '.log'),
      '-o', '-h 127.0.0.1 -p ' + port, '-w', 'start']);
    if (!await existingServer()) throw new Error('Không tìm thấy cụm PostgreSQL sau khi khởi động.');
  }
  const admin = connect('kimloan_admin', 'postgres', adminPassword);
  await admin.connect();
  try {
    if (!(await admin.query("SELECT 1 FROM pg_roles WHERE rolname='kimloan'")).rowCount) {
      await admin.query('CREATE ROLE kimloan LOGIN PASSWORD ' + admin.escapeLiteral(appPassword));
    }
    if (!(await admin.query("SELECT 1 FROM pg_database WHERE datname='kimloan'")).rowCount) {
      await admin.query('CREATE DATABASE kimloan');
    }
  } finally {
    await admin.end();
  }

  const db = connect('kimloan_admin', 'kimloan', adminPassword);
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock(490071)');
    await db.query('CREATE TABLE IF NOT EXISTS local_migrations (name text PRIMARY KEY, checksum text NOT NULL)');
    const name = '001_phase_1.sql';
    const migration = readFileSync(resolve('db/migrations', name), 'utf8');
    const checksum = createHash('sha256').update(migration.replace(/\r\n/g, '\n')).digest('hex');
    const applied = (await db.query('SELECT checksum FROM local_migrations WHERE name=$1', [name])).rows[0];
    if (applied && applied.checksum !== checksum) throw new Error('Nội dung migration đã áp dụng bị thay đổi.');
    if (!applied) {
      await db.query(migration);
      for (const [username, display, role, password] of [
        ['kiet-test', 'Kiệt (kiểm thử)', 'owner', process.env.KIMLOAN_OWNER_PASSWORD],
        ['quan-ly-test', 'Quản lý (kiểm thử)', 'manager', process.env.KIMLOAN_MANAGER_PASSWORD],
      ]) {
        await db.query('INSERT INTO users(username,display_name,role,password_hash) VALUES($1,$2,$3,$4)',
          [username, display, role, passwordHash(password)]);
      }
      for (const [sku, title, unit, purchase, retail] of [
        ['DEMO-001', 'Áo sơ mi mẫu', 'Cái', '95000', '159000'],
        ['DEMO-002', 'Quần dài mẫu', 'Cái', '125000', '219000'],
        ['DEMO-003', 'Váy mẫu', 'Cái', null, null],
      ]) {
        const record = await db.query('INSERT INTO products(sku,name,unit) VALUES($1,$2,$3) RETURNING id', [sku, title, unit]);
        if (purchase !== null) await db.query(
          'INSERT INTO product_prices(product_id,purchase_price,retail_price) VALUES($1,$2,$3)',
          [record.rows[0].id, purchase, retail],
        );
      }
      for (const statement of [
        'REVOKE CONNECT ON DATABASE kimloan FROM PUBLIC',
        'GRANT CONNECT ON DATABASE kimloan TO kimloan',
        'GRANT USAGE ON SCHEMA public TO kimloan',
        'GRANT SELECT ON users TO kimloan',
        'GRANT SELECT, INSERT, UPDATE ON sessions, products TO kimloan',
        'GRANT SELECT, INSERT ON product_prices, audit_logs TO kimloan',
        'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kimloan',
      ]) await db.query(statement);
      await db.query('INSERT INTO local_migrations VALUES ($1,$2)', [name, checksum]);
    }
    await applyPhase2(db);
    await applyIntegration(db);
    await applyFinance(db);
    await applyAccounts(db);
    await applyPeriodRevenue(db);
    await applyDailyRevenue(db);
    await applyUndatedExpenses(db);
    await applyRevenueTotalOnly(db);
    await applyReceiptReconciliation(db);
    await db.query('COMMIT');
    console.log('PostgreSQL cục bộ sẵn sàng tại 127.0.0.1:' + port);
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    await db.end();
  }
}

await setup();
if (process.argv[2] === 'Run') {
  if (!existsSync(resolve('.next-phase2/BUILD_ID'))) throw new Error('Hãy chạy scripts/local.ps1 Build trước.');
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start',
    '--hostname', '127.0.0.1', '--port', process.env.KIMLOAN_WEB_PORT ?? '3104'], { stdio: 'inherit', env: childEnv, windowsHide: true });
  child.once('error', error => { console.error(error.message); process.exitCode = 1; });
  child.once('exit', code => { process.exitCode = code ?? 1; });
}
