import 'server-only';
import type { PoolClient } from 'pg';
import type { Account } from './auth';
import { check, identifier, moment, permissions, text, type Kind } from './stock-input';
import { movements, need, opening, stockSummary, type Access, type Item } from './stock-ledger';
import { skuOrder } from './sku-order';

export const views = ['inventory', 'receipts', 'sales', 'counts'] as const;
export type View = typeof views[number];

export function requireView(access: Access, view: View) {
  if (view === 'inventory') need(access, 'stock');
  if (view === 'receipts') need(access, 'receipts');
  if (view === 'sales') check(access('saleWrite') || access('saleEdit'), 'Tài khoản chưa có quyền xem hàng bán.', 403);
  if (view === 'counts') check(access('count') || access('propose') || access('approve'), 'Tài khoản chưa có quyền xem kiểm kê.', 403);
}

export async function settings(client: PoolClient, actor: Account) {
  check(actor.role === 'owner', 'Chỉ chủ dự án được quản lý quyền.', 403);
  const managers = (await client.query(`
    SELECT u.id,u.display_name,
      COALESCE(array_agg(p.permission ORDER BY p.permission) FILTER (WHERE p.enabled),'{}') AS granted
    FROM users u LEFT JOIN stock_permissions p ON u.id=p.user_id
    WHERE u.role='manager' GROUP BY u.id ORDER BY u.id
  `)).rows;
  const history = (await client.query(`
    SELECT a.happened_at,a.operation,a.after_data,u.display_name,target.display_name AS manager
    FROM stock_audit a JOIN users u ON u.id=a.actor_id JOIN users target ON target.id::text=a.entity_id
    WHERE a.entity='permission' ORDER BY a.id DESC LIMIT 50
  `)).rows;
  return { managers, history, permissions };
}

type InventoryRow = Item & {
  opening: string | null; received: string; sold: string; up: string; down: string; quantity: string | null; inventoryValue: string|null;
  purchasePrice:string|null;retailPrice:string|null;retailValue:string|null;
};

async function allInventory(client: PoolClient, search: string, valuationVisible: boolean, retailVisible=false) {
  const rows = (await client.query<InventoryRow>(`
    WITH untimed AS (
      SELECT (item->>'id')::bigint AS product_id,(item->>'sold')::bigint AS sold
      FROM stock_audit a CROSS JOIN LATERAL jsonb_array_elements(a.after_data->'items') item
      WHERE a.entity='period' AND a.operation='close-unknown'
    ), activity AS (
      SELECT l.product_id,CASE WHEN d.receipt_reconciliation IN ('pending','reflected') THEN 'receipt_excluded' ELSE d.kind END AS kind,
        coalesce(d.stock_effective_at,d.starts_at) AS starts_at,l.quantity
      FROM stock_documents d JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
      WHERE NOT d.canceled AND d.kind<>'count'
      UNION ALL
      SELECT a.product_id,'adjust',d.starts_at,a.quantity
      FROM stock_adjustments a JOIN stock_documents d ON d.id=a.count_id WHERE a.approved_at IS NOT NULL
    ), totals AS (
      SELECT a.product_id,
        SUM(a.quantity) FILTER (WHERE a.kind IN ('receipt','receipt_excluded')) AS received,
        SUM(a.quantity) FILTER (WHERE a.kind='receipt') AS stocked,
        SUM(a.quantity) FILTER (WHERE a.kind LIKE 'sale_%') AS sold,
        SUM(a.quantity) FILTER (WHERE a.kind='adjust' AND a.quantity>0) AS up,
        -SUM(a.quantity) FILTER (WHERE a.kind='adjust' AND a.quantity<0) AS down
      FROM activity a LEFT JOIN warehouse_clock w ON true LEFT JOIN untimed u ON u.product_id=a.product_id
      WHERE u.product_id IS NOT NULL OR w.opened_at IS NULL OR a.starts_at>w.opened_at
      GROUP BY a.product_id
    ), historical_prices AS (
      SELECT l.product_id,CASE WHEN count(*)=count(l.unit_price) AND count(DISTINCT l.unit_price)=1
        THEN min(l.unit_price) END AS unit_price
      FROM stock_documents d JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
      WHERE $2::boolean AND d.kind='receipt' AND NOT d.canceled AND
        (d.receipt_reconciliation IS NULL OR d.receipt_reconciliation='additional')
      GROUP BY l.product_id
    ), balances AS (
      SELECT p.id,p.sku,p.name,CASE WHEN u.product_id IS NOT NULL THEN 0 ELSE o.quantity END AS opening,
        coalesce(t.received,0) AS received,coalesce(t.stocked,0) AS stocked,coalesce(t.sold,0)+coalesce(u.sold,0) AS sold,
        coalesce(t.up,0) AS up,coalesce(t.down,0) AS down
      FROM products p LEFT JOIN opening_stock o ON p.id=o.product_id LEFT JOIN totals t ON t.product_id=p.id
        LEFT JOIN untimed u ON u.product_id=p.id
    )
    SELECT p.id,p.sku,p.name,p.opening::text,p.received::text,p.sold::text,p.up::text,p.down::text,
      balance.quantity::text,h.unit_price::text AS "purchasePrice",price.retail_price::text AS "retailPrice",
      (balance.quantity::numeric*h.unit_price)::text AS "inventoryValue",
      (balance.quantity::numeric*price.retail_price)::text AS "retailValue"
    FROM balances p LEFT JOIN historical_prices h ON h.product_id=p.id
    LEFT JOIN LATERAL (
      SELECT retail_price FROM product_prices
      WHERE $3::boolean AND product_id=p.id ORDER BY effective_at DESC,id DESC LIMIT 1
    ) price ON true
    CROSS JOIN LATERAL (SELECT p.opening+p.stocked-p.sold+p.up-p.down AS quantity) balance
    WHERE $1='' OR strpos(lower(p.sku),lower($1))>0 OR strpos(lower(p.name),lower($1))>0
    ORDER BY ${skuOrder}
  `, [search,valuationVisible,retailVisible])).rows;
  return rows;
}

