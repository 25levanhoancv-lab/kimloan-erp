import 'server-only';
import type { PoolClient } from 'pg';
import type { Account } from './auth';
import { check, integer, moment, record, text } from './stock-input';
import { audit, checksum, localStockDay } from './stock-ledger';

export async function previewUntimed(client: PoolClient, actor: Account, value: unknown) {
  check(actor.role==='owner','Chỉ chủ dự án được chốt kỳ kiểm kê.',403);
  const row=record(value);
  const title=text(row.title,'Tên kỳ',100,true);
  check(Array.isArray(row.receipts)&&row.receipts.length>0&&Array.isArray(row.lines)&&row.lines.length>0&&row.lines.length<=250,'Kỳ cần có các phiếu nhập và dòng kiểm kê.');
  const codes=row.receipts.map(code=>text(code,'Mã phiếu nhập',60,true));
  check(new Set(codes).size===codes.length,'Mã phiếu nhập bị lặp.');
  check(!(await client.query("SELECT 1 FROM stock_audit WHERE entity='period' AND operation IN ('close','close-unknown') LIMIT 1")).rowCount,
    'Đã có kỳ kiểm kê. Không thể ghi lại kỳ đầu.',409);
  check(!(await client.query("SELECT 1 FROM warehouse_clock UNION ALL SELECT 1 FROM opening_stock")).rowCount,
    'Đã có mốc hoặc số tồn đầu. Cần đối soát trước.',409);
  check(!(await client.query("SELECT 1 FROM stock_documents WHERE NOT canceled AND (kind<>'receipt' OR NOT code=ANY($1)) LIMIT 1",[codes])).rowCount,
    'Có giao dịch nằm ngoài hai phiếu đã xác nhận, cần đối soát trước.',409);
  check(!(await client.query('SELECT 1 FROM stock_adjustments LIMIT 1')).rowCount,'Có dữ liệu điều chỉnh cần đối soát.',409);
  const docs=(await client.query<{id:string;code:string;at:Date}>(`
    SELECT id,code,starts_at AS at FROM stock_documents WHERE kind='receipt' AND NOT canceled AND code=ANY($1) ORDER BY starts_at,id`,[codes])).rows;
  check(docs.length===codes.length,'Thiếu phiếu nhập đã xác nhận.');
  const openingBefore=docs[0].at.toISOString();
  const anchor=docs[docs.length-1].at.toISOString();
  const receipts=(await client.query<{id:string;sku:string;name:string;unit:string;code:string;at:Date;quantity:string;price:string|null;retail:string|null}>(`
    SELECT p.id,p.sku,p.name,p.unit,d.code,d.starts_at AS at,l.quantity,l.unit_price AS price,h.retail_price AS retail
    FROM stock_documents d JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
    JOIN products p ON p.id=l.product_id
    LEFT JOIN LATERAL (SELECT retail_price FROM product_prices WHERE product_id=p.id ORDER BY effective_at DESC,id DESC LIMIT 1) h ON true
    WHERE d.id=ANY($1::bigint[]) ORDER BY p.sku,d.starts_at,d.id`,[docs.map(d=>d.id)])).rows;
  const seen=new Set<string>();
  const items=row.lines.map(raw=>{
    const line=record(raw);
    const sku=text(line.sku,'Mã hàng',60,true);
    check(!seen.has(sku),'Mã bị lặp: '+sku);
    seen.add(sku);
    const actual=BigInt(integer(line.quantity,'Tồn thực tế của '+sku));
    const matches=receipts.filter(r=>r.sku===sku);
    const p=matches[0];
    check(p,'Mã không nằm trong các phiếu đã đối soát: '+sku);
    const received=matches.reduce((a,r)=>a+BigInt(r.quantity),0n);
    const sold=received-actual;
    check(sold>=0n,'Tồn thực tế vượt hàng có thể bán: '+sku);
    const buy=p.price!==null&&matches.every(m=>m.price===p.price)?p.price:null;
    const cost=sold===0n?'0':buy!==null?String(sold*BigInt(buy)):null;
    const revenue=sold===0n?'0':p.retail!==null?String(sold*BigInt(p.retail)):null;
    return {id:p.id,sku,name:p.name,unit:p.unit,initial:'0',received:String(received),adjustment:'0',available:String(received),
      actual:String(actual),sold:String(sold),manual:'0',additional:String(sold),buy,retail:p.retail,cost,revenue,
      gross:cost!==null&&revenue!==null?String(BigInt(revenue)-BigInt(cost)):null,
      receipts:matches.map(({code,at,quantity,price})=>({code,at,quantity,price}))};
  });
  check(new Set(receipts.map(r=>r.sku)).size===items.length,'Chưa kiểm kê đủ mã thuộc hai phiếu đã xác nhận.');
  return {title,code:'KIEM-KE-DOT-1',cutoff:null,openingBefore,anchor,receiptCodes:codes,items};
}

