import 'server-only';
import type { Account } from './auth';
import { readPosState } from './pos-proxy';
import { check, record, StockError } from './stock-input';
import { readAccess, need, transaction } from './stock-ledger';
import type {PosSkuCorrection} from './pos-sku-correction';
import {database} from './db';

export const firstPosDay = '2026-12-20';
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

type Sale = { day: string; sku: string; name: string; size: string; sold: number; returned: number };

export async function posReport(from = firstPosDay, to = dayFormat.format(new Date()), includeMetrics = false, afterBill?:string) {
  let payload: Record<string, unknown>;
  try { payload = record(await readPosState()); }
  catch { throw new StockError('Chưa kết nối được POS. Hãy thử lại.', 502); }
  check(Array.isArray(payload.h), 'Dữ liệu POS không hợp lệ.', 502);
  const anchors=afterBill?payload.h.map(record).filter(bill=>bill.short===afterBill):[];
  check(!afterBill||anchors.length===1&&typeof anchors[0].date==='string'&&Number.isFinite(Date.parse(anchors[0].date)),
    'Không tìm được duy nhất hóa đơn bắt đầu đồng bộ tồn trong POS.',409);
  const anchorDate=anchors.length?String(anchors[0].date):null;
  const anchorTime=anchorDate?Date.parse(anchorDate):null;
  const corrections=new Map((await database().query<{id:string;value:PosSkuCorrection}>(`
    SELECT entity_id AS id,after_data AS value FROM stock_audit
    WHERE entity='pos-bill' AND operation='correct-sku' ORDER BY id
  `)).rows.map(row=>[row.id,row.value]));
  const daily = new Map<string, number>();
  const sales = new Map<string, Sale>();
  const identities = new Set<string>();
  const incomplete = new Set<string>();
  let orders = 0, units = 0, orderRevenue = 0n, cost = 0n, missingCost = false;
  for (const value of payload.h) {
    const bill = record(value);
    check(typeof bill.date === 'string' && Number.isFinite(Date.parse(bill.date)), 'Có hóa đơn POS thiếu ngày hợp lệ.', 502);
    const day = dayFormat.format(new Date(bill.date));
    if (day < firstPosDay || day < from || day > to) continue;
    if(anchorTime!==null){
      const stamp=Date.parse(bill.date);
      if(stamp<anchorTime||bill.id===anchors[0].id)continue;
      if(stamp===anchorTime){
        const short=bill.short;
        check(typeof short==='string'&&/^KL\d{8}-\d+$/.test(short),
          'Có hóa đơn cùng giờ với mốc nhưng không xác định được thứ tự.',409);
        if(Number(short.split('-').at(-1))<=Number(afterBill!.split('-').at(-1)))continue;
      }
    }
    check(typeof bill.id === 'string' && bill.id && !identities.has(bill.id), 'Danh sách POS có mã hóa đơn trùng hoặc thiếu.', 502);
    identities.add(bill.id);
    const status = bill.status || '';
    check(['', 'exchanged', 'cancel', 'refund'].includes(String(status)), 'Có hóa đơn POS với trạng thái chưa hỗ trợ.', 502);
    const canceled = status === 'cancel' || status === 'refund';
    const net = canceled ? 0 : bill.exchangeFrom ? bill.exchangeDiff : bill.total;
    check(typeof net === 'number' && Number.isSafeInteger(net), 'Có hóa đơn POS thiếu doanh thu thuần hợp lệ.', 502);
    const total = (daily.get(day) ?? 0) + net;
    check(Number.isSafeInteger(total), 'Tổng doanh thu POS vượt giới hạn.', 502);
    daily.set(day, total);
    if (canceled) continue;
    if(includeMetrics&&!bill.exchangeFrom){orders++;orderRevenue+=BigInt(net);}
    const groups = bill.exchangeFrom
      ? [[bill.exchangeNew, 'sold'], [bill.exchangeReturned, 'returned']] as const
      : [[bill.items, 'sold']] as const;
    if ((!bill.exchangeFrom && bill.exchange) || groups.some(([items]) => !Array.isArray(items) || !items.length)) {
      incomplete.add(day);
      if(includeMetrics)missingCost=true;
      continue;
    }
    const valid = groups.every(([items]) => (items as unknown[]).every(item => {
      if (!item || typeof item !== 'object') return false;
      const row = item as Record<string, unknown>;
      return typeof row.code === 'string' && row.code.trim() && typeof row.qty === 'number'
        && Number.isSafeInteger(row.qty) && row.qty > 0;
    }));
    if (!valid) { incomplete.add(day); if(includeMetrics)missingCost=true; continue; }
    const correction=corrections.get(bill.id);
    const correctedQty=correction&&!bill.exchangeFrom?(bill.items as unknown[]).map(record)
      .filter(item=>String(item.code).trim().toUpperCase()===correction.from).reduce((total,item)=>total+Number(item.qty),0):0;
    if(correction&&correctedQty!==correction.quantity)incomplete.add(day);
    for (const [items, direction] of groups) {
      for (const value of items as unknown[]) {
        const item = record(value);
        if(includeMetrics){
          const qty=Number(item.qty);
          const price=Number(item.cost);
          if(!bill.exchangeFrom)units+=qty;
          if(!Number.isSafeInteger(price)||price<=0)missingCost=true;
          else cost+=BigInt(price)*BigInt(qty)*(direction==='returned'?-1n:1n);
        }
        const original = String(item.code).trim().toUpperCase();
        const corrected=correction&&correctedQty===correction.quantity&&original===correction.from?correction:null;
        const sku = corrected?.to??original;
        const name = corrected?.name??(typeof item.name === 'string' ? item.name : sku);
        const size = typeof item.size === 'string' && item.size.trim() && item.size.trim() !== 'Không chọn' ? item.size.trim() : 'Chưa ghi size';
        const key = JSON.stringify([day, sku, size]);
        const row = sales.get(key) ?? {day, sku, name, size, sold:0, returned:0};
        row[direction] += Number(item.qty);
        sales.set(key, row);
      }
    }
  }
  return {anchorDate,daily:[...daily].sort(([a],[b])=>a.localeCompare(b)),
    sales:[...sales.values()].sort((a,b)=>b.day.localeCompare(a.day)||a.sku.localeCompare(b.sku,'vi',{numeric:true})||a.size.localeCompare(b.size,'vi',{numeric:true})),
    incomplete:[...incomplete].sort(),
    metrics:{orders,units,orderRevenue,cost:missingCost?null:cost}};
}