export async function inventory(client: PoolClient, access: Access, search: string, page: number, exportAll = false, retailVisible=false) {
  need(access, 'stock');
  const valuationVisible=access('purchase');
  const rows = await allInventory(client, search, valuationVisible,retailVisible);
  check(!exportAll || rows.length <= 2000, 'Hãy thu hẹp bộ lọc để xuất tối đa 2.000 sản phẩm.');
  const summary = { received: 0n, sold: 0n, up: 0n, down: 0n, quantity: 0n };
  for (const item of rows) {
    summary.received += BigInt(item.received);
    summary.sold += BigInt(item.sold);
    summary.up += BigInt(item.up);
    summary.down += BigInt(item.down);
    if (item.quantity != null) summary.quantity += BigInt(item.quantity);
  }
  const complete = rows.length > 0 && rows.every(item => item.quantity != null);
  const unknownSkus=rows.filter(item=>item.quantity===null).map(item=>item.sku);
  const valued=rows.filter(item=>item.inventoryValue!==null);
  const inventoryValue=valued.length?String(valued.reduce((sum,item)=>sum+BigInt(item.inventoryValue!),0n)):null;
  const retailRows=rows.filter(item=>item.retailValue!==null);
  const pairedRows=retailRows.filter(item=>item.inventoryValue!==null);
  const retailValue=retailRows.length?String(retailRows.reduce((sum,item)=>sum+BigInt(item.retailValue!),0n)):null;
  const potentialGross=pairedRows.length?String(pairedRows.reduce((sum,item)=>sum+BigInt(item.retailValue!)-BigInt(item.inventoryValue!),0n)):null;
  const clock = (await client.query('SELECT opened_at,version FROM warehouse_clock')).rows[0] ?? null;
  const historicalOpening = (await client.query<{before_day:string}>(`
    SELECT to_char((after_data->>'openingBefore')::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD') AS before_day
    FROM stock_audit WHERE entity='period' AND operation='close-unknown' ORDER BY id LIMIT 1
  `)).rows[0] ?? null;
  const pendingReceipts=(await client.query<{code:string;quantity:string}>(`
    SELECT d.code,sum(l.quantity)::text AS quantity FROM stock_documents d
    JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version JOIN products p ON p.id=l.product_id
    WHERE d.receipt_reconciliation='pending' AND NOT d.canceled
      AND ($1='' OR strpos(lower(p.sku),lower($1))>0 OR strpos(lower(p.name),lower($1))>0)
    GROUP BY d.id ORDER BY d.starts_at,d.id`,[search])).rows;
  return {
    clock,historicalOpening,pendingReceipts,valuationVisible,retailVisible,total: rows.length, page, items: exportAll ? rows : rows.slice((page - 1) * 20, page * 20),
    summary: { received: String(summary.received), sold: String(summary.sold), up: String(summary.up), down: String(summary.down),
      knownQuantity: String(summary.quantity), unknownCount: unknownSkus.length,unknownSkus,
      quantity: complete ? String(summary.quantity) : null,inventoryValue,unknownValueCount:rows.length-valued.length,
      retailValue,potentialGross,unknownRetailSkus:rows.filter(item=>item.retailValue===null).map(item=>item.sku),
      unknownGrossSkus:rows.filter(item=>item.retailValue===null||item.inventoryValue===null).map(item=>item.sku),
      unknownPurchaseSkus:rows.filter(item=>item.inventoryValue===null).map(item=>item.sku) },
  };
}

