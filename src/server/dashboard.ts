import 'server-only';
import { database } from './db';

export async function dashboardMetrics() {
  const db=database();
  const [series, products, totals] = await Promise.all([
    db.query<{day:string; revenue:string|null; expense:string|null}>(`
      SELECT entry_date::text AS day,
        sum(cash::numeric+transfer) FILTER(WHERE kind='revenue')::text AS revenue,
        sum(amount) FILTER(WHERE kind<>'revenue')::text AS expense
      FROM finance_entries GROUP BY entry_date ORDER BY entry_date DESC LIMIT 14
    `),
    db.query<{sku:string; name:string; sold:string}>(`
      SELECT p.sku,p.name,sum(l.quantity)::text AS sold FROM products p
      JOIN stock_document_lines l ON p.id=l.product_id
      JOIN stock_documents d ON d.id=l.document_id AND d.version=l.version
      WHERE d.kind IN ('sale_day','sale_period') AND NOT d.canceled AND l.quantity>0
      GROUP BY p.id ORDER BY sum(l.quantity) DESC,p.sku LIMIT 5
    `),
    db.query<{revenue:string|null; expense:string|null; receipt:string|null; received:string|null; sold:string|null; net:string|null}>(`
      WITH money AS (
        SELECT sum(cash::numeric+transfer) FILTER(WHERE kind='revenue') AS revenue,
          sum(amount) FILTER(WHERE kind<>'revenue') AS expense,
          count(DISTINCT kind) FILTER(WHERE kind<>'revenue')=2 AS complete_expenses FROM finance_entries
      ), stock AS (
        SELECT sum(l.quantity) FILTER(WHERE d.kind='receipt') AS received,
          sum(l.quantity) FILTER(WHERE d.kind IN ('sale_day','sale_period')) AS sold,
          CASE WHEN bool_and(l.unit_price IS NOT NULL) FILTER(WHERE d.kind='receipt')
            THEN sum(l.quantity::numeric*l.unit_price) FILTER(WHERE d.kind='receipt') END AS receipt
        FROM stock_documents d JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
        WHERE NOT d.canceled
      ) SELECT revenue::text,expense::text,received::text,sold::text,receipt::text,
          CASE WHEN complete_expenses THEN (revenue-receipt-expense)::text END AS net
        FROM money CROSS JOIN stock
    `),
  ]);
  return {series:series.rows.reverse(), products:products.rows, totals:totals.rows[0]};
}