export async function syncPosRevenue(actor:Account) {
  check(actor.role === 'owner', 'Chỉ chủ dự án được đồng bộ doanh thu POS.', 403);
  const {daily} = await posReport();
  return transaction(async client => {
    const access = await readAccess(client,actor);
    need(access,'revenueRead');
    need(access,'revenueWrite');
    const blocked:string[]=[];
    let created=0, updated=0, matched=0;
    for (const [day, amount] of daily) {
      if (amount < 0) { blocked.push(day); continue; }
      const source = 'POS-DAILY-'+day;
      const prior = (await client.query(`SELECT f.*,entry_date::text AS entry_date,
        coalesce(amount,cash+transfer)::text AS total FROM finance_entries f WHERE kind='revenue' AND entry_date=$1 FOR UPDATE`,[day])).rows[0];
      if (prior?.voided_at || (prior && prior.source_ref!==source && prior.total!==String(amount))) {
        blocked.push(day);
        continue;
      }
      if (prior?.total===String(amount)) { matched++; continue; }
      const note='Doanh thu thuần từ POS';
      const after = prior
        ? (await client.query('UPDATE finance_entries SET amount=$1,version=version+1 WHERE id=$2 RETURNING *,entry_date::text AS entry_date',[amount,prior.id])).rows[0]
        : (await client.query(`INSERT INTO finance_entries(kind,entry_date,amount,note,source_ref)
            VALUES('revenue',$1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING *,entry_date::text AS entry_date`,[day,amount,note,source])).rows[0];
      if(!after){blocked.push(day);continue;}
      await client.query('INSERT INTO finance_audit(entry_id,actor_id,before_data,after_data) VALUES($1,$2,$3,$4)',
        [after.id,actor.id,prior??null,after]);
      if(prior)updated++;else created++;
    }
    return {created,updated,matched,blocked};
  });
}
