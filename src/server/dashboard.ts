import 'server-only';
import { database } from './db';
import { confirmedRevenue } from './revenue-report';
import { transaction } from './stock-ledger';

export async function dashboardMetrics() {
  const db=database();
  const [series, products, month, confirmed] = await Promise.all([
    db.query<{day:string; revenue:string|null; expense:string|null}>(`
      SELECT entry_date::text AS day,
        sum(coalesce(amount::numeric,cash::numeric+transfer)) FILTER(WHERE kind='revenue')::text AS revenue,
        sum(amount) FILTER(WHERE kind<>'revenue')::text AS expense
      FROM finance_entries WHERE entry_date IS NOT NULL AND voided_at IS NULL GROUP BY entry_date ORDER BY entry_date DESC LIMIT 14
    `),
    db.query<{sku:string; name:string; sold:string}>(`
      WITH sales AS (
        SELECT l.product_id,l.quantity FROM stock_document_lines l
        JOIN stock_documents d ON d.id=l.document_id AND d.version=l.version
        WHERE d.kind IN ('sale_day','sale_period') AND NOT d.canceled
        UNION ALL
        SELECT (item->>'id')::bigint,(item->>'sold')::bigint FROM stock_audit a
        CROSS JOIN LATERAL jsonb_array_elements(a.after_data->'items') item
        WHERE a.entity='period' AND a.operation='close-unknown'
      )
      SELECT p.sku,p.name,sum(s.quantity)::text AS sold FROM products p JOIN sales s ON p.id=s.product_id
      WHERE s.quantity>0 GROUP BY p.id ORDER BY sum(s.quantity) DESC,p.sku LIMIT 5
    `),
    db.query<{from:string;to:string;total:string|null;recorded:number}>(`
      WITH local_day AS (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today),
      span AS (SELECT date_trunc('month',today)::date AS first,today FROM local_day)
      SELECT first::text AS "from",today::text AS "to",sum(coalesce(f.amount::numeric,f.cash::numeric+f.transfer))::text AS total,
        count(f.id)::int AS recorded
      FROM span LEFT JOIN finance_entries f ON f.kind='revenue' AND f.voided_at IS NULL AND f.entry_date BETWEEN first AND today
      GROUP BY first,today
    `),
    transaction(confirmedRevenue),
  ]);
  const currentMonth=month.rows[0];
  return {series:series.rows.reverse(),products:products.rows,month:{...currentMonth,conflict:confirmed.some(row=>
    row.daily!==null&&row.daily!==row.amount&&row.from<=currentMonth.to&&row.to>=currentMonth.from)}};
}
