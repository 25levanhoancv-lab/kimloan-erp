import 'server-only';
import type { Account } from './auth';
import { database } from './db';
import { check, integer, record, text } from './stock-input';
import { need, readAccess, transaction } from './stock-ledger';

export type FinanceKind = 'investment' | 'operating' | 'revenue';
export type FinanceRow = {
  id: string; kind: FinanceKind; entry_date: string|null; amount: string | null; cash: string | null;
  transfer: string | null; description: string | null; category: string | null; payer: string | null; note:string|null; version: number;
};

export const revenueTotal=(row:Pick<FinanceRow,'amount'|'cash'|'transfer'>)=>
  row.amount??String(BigInt(row.cash!)+BigInt(row.transfer!));

function day(value: unknown) {
  check(typeof value === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value), 'Ngày phải đúng định dạng.');
  const date = new Date(value + 'T00:00:00Z');
  check(!Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value, 'Ngày không hợp lệ.');
  return value;
}

export function filters(query: URLSearchParams, revenue: boolean) {
  const from = query.get('tu') ? day(query.get('tu')) : null;
  const to = query.get('den') ? day(query.get('den')) : null;
  check(!from || !to || from <= to, 'Khoảng ngày không hợp lệ.');
  const kind = query.get('loai') || null;
  check(!kind || (!revenue && ['investment', 'operating'].includes(kind)), 'Loại chi phí không hợp lệ.');
  const search = (query.get('q') ?? '').trim().slice(0, 150);
  const payer=revenue?null:query.get('nguoi')||null;
  const undated=!revenue&&query.get('chua-ngay')==='1';
  return [revenue, from, to, kind, search,payer,undated];
}

export const filterSql = `
  WHERE voided_at IS NULL AND (kind = 'revenue') = $1 AND ($2::date IS NULL OR entry_date >= $2)
    AND ($3::date IS NULL OR entry_date <= $3) AND ($4::text IS NULL OR kind = $4)
    AND ($5::text = '' OR strpos(lower(concat_ws(' ', description, category, payer,note,
      CASE WHEN $1 THEN to_char(entry_date,'DD/MM/YYYY') END)), lower($5)) > 0)
    AND ($6::text IS NULL OR payer=$6) AND (NOT $7::boolean OR entry_date IS NULL)
`;

export async function expenseBreakdown(query: URLSearchParams) {
  const group = query.get('tong-hop');
  check(group === 'payer' || group === 'category' || group === 'kind','Cách tổng hợp không hợp lệ.');
  const {rows}=await database().query<{label:string; total:string}>(`
    SELECT ${group} AS label,sum(amount)::text AS total FROM finance_entries ${filterSql}
    GROUP BY ${group} ORDER BY sum(amount) DESC,${group}
  `,filters(query,false));
  return rows;
}

export async function financeList(query: URLSearchParams, revenue: boolean, exportAll = false) {
  const params = filters(query,revenue);
  const result = await database().query<FinanceRow & { total_rows: string; filtered_total: string; updated_by:string|null }>(`
    SELECT id,kind,entry_date::text,amount,cash,transfer,description,category,payer,note,version,
      count(*) OVER() AS total_rows, sum(COALESCE(amount::numeric, cash::numeric+transfer)) OVER()::text AS filtered_total,
      (SELECT u.display_name FROM finance_audit a JOIN users u ON u.id=a.actor_id
        WHERE a.entry_id=finance_entries.id ORDER BY a.id DESC LIMIT 1) AS updated_by
    FROM finance_entries
    ${filterSql}
    ORDER BY entry_date DESC NULLS LAST,id DESC LIMIT $8 OFFSET $9
  `, [...params, exportAll ? 10001 : 100, exportAll ? 0 : (Math.max(1, Math.min(100000, Number.parseInt(query.get('trang') ?? '',10) || 1)) - 1)*100]);
  check(!exportAll || result.rows.length <= 10000, 'Hãy thu hẹp khoảng thời gian để xuất tối đa 10.000 dòng.');
  return result.rows;
}

export async function financeHistory(id: string,revenue: boolean) {
  const { rows } = await database().query<{
    id:string; display_name:string; changed_at:Date; before_data:FinanceRow|null; after_data:FinanceRow;
  }>(`SELECT a.id,u.display_name,a.changed_at,a.before_data,a.after_data
      FROM finance_audit a JOIN users u ON u.id=a.actor_id JOIN finance_entries f ON f.id=a.entry_id
      WHERE a.entry_id=$1 AND (f.kind='revenue')=$2 ORDER BY a.id DESC`, [id,revenue]);
  return rows;
}

