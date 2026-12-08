import 'server-only';
import type { Account } from './auth';
import { database } from './db';
import { check, integer, record, text } from './stock-input';
import { need, readAccess, transaction } from './stock-ledger';

export type FinanceKind = 'investment' | 'operating' | 'revenue';
export type FinanceRow = {
  id: string; kind: FinanceKind; entry_date: string; amount: string | null; cash: string | null;
  transfer: string | null; description: string | null; category: string | null; payer: string | null; version: number;
};

function day(value: unknown) {
  check(typeof value === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value), 'Ngày phải đúng định dạng.');
  const date = new Date(value + 'T00:00:00Z');
  check(!Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value, 'Ngày không hợp lệ.');
  return value;
}

function filters(query: URLSearchParams, revenue: boolean) {
  const from = query.get('tu') ? day(query.get('tu')) : null;
  const to = query.get('den') ? day(query.get('den')) : null;
  check(!from || !to || from <= to, 'Khoảng ngày không hợp lệ.');
  const kind = query.get('loai') || null;
  check(!kind || (!revenue && ['investment', 'operating'].includes(kind)), 'Loại chi phí không hợp lệ.');
  const search = (query.get('q') ?? '').trim().slice(0, 150);
  return [revenue, from, to, kind, search];
}

const filterSql = `
  WHERE (kind = 'revenue') = $1 AND ($2::date IS NULL OR entry_date >= $2)
    AND ($3::date IS NULL OR entry_date <= $3) AND ($4::text IS NULL OR kind = $4)
    AND ($5::text = '' OR strpos(lower(concat_ws(' ', description, category, payer)), lower($5)) > 0)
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
  const result = await database().query<FinanceRow & { total_rows: string; filtered_total: string }>(`
    SELECT id,kind,entry_date::text,amount,cash,transfer,description,category,payer,version,
      count(*) OVER() AS total_rows, sum(COALESCE(amount::numeric, cash::numeric+transfer)) OVER()::text AS filtered_total
    FROM finance_entries
    ${filterSql}
    ORDER BY entry_date DESC,id DESC LIMIT $6 OFFSET $7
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

export async function changeFinance(actor: Account, value: unknown) {
  const data = record(value);
  const { kind } = data;
  check(kind === 'investment' || kind === 'operating' || kind === 'revenue', 'Loại dữ liệu không hợp lệ.');
  const revenue = kind === 'revenue';
  const date = day(data.date);
  const fields = [
    kind, date, revenue ? null : integer(data.amount, 'Số tiền'),
    revenue ? integer(data.cash,'Tiền mặt') : null, revenue ? integer(data.transfer,'Chuyển khoản') : null,
    revenue ? null : text(data.description, 'Nội dung',500,true),
    revenue ? null : text(data.category,'Hạng mục',100,true),
    revenue ? null : text(data.payer,'Người chi',100,true),
  ];
  const id = data.id ? integer(data.id,'Mã bản ghi',true) : null;
  return transaction(async client => {
    const access = await readAccess(client, actor);
    need(access, revenue ? 'revenueRead' : 'expenseRead');
    need(access, revenue ? 'revenueWrite' : 'expenseWrite');
    const columns = 'id,kind,entry_date::text,amount,cash,transfer,description,category,payer,version';
    const prior = id ? (await client.query<FinanceRow>(`SELECT ${columns} FROM finance_entries WHERE id=$1 FOR UPDATE`,[id])).rows[0] : null;
    if (id) {
      check(prior && (prior.kind === 'revenue') === revenue, 'Không tìm thấy bản ghi.',404);
      check(String(prior.version) === String(data.version), 'Bản ghi đã thay đổi. Hãy tải lại trang.',409);
    }
    const sql = id
      ? `UPDATE finance_entries SET kind=$1,entry_date=$2,amount=$3,cash=$4,transfer=$5,description=$6,category=$7,payer=$8,version=version+1 WHERE id=$9 RETURNING ${columns}`
      : `INSERT INTO finance_entries(kind,entry_date,amount,cash,transfer,description,category,payer) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${columns}`;
    const after = (await client.query<FinanceRow>(sql,id ? [...fields,id] : fields)).rows[0];
    await client.query('INSERT INTO finance_audit(entry_id,actor_id,before_data,after_data) VALUES($1,$2,$3,$4)', [after.id,actor.id,prior,after]);
    return after;
  });
}
