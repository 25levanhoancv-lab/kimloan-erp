import 'server-only';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { database } from './db';

const derive = promisify(scrypt);
const cookieName = 'kimloan_session';
const duration = 8 * 60 * 60;
export type Account = { id: string; display_name: string; role: 'owner' | 'manager' };

function digest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function signIn(username: string, password: string) {
  const result = await database().query<Account & { password_hash: string }>(
    'SELECT id, display_name, role, password_hash FROM users WHERE username = $1', [username],
  );
  const account = result.rows[0];
  const [salt, expected] = (account?.password_hash ?? ('0'.repeat(32) + ':' + '0'.repeat(128))).split(':');
  const actual = await derive(password, salt, 64) as Buffer;
  if (!timingSafeEqual(actual, Buffer.from(expected, 'hex')) || !account) return false;

  const token = randomBytes(32).toString('hex');
  await database().query('INSERT INTO sessions VALUES ($1, $2, $3)', [
    digest(token), account.id, new Date(Date.now() + duration * 1000),
  ]);
  (await cookies()).set(cookieName, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: duration,
    secure: process.env.KIMLOAN_SECURE_COOKIES === '1',
  });
  return true;
}

export async function currentUser() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const result = await database().query<Account>(
    'SELECT u.id, u.display_name, u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE token_hash=$1 AND expires_at > now()',
    [digest(token)],
  );
  return result.rows[0] ?? null;
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect('/dang-nhap');
  return user;
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await database().query('UPDATE sessions SET expires_at = now() WHERE token_hash = $1', [digest(token)]);
  jar.set(cookieName, '', { path: '/', httpOnly: true, sameSite: 'lax', maxAge: 0 });
}