export async function inventoryDetail(client: PoolClient, access: Access, raw: unknown, asOf?: string) {
  need(access, 'stock');
  const id = identifier(raw);
  const product = (await client.query<Item>('SELECT id,sku,name FROM products WHERE id=$1', [id])).rows[0];
  check(product, 'Không tìm thấy sản phẩm.', 404);
  const base = await opening(client, id);
  const rows = await movements(client, id);
  const snapshot = stockSummary(base, rows, asOf ? moment(asOf) : undefined);
  const valuation = !asOf&&access('purchase') ? (await allInventory(client,product.sku,true)).find(item=>item.id===id)?.inventoryValue??null : null;
  return { product, inventoryValue:valuation, opening: base ? {...base,at:base.orderingOnly?null:base.at} : null, snapshot: snapshot ? { ...snapshot, hash: undefined } : null,
    movements: rows.sort((a, b) => b.start.localeCompare(a.start)).slice(0, 250)
      .map(row=>row.untimed?{...row,start:null}:row) };
}

type ListInput = { search: string; from: string | null; to: string | null; page: number; exportAll?: boolean };
type Doc = { id: string; kind: Kind; version: number; code: string; note: string; starts_at: Date; ends_at: Date | null; canceled: boolean; display_name: string };

const kinds = {
  receipts: ['receipt'],
  sales: ['sale_day', 'sale_period'],
  counts: ['count'],
} as const;

export async function listDocuments(client: PoolClient, access: Access, view: Exclude<View,'inventory'>, input: ListInput) {
  requireView(access, view);
  const { search, from, to, page, exportAll } = input;
  const showPrice = view === 'sales' || (view === 'receipts' && access('purchase'));
  const where = `
    WHERE d.kind=ANY($1) AND ($2='' OR strpos(lower(d.code),lower($2))>0 OR EXISTS (
      SELECT 1 FROM stock_document_lines s JOIN products p ON p.id=s.product_id
      WHERE s.document_id=d.id AND s.version=d.version AND
      (strpos(lower(p.sku),lower($2))>0 OR strpos(lower(p.name),lower($2))>0)
    ))
    AND ($3::timestamptz IS NULL OR (CASE WHEN d.ends_at IS NULL THEN d.starts_at >= $3 ELSE d.ends_at > $3 END))
    AND ($4::timestamptz IS NULL OR d.starts_at < $4)
  `;
  const params = [kinds[view], search, from, to];
  const count = (await client.query<{ total: string }>('SELECT count(*) AS total FROM stock_documents d ' + where, params)).rows[0].total;
  const total = Number(count);
  check(!exportAll || total <= 1000, 'Hãy thu hẹp bộ lọc để xuất tối đa 1.000 chứng từ.');
  const price = showPrice
    ? `(SELECT CASE WHEN count(l.unit_price)=count(*) THEN sum(l.quantity::numeric*l.unit_price)::text END
        FROM stock_document_lines l WHERE l.document_id=d.id AND l.version=d.version)`
    : 'NULL::text';
  const items = (await client.query(`
    SELECT d.*,u.display_name,
      (SELECT sum(l.quantity)::text FROM stock_document_lines l WHERE l.document_id=d.id AND l.version=d.version) AS quantity,
      ${price} AS amount
    FROM stock_documents d JOIN users u ON u.id=d.actor_id ${where}
    ORDER BY d.starts_at DESC,d.id DESC LIMIT $5 OFFSET $6
  `, [...params, exportAll ? 1000 : 20, exportAll ? 0 : (page - 1) * 20])).rows;
  return { total, page, items, showPrice };
}

