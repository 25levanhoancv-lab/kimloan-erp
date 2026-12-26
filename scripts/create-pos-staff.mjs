import {createHash,randomBytes,scryptSync} from 'node:crypto';
import {readFileSync} from 'node:fs';
import pg from 'pg';

const {Client}=pg;
const username=process.env.POS_STAFF_USERNAME?.toLowerCase().trim();
const displayName=process.env.POS_STAFF_DISPLAY_NAME?.trim();
const password=process.env.POS_STAFF_PASSWORD;
if(!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(username??'')||!displayName||displayName.length>120||!password||password.length<14||password.length>128){
  console.error('Thông tin tài khoản nhân viên chưa hợp lệ.');
  process.exit(1);
}
const client=new Client({connectionTimeoutMillis:10000});
try{
  await client.connect();
  await client.query('BEGIN');
  await client.query("SELECT pg_advisory_xact_lock(847192604)");
  const migration='011_pos_staff.sql';
  const sql=readFileSync(new URL('../db/migrations/'+migration,import.meta.url),'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
  const checksum=createHash('sha256').update(sql).digest('hex');
  const existing=(await client.query('SELECT checksum FROM local_migrations WHERE name=$1',[migration])).rows[0];
  if(existing&&existing.checksum!==checksum)throw Error('migration checksum');
  if(!existing){
    await client.query(sql);
    await client.query('INSERT INTO local_migrations(name,checksum) VALUES($1,$2)',[migration,checksum]);
  }
  const salt=randomBytes(16).toString('hex');
  const passwordHash=salt+':'+scryptSync(password,salt,64).toString('hex');
  const account=(await client.query(`
    INSERT INTO users(username,display_name,role,password_hash,active)
    VALUES($1,$2,'staff',$3,true) ON CONFLICT(username) DO NOTHING RETURNING id
  `,[username,displayName,passwordHash])).rows[0];
  if(!account)throw Error('account already exists');
  await client.query("INSERT INTO account_audit(user_id,event) VALUES($1,'account_created')",[account.id]);
  await client.query('COMMIT');
  console.log('Đã tạo tài khoản nhân viên '+username+'.');
}catch{
  await client.query('ROLLBACK').catch(()=>{});
  console.error('Chưa tạo được tài khoản. Kiểm tra quyền quản trị, tên đăng nhập và migration.');
  process.exitCode=1;
}finally{await client.end();}
