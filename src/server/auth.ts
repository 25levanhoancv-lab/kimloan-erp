import 'server-only';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { database } from './db';
import { requestOrigin } from '../lib/request-origin';
import { createCloudLoginLimiter } from '../lib/cloud-login-limit';

const derive = promisify(scrypt);
const cookieName = 'kimloan_session';
const duration = 8 * 60 * 60;
const allowCloudLogin = createCloudLoginLimiter();
export type Account = { id: string; display_name: string; role: 'owner' | 'manager' | 'staff' };

function digest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function signIn(username: string, password: string) {
  const origin = requestOrigin(await headers());
  if (!origin) return false;
  if (process.env.KIMLOAN_DB_URL && !allowCloudLogin(username)) return false;
  const result = await database().query<Account & { password_hash: string }>(
    'SELECT id, display_name, role, password_hash FROM users WHERE username = $1 AND active', [username],
  );
  const account = result.rows[0];
  const [salt, expected] = (account?.password_hash ?? ('0'.repeat(32) + ':' + '0'.repeat(128))).split(':');
  const actual = await derive(password, salt, 64) as Buffer;
  if (!timingSafeEqual(actual, Buffer.from(expected, 'hex')) || !account) return false;

  const token = randomBytes(32).toString('hex');
  const session = await database().query(`
    WITH verified AS (
      SELECT id FROM users WHERE id=$2 AND active AND password_hash=$4 FOR SHARE
    )
    INSERT INTO sessions(token_hash,user_id,expires_at) SELECT $1,id,$3 FROM verified
  `, [digest(token), account.id, new Date(Date.now() + duration * 1000), account.password_hash]);
  if(session.rowCount!==1) return false;
  (await cookies()).set(cookieName, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: duration,
    secure: origin.startsWith('https://') || process.env.KIMLOAN_SECURE_COOKIES === '1',
  });
  return true;
}

export async function currentUser() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const result = await database().query<Account>(
    'SELECT u.id, u.display_name, u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE token_hash=$1 AND expires_at > now() AND u.active',
    [digest(token)],
  );
  return result.rows[0] ?? null;
}

export async function requireUser(allowStaff=false) {
  const user = await currentUser();
  if (!user) redirect('/dang-nhap');
  if(user.role==='staff'&&!allowStaff)redirect('/pos');
  return user;
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await database().query('UPDATE sessions SET expires_at = now() WHERE token_hash = $1', [digest(token)]);
  jar.set(cookieName, '', { path: '/', httpOnly: true, sameSite: 'lax', maxAge: 0 });
}

export async function changePassword(account: Account, oldPassword: string, nextPassword: string) {
  const client=await database().connect();
  try {
    await client.query('BEGIN');
    const row=(await client.query<{password_hash:string}>(
      'SELECT password_hash FROM users WHERE id=$1 AND active FOR UPDATE',[account.id])).rows[0];
    if (!row) { await client.query('ROLLBACK'); return false; }
    const [salt,expected]=row.password_hash.split(':');
    if(!timingSafeEqual(await derive(oldPassword,salt,64) as Buffer,Buffer.from(expected,'hex'))) {
      await client.query('ROLLBACK');
      return false;
    }
    const nextSalt=randomBytes(16).toString('hex');
    const nextHash=await derive(nextPassword,nextSalt,64) as Buffer;
    const updated=await client.query('UPDATE users SET password_hash=$1 WHERE id=$2',[nextSalt+':'+nextHash.toString('hex'),account.id]);
    if(updated.rowCount!==1) throw new Error('Không thể đổi mật khẩu.');
    await client.query('UPDATE sessions SET expires_at=now() WHERE user_id=$1 AND expires_at>now()',[account.id]);
    await client.query("INSERT INTO account_audit(user_id,event) VALUES($1,'password_changed')",[account.id]);
    await client.query('COMMIT');
    return true;
  } catch(error) {await client.query('ROLLBACK');throw error;}
  finally {client.release();}
}
