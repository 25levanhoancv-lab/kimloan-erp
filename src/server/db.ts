import 'server-only';
import { Pool } from 'pg';

const runtime = globalThis as typeof globalThis & { kimloanPool?: Pool };

export function database() {
  if (runtime.kimloanPool) return runtime.kimloanPool;
  const cloud = process.env.KIMLOAN_DB_URL;
  if (cloud) {
    const url = new URL(cloud);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
        !url.hostname || !url.username || !url.password || url.pathname.length < 2 ||
        Array.from(url.searchParams).some(([key, value]) => key !== 'sslmode' || value !== 'verify-full')) {
      throw new Error('Cấu hình PostgreSQL Cloud cần thông tin kết nối và TLS xác minh đầy đủ.');
    }
    url.search = '';
    runtime.kimloanPool = new Pool({
      connectionString: url.toString(),
      ssl: { rejectUnauthorized: true },
      connectionTimeoutMillis: 10000,
      max: 8,
    });
    return runtime.kimloanPool;
  }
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
