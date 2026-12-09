import 'server-only';
import type { PoolClient } from 'pg';
import type {Account} from './auth';
import { audit } from './stock-ledger';
import {check,record,text} from './stock-input';
import {filters,filterSql} from './finance';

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
