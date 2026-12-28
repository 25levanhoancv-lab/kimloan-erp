import 'server-only';
import type { PoolClient } from 'pg';
import type {Account} from './auth';
import {audit,localStockDay} from './stock-ledger';
import {check,integer,moment,record,text} from './stock-input';
import {filters,filterSql} from './finance';
import {periods} from './stock-period';

export async function supplementPeriodFinance(client:PoolClient,actor:Account,value:unknown) {
  check(actor.role==='owner','Chỉ chủ dự án được bổ sung tài chính của kỳ.',403);
  const input=record(value);
  const ref=text(input.ref,'Mã kỳ',60,true);
  const revenue=integer(input.revenue,'Doanh thu thực tế');
  const through=text(input.through,'Ngày cuối doanh thu',10,true);
  check(/^\d{4}-\d{2}-\d{2}$/.test(through)&&localStockDay(moment(through+'T00:00'))===through,
    'Ngày cuối doanh thu không hợp lệ.');
  const sku=text(input.sku,'Mã hàng',60,true);
  const unitCost=integer(input.unitCost,'Đơn giá vốn',true);
  const reason=text(input.reason,'Căn cứ đối soát',300,true);
  await client.query("SELECT pg_advisory_xact_lock(hashtext('finance-period-supplement'))");
  const closed: {code:string;cutoff:Date|null;cutoffDate:string|null;
    snapshot:{items:{sku:string;cost:string|null;sold:string}[]}}[]=await periods(client,actor);
  const current=closed.find(p=>p.code===ref);
  check(current?.cutoff,'Không tìm thấy kỳ kiểm kê đã chốt có ngày giờ.',404);
  const day=localStockDay(current.cutoff.toISOString());
  const prior=closed.map(p=>p.cutoff?localStockDay(p.cutoff.toISOString()):p.cutoffDate)
    .filter((d):d is string=>d!==null&&d<day).sort().at(-1);
  check(prior&&through>prior&&through<=day,'Ngày cuối doanh thu phải nằm trong kỳ kiểm kê.');
  const line=current.snapshot.items.find(row=>row.sku===sku);
  check(line&&line.cost===null&&BigInt(line.sold)>0n,'Mã này không có giá vốn còn thiếu trong kỳ.');
  const overlap=await client.query(`SELECT 1 FROM finance_period_revenue
    WHERE period_ref=$1 OR (starts_on<=$3::date AND ends_on>$2::date)`,[ref,prior,through]);
  check(!overlap.rowCount,'Doanh thu kỳ này đã được ghi hoặc trùng phạm vi.',409);
  await client.query(`INSERT INTO finance_period_revenue(period_ref,starts_on,ends_on,amount,confirmed_by,resolution)
    VALUES($1,$2::date+1,$3,$4,$5,'period')`,[ref,prior,through,revenue,actor.id]);
  await audit(client,actor,'period-finance',ref,'supplement',null,
    {sku,unitCost,cost:String(BigInt(unitCost)*BigInt(line.sold)),sold:line.sold,revenue,through},reason);
  return {message:'Đã lưu doanh thu và giá vốn bổ sung cho kỳ kiểm kê.'};
}

export async function confirmedRevenue(client:PoolClient) {
  return (await client.query<{ref:string;from:string;to:string;amount:string;daily:string|null;resolution:'period'|'daily'|null}>(`
    SELECT p.period_ref AS ref,p.starts_on::text AS "from",p.ends_on::text AS "to",p.amount::text,
      CASE WHEN p.resolution='period' OR confirmed.daily=totals.daily THEN p.resolution END AS resolution,totals.daily
    FROM finance_period_revenue p
    CROSS JOIN LATERAL (
      SELECT sum(coalesce(d.amount::numeric,d.cash::numeric+d.transfer))::text AS daily FROM finance_entries d
      WHERE d.kind='revenue' AND d.voided_at IS NULL AND d.entry_date BETWEEN p.starts_on AND p.ends_on
    ) totals
    LEFT JOIN LATERAL (
      SELECT after_data->>'daily' AS daily FROM stock_audit WHERE entity='finance-revenue' AND operation='resolve'
        AND entity_id=p.period_ref ORDER BY id DESC LIMIT 1
    ) confirmed ON true ORDER BY p.starts_on
  `)).rows;
}

export async function resolveRevenue(client:PoolClient,actor:Account,value:unknown) {
  check(actor.role==='owner','Chỉ chủ dự án được xác nhận nguồn doanh thu.',403);
  const input=record(value);
  const ref=text(input.ref,'Mã kỳ',60,true);
  const choice=input.choice;
  check(choice==='daily'||choice==='period','Chọn nguồn doanh thu.');
  const row=(await confirmedRevenue(client)).find(r=>r.ref===ref);
  check(row&&row.daily!==null&&row.daily!==row.amount,'Kỳ không có chênh lệch cần xác nhận.',409);
  check(input.daily===row.daily&&input.amount===row.amount,'Số liệu đã đổi. Hãy tải lại trước khi xác nhận.',409);
  await client.query('UPDATE finance_period_revenue SET resolution=$1 WHERE period_ref=$2',[choice,ref]);
  await audit(client,actor,'finance-revenue',ref,'resolve',row,{choice,daily:row.daily,amount:row.amount});
  return {message:'Đã xác nhận nguồn doanh thu.'};
}

export async function revenueDashboard(client:PoolClient,query:URLSearchParams) {
  const cards=(await client.query<{
    today:string|null;month:string|null;total:string|null;
  }>(`
    WITH days AS (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today)
    SELECT sum(coalesce(amount::numeric,cash::numeric+transfer)) FILTER(WHERE entry_date=today)::text AS today,
      sum(coalesce(amount::numeric,cash::numeric+transfer)) FILTER(WHERE entry_date BETWEEN date_trunc('month',today)::date AND today)::text AS month,
      sum(coalesce(amount::numeric,cash::numeric+transfer))::text AS total
    FROM finance_entries CROSS JOIN days WHERE kind='revenue' AND voided_at IS NULL`)).rows[0];
  const series=(await client.query<{date:string;total:string}>(`
    SELECT entry_date::text AS date,coalesce(amount::numeric,cash::numeric+transfer)::text AS total
    FROM finance_entries ${filterSql} ORDER BY entry_date`,filters(query,true))).rows;
  return {cards,series,conflicts:await confirmedRevenue(client)};
}
