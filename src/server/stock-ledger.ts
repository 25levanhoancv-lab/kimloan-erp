import 'server-only';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { Account } from './auth';
import { database } from './db';
import { check, type Kind, type Permission } from './stock-input';

export type Opening = { at: string; quantity: string; orderingOnly?: boolean };
export type Movement = { id: string; version: number; kind: Kind | 'adjust'; start: string; end: string | null; quantity: string; atClose?: boolean; untimed?: boolean };
export type Item = { id: string; sku: string; name: string };
export const localStockDay = (instant:string) => new Date(Date.parse(instant)+7*60*60*1000).toISOString().slice(0,10);
type EntryRow = { id: string; version: number; kind: Kind; starts_at: Date; ends_at: Date | null; quantity: string; code: string };
type AdjustmentRow = { id: string; starts_at: Date; quantity: string };

export function checksum(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await database().connect();
  try {
    await client.query('BEGIN');
    // One branch uses a single transaction lock for ledger and permission writes.
    await client.query('SELECT pg_advisory_xact_lock(490072)');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function readAccess(client: PoolClient, account: Account) {
  if(account.role==='staff')return (_key:Permission)=>false;
  const rows = account.role === 'owner' ? [] : (await client.query<{ permission: Permission }>(
    'SELECT permission FROM stock_permissions WHERE user_id=$1 AND enabled', [account.id],
  )).rows;
  const granted = new Set(rows.map(row => row.permission));
  return (key: Permission) => account.role === 'owner' || granted.has(key);
}
export type Access = Awaited<ReturnType<typeof readAccess>>;

export function need(access: Access, right: Permission) {
  check(access(right), 'Tài khoản chưa có quyền thực hiện thao tác này.', 403);
}

export async function audit(client: PoolClient, account: Account, entity: string, id: string,
  operation: string, previous: unknown, next: unknown, reason = '') {
  await client.query(`
    INSERT INTO stock_audit(actor_id,entity,entity_id,operation,before_data,after_data,reason)
    VALUES ($1,$2,$3,$4,$5,$6,$7)
  `, [account.id, entity, id, operation, previous == null ? null : JSON.stringify(previous), next == null ? null : JSON.stringify(next), reason]);
}

export async function mapProducts(client: PoolClient, skus: string[]) {
  const rows = (await client.query<Item>('SELECT id,sku,name FROM products WHERE sku=ANY($1)', [skus])).rows;
  const map = new Map(rows.map(row => [row.sku, row]));
  for (const sku of skus) check(map.has(sku), 'Không tìm thấy mã sản phẩm: ' + sku);
  return map;
}

export async function opening(client: PoolClient, id: string): Promise<Opening | null> {
  const { rows } = await client.query<{ opened_at: Date; quantity: string }>(`
    SELECT w.opened_at,s.quantity FROM warehouse_clock w JOIN opening_stock s ON s.product_id=$1
  `, [id]);
  if(rows.length) return {at:rows[0].opened_at.toISOString(),quantity:rows[0].quantity};
  const snapshot=await untimedPeriod(client,id);
  if(!snapshot) return null;
  // This comparison boundary orders the initial balance before the first receipt.
  return {at:new Date(Date.parse(snapshot.openingBefore)-1).toISOString(),quantity:'0',orderingOnly:true};
}

export async function untimedPeriod(client:PoolClient,id:string) {
  const {rows:[row]}=await client.query<{openingBefore:string;anchor:string;sold:string;actual:string;cutoff:string|null;cutoffDate:string|null;code:string}>(`
    SELECT a.entity_id AS code, a.after_data->>'openingBefore' AS "openingBefore",a.after_data->>'anchor' AS anchor,
      item->>'sold' AS sold,item->>'actual' AS actual,
      (SELECT d.after_data->>'cutoff' FROM stock_audit d WHERE d.entity='period' AND d.operation='date'
        AND d.entity_id=a.entity_id ORDER BY d.id DESC LIMIT 1) AS cutoff,
      (SELECT d.after_data->>'date' FROM stock_audit d WHERE d.entity='period' AND d.operation='date-day'
        AND d.entity_id=a.entity_id ORDER BY d.id DESC LIMIT 1) AS "cutoffDate"
    FROM stock_audit a CROSS JOIN LATERAL jsonb_array_elements(a.after_data->'items') item
    WHERE a.entity='period' AND a.operation='close-unknown' AND item->>'id'=$1`,[id]);
  return row;
}

export async function movements(client: PoolClient, id: string, exclude?: string): Promise<Movement[]> {
  const orders = (await client.query<EntryRow>(`
    SELECT d.id,d.version,d.kind,coalesce(d.stock_effective_at,d.starts_at) AS starts_at,d.ends_at,l.quantity,d.code
    FROM stock_documents d JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
    WHERE l.product_id=$1 AND d.kind<>'count' AND NOT d.canceled AND ($2::bigint IS NULL OR d.id<>$2)
      AND (d.receipt_reconciliation IS NULL OR d.receipt_reconciliation='additional')
    ORDER BY d.id
  `, [id, exclude ?? null])).rows;
  const adjustments = (await client.query<AdjustmentRow>(`
    SELECT a.id,d.starts_at,a.quantity FROM stock_adjustments a JOIN stock_documents d ON d.id=a.count_id
    WHERE a.product_id=$1 AND a.approved_at IS NOT NULL ORDER BY a.id
  `, [id])).rows;
  const snapshot=await untimedPeriod(client,id);
  return [
    ...orders.map(row => ({ id: row.id, version: row.version, kind: row.kind, start: row.starts_at.toISOString(), end: row.ends_at?.toISOString() ?? null, quantity: row.quantity,
      ...(row.kind==='sale_period' && row.code.startsWith('KKKY-') ? {atClose:true} : {}) })),
    ...adjustments.map(row => ({ id: row.id, version: 1, kind: 'adjust' as const, start: row.starts_at.toISOString(), end: null, quantity: row.quantity })),
    ...(snapshot ? [{id:snapshot.code,version:1,kind:'sale_period' as const,start:snapshot.cutoff??snapshot.anchor,end:null,
      quantity:snapshot.sold,untimed:!snapshot.cutoff}] : []),
  ];
}

export function stockSummary(base: Opening | null, rows: Movement[], cut?: string) {
  if (cut && (!base || cut < base.at)) return null;
  let exact = Boolean(base);
  let received = 0n;
  let sold = 0n;
  let up = 0n;
  let down = 0n;
  const used: Movement[] = [];
  for (const row of rows) {
    if (base && row.start <= base.at) {
      if (row.end && row.end > base.at) exact = false;
      continue;
    }
    if (cut && row.untimed && cut>=row.start) {exact=false;continue;}
    if (cut && (row.atClose ? row.end! : row.start) > cut) continue;
    if (cut && row.end && row.end > cut) { exact = false; continue; }
    used.push(row);
    const value = BigInt(row.quantity);
    if (row.kind === 'receipt') received += value;
    else if (row.kind !== 'adjust') sold += value;
    else if (value > 0n) up += value;
    else down -= value;
  }
  const quantity = exact && base ? (BigInt(base.quantity) + received - sold + up - down).toString() : null;
  return {
    opening: base?.quantity ?? null, received: received.toString(), sold: sold.toString(), up: up.toString(),
    down: down.toString(), quantity, hash: checksum({ base, used }),
  };
}

export function assertStock(sku: string, base: Opening | null, rows: Movement[], requireOpening = true) {
  check(!requireOpening || base, 'Chưa xác nhận tồn đầu kỳ cho ' + sku + '.');
  if (!base) return;
  const ordered = new Map<string, bigint>();
  for (const row of rows) {
    if (row.start <= base.at) {
      check(!row.end || row.end <= base.at, 'Khoảng bán cắt qua mốc tồn đầu: ' + sku);
      continue;
    }
    const amount = BigInt(row.quantity);
    const delta = row.kind === 'receipt' || row.kind === 'adjust' ? amount : -amount;
    const occurrence = row.atClose ? row.end! : row.start;
    ordered.set(occurrence, (ordered.get(occurrence) ?? 0n) + delta);
  }
  let quantity = BigInt(base.quantity);
  // A time range can consume stock from its earliest possible instant.
  for (const time of Array.from(ordered.keys()).sort()) {
    quantity += ordered.get(time)!;
    check(quantity >= 0n, 'Không đủ tồn đã xác nhận tại mốc giao dịch của ' + sku + '.', 409);
    check(quantity <= 9223372036854775807n, 'Tồn kho vượt giới hạn của ' + sku + '.', 409);
  }
}

export function overlaps(start: string, end: string | null, row: Movement) {
  if (end && row.end) return start < row.end && row.start < end;
  if (end) return start <= row.start && row.start < end;
  if (row.end) return row.start <= start && start < row.end;
  return start === row.start;
}

export async function ensureUnclosed(client: PoolClient, id: string, from: string) {
  const snapshot=await untimedPeriod(client,id);
  check(!snapshot||from>(snapshot.cutoff??snapshot.anchor),'Giao dịch nằm trước kỳ kiểm kê đã chốt.',409);
  check(!snapshot?.cutoffDate||snapshot.cutoff||localStockDay(from)>snapshot.cutoffDate,
    'Giao dịch thuộc ngày kiểm kê chưa xác định giờ hoặc trước ngày đó.',409);
  const closed=(await client.query(`SELECT 1 FROM stock_documents d JOIN stock_document_lines l
    ON l.document_id=d.id AND l.version=d.version
    WHERE l.product_id=$1 AND d.kind='count' AND left(d.code,5)='KKKY-' AND d.starts_at >= $2 LIMIT 1`,[id,from])).rowCount;
  check(!closed,'Mã hàng đã chốt qua thời điểm giao dịch. Cần đối soát trước khi sửa.',409);
}

export async function ensureEditableHistory(client: PoolClient, id: string, from: string) {
  await ensureUnclosed(client,id,from);
  const settled = (await client.query(`
    SELECT 1 FROM stock_adjustments a JOIN stock_documents d ON d.id=a.count_id
    WHERE a.product_id=$1 AND a.approved_at IS NOT NULL AND d.starts_at >= $2 LIMIT 1
  `, [id, from])).rowCount;
  check(!settled, 'Giao dịch nằm trước hoặc tại mốc điều chỉnh đã duyệt. Cần đối soát trước khi sửa lịch sử.', 409);
}
