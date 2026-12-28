import 'server-only';
import type {Account} from './auth';
import {check} from './stock-input';
import {readAccess,need,transaction} from './stock-ledger';
import {periods} from './stock-period';
import {posReport} from './pos-report';
import {allInventory} from './stock-read';
import {inventoryValuation,stockValue} from '../lib/inventory-valuation';

const basePeriod='KKKY-202612280300';
const baseBill='KL25122026-011';
const normalize=(sku:string)=>sku.trim().toUpperCase().replaceAll('-','');

export async function posStock(actor:Account){
  check(actor.role==='owner','Chỉ chủ dự án được xem tồn kho theo POS.',403);
  const baseline=await transaction(async client=>{
    const access=await readAccess(client,actor);
    need(access,'stock');
    const snapshots:{code:string;cutoff:Date|null;snapshot:{items:{sku:string;name:string;actual:string}[]}}[]=await periods(client,actor);
    const period=snapshots.find(row=>row.code===basePeriod);
    check(period?.cutoff,'Không tìm thấy kỳ kiểm kê làm mốc đồng bộ POS.',409);
    const {rows}=await client.query<{sku:string;name:string;received:string}>(`
      SELECT p.sku,p.name,coalesce(sum(a.quantity),0)::text AS received
      FROM products p LEFT JOIN (
        SELECT l.product_id,l.quantity FROM stock_documents d
        JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
        WHERE NOT d.canceled AND d.kind='receipt'
          AND (d.receipt_reconciliation IS NULL OR d.receipt_reconciliation='additional')
          AND coalesce(d.stock_effective_at,d.starts_at)>$1
      ) a ON a.product_id=p.id GROUP BY p.id,p.sku,p.name
    `,[period.cutoff]);
    const prices=new Map((await allInventory(client,'',access('purchase'),true)).map(row=>[row.sku,row]));
    return {items:period.snapshot.items,cutoff:period.cutoff,products:rows,prices};
  });
  const {sales,incomplete,anchorDate}=await posReport(undefined,undefined,false,baseBill);
  const known=new Map(baseline.items.map(item=>[item.sku,item.actual]));
  const products=new Map<string,typeof baseline.products>();
  for(const item of baseline.products){
    const key=normalize(item.sku);
    const group=products.get(key)??[];
    group.push(item);
    products.set(key,group);
  }
  const unmatched=new Set<string>();
  const sold=new Map<string,bigint>();
  for(const line of sales){
    const options=products.get(normalize(line.sku))??[];
    const exact=options.find(item=>item.sku.toUpperCase()===line.sku.toUpperCase());
    const product=exact??(options.length===1?options[0]:undefined);
    if(!product){unmatched.add(line.sku);continue;}
    sold.set(product.sku,(sold.get(product.sku)??0n)+BigInt(line.sold)-BigInt(line.returned));
  }
  const rows=baseline.products.map(product=>{
    const origin=known.get(product.sku);
    const moved=sold.get(product.sku)??0n;
    const current=origin===undefined?null:BigInt(origin)+BigInt(product.received)-moved;
    const price=baseline.prices.get(product.sku);
    return {sku:product.sku,name:product.name,base:origin??null,received:product.received,sold:String(moved),quantity:current?.toString()??null,
      inventoryValue:stockValue(current,price?.purchasePrice??null),retailValue:stockValue(current,price?.retailPrice??null)};
  }).sort((a,b)=>a.sku.localeCompare(b.sku,'vi',{numeric:true}));
  const sum=(get:(row:typeof rows[number])=>string|null)=>String(rows.reduce((total,row)=>total+BigInt(get(row)??'0'),0n));
  return {period:basePeriod,bill:baseBill,anchorDate,cutoff:baseline.cutoff,rows,incomplete,unmatched:[...unmatched],valuation:inventoryValuation(rows),
    totals:{base:sum(row=>row.base),received:sum(row=>row.received),sold:sum(row=>row.sold),quantity:sum(row=>row.quantity)}};
}