export async function commitUntimed(client: PoolClient, actor: Account, value: unknown, token: string) {
  const snapshot=await previewUntimed(client,actor,value);
  check(checksum(snapshot)===token,'Dữ liệu đã thay đổi kể từ lúc đối soát.',409);
  await audit(client,actor,'period',snapshot.code,'close-unknown',null,snapshot,'Mốc kiểm kê chưa xác định. Thứ tự dựa theo phiếu đã xác nhận.');
  return snapshot;
}

export async function dateUntimed(client:PoolClient, actor:Account, value:unknown) {
  check(actor.role==='owner','Chỉ chủ dự án được bổ sung mốc.',403);
  const input=record(value);
  const at=moment(input.cutoff);
  const [row]=(await client.query<{entity_id:string;after_data:{anchor:string;items:{id:string}[]}}>(`
    SELECT entity_id,after_data FROM stock_audit WHERE entity='period' AND operation='close-unknown' AND entity_id=$1
      AND NOT EXISTS (SELECT 1 FROM stock_audit d WHERE d.entity='period' AND d.operation='date' AND d.entity_id=$1)`,[input.code])).rows;
  check(row&&at>row.after_data.anchor&&Date.parse(at)<=Date.now(),'Mốc mới phải sau đợt nhập cuối cùng và chưa được bổ sung.',409);
  const [day]=(await client.query<{date:string}>(`SELECT after_data->>'date' AS date FROM stock_audit
    WHERE entity='period' AND operation='date-day' AND entity_id=$1 ORDER BY id DESC LIMIT 1`,[input.code])).rows;
  check(!day||day.date===localStockDay(at),'Giờ kiểm kê phải thuộc ngày đã xác nhận.',409);
  const later=await client.query(`SELECT 1 FROM stock_documents d JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
    WHERE NOT d.canceled AND d.starts_at>$1 AND d.starts_at<=$2 AND l.product_id=ANY($3::bigint[]) LIMIT 1`,
    [row.after_data.anchor,at,row.after_data.items.map(i=>i.id)]);
  check(!later.rowCount,'Mốc mới chồng lên giao dịch đã ghi sau kỳ. Cần đối soát.',409);
  await audit(client,actor,'period',row.entity_id,'date',null,{cutoff:at});
  return {message:'Đã bổ sung ngày giờ kiểm kê.'};
}

export async function confirmUntimedDay(client:PoolClient,actor:Account,code:string,date:string) {
  check(actor.role==='owner','Chỉ chủ dự án được bổ sung mốc kiểm kê.',403);
  check(/^\d{4}-\d{2}-\d{2}$/.test(date)&&localStockDay(moment(date+'T00:00'))===date,'Ngày kiểm kê không hợp lệ.');
  const [row]=(await client.query<{after_data:{anchor:string;items:{id:string}[]}}>(`
    SELECT after_data FROM stock_audit WHERE entity='period' AND operation='close-unknown' AND entity_id=$1`,[code])).rows;
  check(row&&localStockDay(row.after_data.anchor)<date,'Ngày xác nhận phải sau ngày của đợt nhập cuối.',409);
  const previous=(await client.query<{operation:string;day:string}>(`
    SELECT operation,coalesce(after_data->>'date',to_char((after_data->>'cutoff')::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD')) AS day
    FROM stock_audit WHERE entity='period' AND operation IN ('date','date-day') AND entity_id=$1`,[code])).rows;
  check(previous.every(r=>r.day===date),'Ngày xác nhận xung đột với mốc đã lưu.',409);
  if(previous.length) return;
  const overlap=await client.query(`
    SELECT 1 FROM stock_documents d JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
    WHERE NOT d.canceled AND d.starts_at>$1 AND (d.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date<=$2
      AND l.product_id=ANY($3::bigint[]) LIMIT 1`,[row.after_data.anchor,date,row.after_data.items.map(i=>i.id)]);
  check(!overlap.rowCount,'Có giao dịch đã ghi trong khoảng chưa xác định giờ kiểm kê.',409);
  await audit(client,actor,'period',code,'date-day',null,{date},'Kiệt xác nhận ngày kiểm kê. Giờ chưa xác định.');
}
