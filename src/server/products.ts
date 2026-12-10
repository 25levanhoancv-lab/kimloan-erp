import 'server-only';
import { skuOrder } from './sku-order';
import { database } from './db';

export type Product = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  active: boolean;
  version: number;
  purchase_price: string | null;
  retail_price: string | null;
};
export type ProductInput = Omit<Product, 'id' | 'version'> & { reason: string };

const latestPrice = `
  LEFT JOIN LATERAL (
    SELECT purchase_price, retail_price FROM product_prices
    WHERE product_id = p.id ORDER BY effective_at DESC, id DESC LIMIT 1
  ) price ON true`;
const columns = 'p.*, price.purchase_price, price.retail_price';
export const productPageSize = 20;

export function parseId(value: string) {
  return /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;
}

export async function listProducts(search: string, page: number) {
  const where = "WHERE $1 = '' OR strpos(lower(p.sku), lower($1)) > 0 OR strpos(lower(p.name), lower($1)) > 0";
  const [items, total] = await Promise.all([
    database().query<Product>(
      `SELECT ${columns} FROM products p ${latestPrice} ${where} ORDER BY ${skuOrder} LIMIT ${productPageSize} OFFSET $2`,
      [search, (page - 1) * productPageSize],
    ),
    database().query<{ count: string }>(`SELECT count(*) FROM products p ${where}`, [search]),
  ]);
  return { items: items.rows, total: Number(total.rows[0].count) };
}

export async function productDetail(id: string) {
  const db = database();
  const [product, prices, audit] = await Promise.all([
    db.query<Product>(`SELECT ${columns} FROM products p ${latestPrice} WHERE p.id=$1`, [id]),
    db.query<{
      id: string; purchase_price: string | null; retail_price: string | null;
      effective_at: Date; display_name: string | null;
    }>(`
      SELECT h.id, purchase_price, retail_price, effective_at, u.display_name
      FROM product_prices h LEFT JOIN users u ON u.id=h.changed_by
      WHERE product_id=$1 ORDER BY effective_at DESC, h.id DESC
    `, [id]),
    db.query<{
      id: string; event: string; occurred_at: Date; reason: string; display_name: string;
      before_data: Product | null; after_data: Product;
    }>(`
      SELECT a.id, event, occurred_at, reason, u.display_name, before_data, after_data
      FROM audit_logs a JOIN users u ON u.id=a.actor_id
      WHERE product_id=$1 ORDER BY occurred_at DESC, a.id DESC
    `, [id]),
  ]);
  return { product: product.rows[0], prices: prices.rows, audit: audit.rows };
}

export async function saveProduct(input: ProductInput, actorId: string, id?: string, version?: number) {
  const client = await database().connect();
  try {
    await client.query('BEGIN');
    let before: Product | undefined;
    if (id) {
      await client.query('SELECT id FROM products WHERE id=$1 FOR UPDATE', [id]);
      before = (await client.query<Product>(
        `SELECT ${columns} FROM products p ${latestPrice} WHERE p.id=$1`, [id],
      )).rows[0];
      if (!before || before.version !== version) {
        await client.query('ROLLBACK');
        return null;
      }
      await client.query(
        'UPDATE products SET sku=$1, name=$2, unit=$3, active=$4, version=version+1 WHERE id=$5',
        [input.sku, input.name, input.unit, input.active, id],
      );
    } else {
      const inserted = await client.query<{ id: string }>(
        'INSERT INTO products(sku,name,unit,active) VALUES($1,$2,$3,$4) RETURNING id',
        [input.sku, input.name, input.unit, input.active],
      );
      id = inserted.rows[0].id;
    }
    if ((!before && (input.purchase_price !== null || input.retail_price !== null))
      || (before && (before.purchase_price !== input.purchase_price || before.retail_price !== input.retail_price))) {
      await client.query(
        'INSERT INTO product_prices(product_id,purchase_price,retail_price,changed_by) VALUES($1,$2,$3,$4)',
        [id, input.purchase_price, input.retail_price, actorId],
      );
    }
    const after = (await client.query<Product>(
      `SELECT ${columns} FROM products p ${latestPrice} WHERE p.id=$1`, [id],
    )).rows[0];
    await client.query(`
      INSERT INTO audit_logs(actor_id,product_id,event,before_data,after_data,reason)
      VALUES($1,$2,$3,$4,$5,$6)
    `, [actorId, id, before ? 'edit' : 'create', before ? JSON.stringify(before) : null, JSON.stringify(after), input.reason]);
    await client.query('COMMIT');
    return id;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
