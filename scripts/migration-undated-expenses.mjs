import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
export async function applyUndatedExpenses(db) {
  const name='008_undated_expenses.sql';
  const sql=readFileSync(new URL('../db/migrations/'+name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
  const hash=createHash('sha256').update(sql).digest('hex');
  const row=(await db.query('SELECT checksum FROM local_migrations WHERE name=$1',[name])).rows[0];
  if(row){if(row.checksum!==hash)throw new Error('Migration ngày chi đã thay đổi.');return;}
  await db.query(sql);
  await db.query('INSERT INTO local_migrations(name,checksum) VALUES($1,$2)',[name,hash]);
}