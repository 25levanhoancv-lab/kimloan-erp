import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export async function applyIntegration(db) {
  const name = '003_local_integration.sql';
  const sql = readFileSync(new URL('../db/migrations/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const hash = createHash('sha256').update(sql).digest('hex');
  const existing = (await db.query('SELECT checksum FROM local_migrations WHERE name=$1', [name])).rows[0];
  if (existing) {
    if (existing.checksum !== hash) throw new Error('Nội dung migration tích hợp đã thay đổi.');
    return;
  }
  await db.query(sql);
  await db.query('INSERT INTO local_migrations(name,checksum) VALUES ($1,$2)', [name, hash]);
}