export async function expenseOverview() {
  return (await database().query<Record<string,string|null>>(`SELECT
    count(*)::text AS count,sum(amount)::text AS total,
    sum(amount) FILTER(WHERE kind='investment')::text AS investment,
    sum(amount) FILTER(WHERE kind='operating')::text AS operating,
    sum(amount) FILTER(WHERE payer='Kiệt')::text AS owner,
    sum(amount) FILTER(WHERE payer='Ba')::text AS father,
    sum(amount) FILTER(WHERE payer='Quỳnh')::text AS quynh
    FROM finance_entries WHERE kind IN ('investment','operating') AND voided_at IS NULL`)).rows[0];
}

export async function voidExpense(actor:Account,value:unknown) {
  const data=record(value);
  const id=integer(data.id,'Mã khoản chi',true);
  const reason=text(data.reason,'Lý do',300,true);
  return transaction(async client=>{
    check(actor.role==='owner','Chỉ chủ dự án được hủy hiệu lực khoản chi.',403);
    const prior=(await client.query("SELECT * FROM finance_entries WHERE id=$1 AND kind<>'revenue' AND voided_at IS NULL FOR UPDATE",[id])).rows[0];
    check(prior&&String(prior.version)===String(data.version),'Khoản chi đã thay đổi hoặc đã hủy.',409);
    const after=(await client.query('UPDATE finance_entries SET voided_at=clock_timestamp(),version=version+1 WHERE id=$1 RETURNING *',[id])).rows[0];
    await client.query('INSERT INTO finance_audit(entry_id,actor_id,before_data,after_data) VALUES($1,$2,$3,$4)',[id,actor.id,prior,{...after,reason}]);
    return {message:'Đã hủy hiệu lực khoản chi và giữ lịch sử.'};
  });
}

export async function changeFinance(actor: Account, value: unknown) {
  const data = record(value);
  const { kind } = data;
  check(kind === 'investment' || kind === 'operating' || kind === 'revenue', 'Loại dữ liệu không hợp lệ.');
  const revenue = kind === 'revenue';
  const date = !revenue&&!data.date?null:day(data.date);
  const fields = [
    kind, date, integer(data.amount,revenue?'Tổng doanh thu':'Số tiền'),
    revenue ? null : text(data.description, 'Nội dung',500,true),
    revenue ? null : text(data.category,'Hạng mục',100,true),
    revenue ? null : text(data.payer,'Người chi',100,true),
    text(data.note,'Ghi chú',500)||null,
  ];
  const id = data.id ? integer(data.id,'Mã bản ghi',true) : null;
  return transaction(async client => {
    const access = await readAccess(client, actor);
    need(access, revenue ? 'revenueRead' : 'expenseRead');
    need(access, revenue ? 'revenueWrite' : 'expenseWrite');
    const columns = 'id,kind,entry_date::text,amount,cash,transfer,description,category,payer,note,version';
    const prior = id ? (await client.query<FinanceRow>(`SELECT ${columns} FROM finance_entries WHERE id=$1 AND voided_at IS NULL FOR UPDATE`,[id])).rows[0] : null;
    if (id) {
      check(prior && (prior.kind === 'revenue') === revenue, 'Không tìm thấy bản ghi.',404);
      check(String(prior.version) === String(data.version), 'Bản ghi đã thay đổi. Hãy tải lại trang.',409);
      if(revenue)check(prior.entry_date===date,'Ngày doanh thu đã ghi không thể đổi khi chỉnh sửa.',409);
    }
    const sql = id
      ? `UPDATE finance_entries SET kind=$1,entry_date=$2,amount=$3,description=$4,category=$5,payer=$6,note=$7,version=version+1 WHERE id=$8 RETURNING ${columns}`
      : `INSERT INTO finance_entries(kind,entry_date,amount,description,category,payer,note) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING ${columns}`;
    const after = (await client.query<FinanceRow>(sql,id ? [...fields,id] : fields)).rows[0];
    await client.query('INSERT INTO finance_audit(entry_id,actor_id,before_data,after_data) VALUES($1,$2,$3,$4)', [after.id,actor.id,prior,after]);
    return after;
  });
}
