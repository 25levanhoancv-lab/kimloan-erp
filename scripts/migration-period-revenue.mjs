import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

export async function applyPeriodRevenue(db) {
  const name='006_period_revenue.sql';
  const sql=readFileSync(new URL('../db/migrations/'+name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
  const checksum=createHash('sha256').update(sql).digest('hex');
  const result=await db.query('SELECT checksum FROM local_migrations WHERE name=$1',[name]);
  if(result.rowCount) {
    if(result.rows[0].checksum!==checksum) throw new Error('Migration doanh thu kỳ đã thay đổi.');
    return;
  }
  await db.query(sql);
  await db.query('INSERT INTO local_migrations(name,checksum) VALUES($1,$2)',[name,checksum]);
}
