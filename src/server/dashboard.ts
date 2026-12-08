import 'server-only';
import { database } from './db';

export async function dashboardMetrics() {
  const db=database();
  const [series, products, totals] = await Promise.all([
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
    db.query<{revenue:string|null; expense:string|null; receipt:string|null; received:string|null; sold:string|null; net:string|null}>(`
      WITH money AS (
        SELECT sum(coalesce(amount::numeric,cash::numeric+transfer)) FILTER(WHERE kind='revenue') AS revenue,
          sum(amount) FILTER(WHERE kind<>'revenue') AS expense,
          count(DISTINCT kind) FILTER(WHERE kind<>'revenue')=2 AS complete_expenses FROM finance_entries WHERE voided_at IS NULL
      ), stock AS (
        SELECT sum(l.quantity) FILTER(WHERE d.kind='receipt') AS received,
          sum(l.quantity) FILTER(WHERE d.kind IN ('sale_day','sale_period')) AS sold,
          CASE WHEN bool_and(l.unit_price IS NOT NULL) FILTER(WHERE d.kind='receipt')
            THEN sum(l.quantity::numeric*l.unit_price) FILTER(WHERE d.kind='receipt') END AS receipt
        FROM stock_documents d JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
        WHERE NOT d.canceled
      ), untimed AS (
        SELECT sum((item->>'sold')::bigint) AS sold FROM stock_audit a
        CROSS JOIN LATERAL jsonb_array_elements(a.after_data->'items') item
        WHERE a.entity='period' AND a.operation='close-unknown'
      ) SELECT revenue::text,expense::text,received::text,
          CASE WHEN stock.sold IS NOT NULL OR untimed.sold IS NOT NULL THEN (coalesce(stock.sold,0)+coalesce(untimed.sold,0))::text END AS sold,receipt::text,
          CASE WHEN complete_expenses THEN (revenue-receipt-expense)::text END AS net
        FROM money CROSS JOIN stock CROSS JOIN untimed
    `),
  ]);
  return {series:series.rows.reverse(), products:products.rows, totals:totals.rows[0]};
}