export async function documentDetail(client: PoolClient, access: Access, raw: unknown) {
  const id = identifier(raw);
  const document = (await client.query<Doc>(`
    SELECT d.*,u.display_name FROM stock_documents d JOIN users u ON u.id=d.actor_id WHERE d.id=$1
  `, [id])).rows[0];
  check(document, 'Không tìm thấy chứng từ.', 404);
  const view = document.kind === 'receipt' ? 'receipts' : document.kind === 'count' ? 'counts' : 'sales';
  requireView(access, view);
  const showPrice = view === 'sales' || (view === 'receipts' && access('purchase'));
  const lines = (await client.query(`
    SELECT l.product_id,p.sku,p.name,l.quantity,l.entered_total,l.system_quantity,l.reason,
      ${showPrice ? 'l.unit_price' : 'NULL::bigint'} AS unit_price,
      ${showPrice ? '(l.unit_price::numeric*l.quantity)::text' : 'NULL::text'} AS amount,
      a.id AS adjustment,a.approved_at,a.reason AS adjustment_reason,a.requested_at,
      maker.display_name AS requested_name, approver.display_name AS approved_name,
      a.before_quantity,a.after_quantity,
      (a.approved_by=a.requested_by) AS self_approved
    FROM stock_document_lines l JOIN products p ON p.id=l.product_id
    LEFT JOIN stock_adjustments a ON a.count_id=l.document_id AND a.product_id=l.product_id
    LEFT JOIN users maker ON maker.id=a.requested_by LEFT JOIN users approver ON approver.id=a.approved_by
    WHERE l.document_id=$1 AND l.version=$2 ORDER BY ${skuOrder}
  `, [id, document.version])).rows;
  const history = (await client.query(`
    SELECT a.operation,a.happened_at,a.reason,u.display_name
    FROM stock_audit a JOIN users u ON u.id=a.actor_id
    WHERE a.entity='document' AND a.entity_id=$1 ORDER BY a.id DESC
  `, [id])).rows;
  return { document, lines, history, showPrice };
}

export async function openingHistory(client: PoolClient, actor: Account) {
  check(actor.role === 'owner', 'Chỉ chủ dự án được xem lịch sử thiết lập tồn đầu.', 403);
  return (await client.query(`
    SELECT a.happened_at,a.reason,u.display_name,a.after_data
    FROM stock_audit a JOIN users u ON u.id=a.actor_id WHERE a.entity='opening'
    ORDER BY a.id DESC LIMIT 50
  `)).rows;
}

export function filters(query: URLSearchParams) {
  const search = text(query.get('q'), 'Tìm kiếm', 160);
  const fromDate = query.get('from');
  const toDate = query.get('to');
  const from = fromDate ? moment(fromDate + 'T00:00') : null;
  const to = toDate ? new Date(Date.parse(moment(toDate + 'T00:00')) + 86400000).toISOString() : null;
  check(!from || !to || from < to, 'Khoảng ngày không hợp lệ.');
  const page = Math.min(100000, Number(query.get('page') ?? '1'));
  check(Number.isSafeInteger(page) && page > 0, 'Số trang không hợp lệ.');
  return { search, from, to, page };
}
