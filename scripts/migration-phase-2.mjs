import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export async function applyPhase2(db) {
  const name = '002_phase_2_inventory.sql';
  const sql = readFileSync(new URL('../db/migrations/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const hash = createHash('sha256').update(sql).digest('hex');
  const current = (await db.query('SELECT checksum FROM local_migrations WHERE name=$1', [name])).rows[0];
  if (current) {
    if (current.checksum !== hash) throw new Error('Migration giai đoạn 2 đã áp dụng có nội dung khác.');
    return;
  }
  await db.query(sql);
  await db.query('INSERT INTO local_migrations(name,checksum) VALUES ($1,$2)', [name, hash]);
}
