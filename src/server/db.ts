import 'server-only';
import { Pool } from 'pg';

const runtime = globalThis as typeof globalThis & { kimloanPool?: Pool };

export function database() {
  const password = process.env.KIMLOAN_DB_PASSWORD;
  if (!password) throw new Error('Thiếu cấu hình PostgreSQL cục bộ.');
  runtime.kimloanPool ??= new Pool({
    host: '127.0.0.1',
    port: Number(process.env.KIMLOAN_DB_PORT ?? 55432),
    user: process.env.KIMLOAN_DB_USER ?? 'kimloan',
    database: process.env.KIMLOAN_DB_NAME ?? 'kimloan',
    password,
    max: 8,
  });
  return runtime.kimloanPool;
}
