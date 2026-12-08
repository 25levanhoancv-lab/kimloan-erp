import 'server-only';
import { database } from './db';

export async function profitReport(from: string, to: string) {
  const client=await database().connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const params=[from,to];
    const finance = (await client.query<{revenue:string|null;investment:string|null;operating:string|null}>(`
      SELECT sum(cash::numeric+transfer) FILTER (WHERE kind='revenue')::text AS revenue,
        sum(amount) FILTER (WHERE kind='investment')::text AS investment,
        sum(amount) FILTER (WHERE kind='operating')::text AS operating
      FROM finance_entries WHERE entry_date BETWEEN $1::date AND $2::date
    `,params)).rows[0];
    const stock = (await client.query<{receipt:string|null;received:string|null;sold:string|null;sale:string|null;cost:string|null}>(`
      WITH bounds AS (
        SELECT $1::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' AS begins,
          ($2::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' AS ends
      ), lines AS (
        SELECT d.kind,d.starts_at,d.ends_at,l.product_id,l.quantity,l.unit_price,
          d.starts_at>=b.begins AND coalesce(d.ends_at,d.starts_at)<=b.ends AND d.starts_at<b.ends AS fits
        FROM stock_documents d JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
        CROSS JOIN bounds b
        WHERE NOT d.canceled AND d.kind<>'count' AND left(d.code,5)<>'KKKY-' AND d.starts_at<b.ends
          AND (d.starts_at>=b.begins OR d.ends_at>b.begins)
      ), priced AS (
        SELECT l.*, CASE WHEN o.quantity=0 AND s.price_count=1 AND s.missing=0 AND s.available>=l.quantity
          AND NOT EXISTS (
            SELECT 1 FROM stock_adjustments a JOIN stock_documents c ON c.id=a.count_id
            WHERE a.product_id=l.product_id AND a.approved_at IS NOT NULL AND a.quantity>0
              AND c.starts_at<=coalesce(l.ends_at,l.starts_at)
          ) THEN s.price END AS cost
        FROM lines l
        LEFT JOIN opening_stock o ON o.product_id=l.product_id
        LEFT JOIN LATERAL (
          SELECT count(DISTINCT r.unit_price) AS price_count,count(*) FILTER(WHERE r.unit_price IS NULL) AS missing,
            min(r.unit_price) AS price,sum(r.quantity) FILTER(WHERE d.starts_at<=l.starts_at) AS available
          FROM stock_documents d JOIN stock_document_lines r ON r.document_id=d.id AND r.version=d.version
          JOIN warehouse_clock w ON w.opened_at<d.starts_at
          WHERE NOT d.canceled AND d.kind='receipt' AND r.product_id=l.product_id
            AND (d.starts_at<=l.starts_at OR d.starts_at<l.ends_at)
        ) s ON l.kind<>'receipt'
      )
      SELECT CASE WHEN bool_and(unit_price IS NOT NULL) FILTER(WHERE kind='receipt')
          THEN sum(quantity::numeric*unit_price) FILTER(WHERE kind='receipt') END::text AS receipt,
        sum(quantity) FILTER(WHERE kind='receipt')::text AS received,
        CASE WHEN bool_and(fits) FILTER(WHERE kind<>'receipt')
          THEN sum(quantity) FILTER(WHERE kind<>'receipt') END::text AS sold,
        CASE WHEN bool_and(fits AND unit_price IS NOT NULL) FILTER(WHERE kind<>'receipt' AND quantity>0)
          THEN sum(quantity::numeric*unit_price) FILTER(WHERE kind<>'receipt' AND quantity>0) END::text AS sale,
        CASE WHEN bool_and(fits AND cost IS NOT NULL) FILTER(WHERE kind<>'receipt' AND quantity>0)
          THEN sum(quantity::numeric*cost) FILTER(WHERE kind<>'receipt' AND quantity>0) END::text AS cost
      FROM priced
    `,params)).rows[0];
    const minus = (a:string|null,b:string|null) => a===null||b===null?null:String(BigInt(a)-BigInt(b));
    const costs=finance.investment===null||finance.operating===null?null:String(BigInt(finance.investment)+BigInt(finance.operating));
    const gross=minus(stock.sale,stock.cost);
    const actual=minus(finance.revenue,stock.receipt);
    await client.query('COMMIT');
    return {...finance,...stock,costs,gross,actual,gap:minus(gross,actual),net:minus(actual,costs)};
  } catch(error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {client.release();}
}
