import 'server-only';
import type { PoolClient } from 'pg';
import type { Account } from './auth';
import { check, integer, moment, record, text } from './stock-input';
import { assertStock, audit, checksum, localStockDay, movements, opening, stockSummary, untimedPeriod, type Movement } from './stock-ledger';
import { skuOrder } from './sku-order';
import { summarizeCount, type CountReportLine } from '../lib/count-report';

export async function periods(client: PoolClient, actor: Account, ref?:string) {
  check(actor.role==='owner','Chỉ chủ dự án được xem và chốt kỳ kiểm kê.',403);
  const {rows}=await client.query(`SELECT a.after_data AS snapshot,a.entity_id AS ref,a.happened_at AS recorded_at,
    coalesce(d.code,a.entity_id) AS code,coalesce(d.starts_at,stamp.cutoff::timestamptz) AS cutoff,day."cutoffDate" FROM stock_audit a
    LEFT JOIN stock_documents d ON d.id::text=a.entity_id
    LEFT JOIN LATERAL (SELECT x.after_data->>'cutoff' AS cutoff FROM stock_audit x WHERE x.entity='period'
      AND x.operation='date' AND x.entity_id=a.entity_id ORDER BY x.id DESC LIMIT 1) stamp ON true
    LEFT JOIN LATERAL (SELECT x.after_data->>'date' AS "cutoffDate" FROM stock_audit x WHERE x.entity='period'
      AND x.operation='date-day' AND x.entity_id=a.entity_id ORDER BY x.id DESC LIMIT 1) day ON true
    WHERE a.entity='period' AND a.operation IN ('close','close-unknown') AND ($1::text IS NULL OR a.entity_id=$1)
    ORDER BY coalesce(d.starts_at,stamp.cutoff::timestamptz,
      day."cutoffDate"::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') DESC NULLS LAST,a.id DESC`,[ref??null]);
  return rows;
}

export async function countReport(client:PoolClient,actor:Account,ref:string) {
  const [row]=await periods(client,actor,ref);
  check(row,'Không tìm thấy kỳ kiểm kê.',404);
  type SnapshotLine=Omit<CountReportLine,'increase'|'decrease'|'inventoryValue'> & {
    id:string;start?:string;adjustment:string;increase?:string;decrease?:string;inventoryValue?:string|null;
  };
  const source=row.snapshot.items as SnapshotLine[];
  const dated=source.filter(line=>line.increase===undefined&&line.start&&row.cutoff);
  const historical=dated.length?(await client.query<{id:string;increase:string;decrease:string}>(`
    SELECT ids.id::text,
      coalesce(sum(a.quantity) FILTER(WHERE a.quantity>0),0)::text AS increase,
      coalesce(-sum(a.quantity) FILTER(WHERE a.quantity<0),0)::text AS decrease
    FROM unnest($1::bigint[],$2::timestamptz[]) ids(id,starts)
    LEFT JOIN stock_adjustments a ON a.product_id=ids.id AND a.approved_at IS NOT NULL
      AND EXISTS(SELECT 1 FROM stock_documents d WHERE d.id=a.count_id AND d.starts_at>ids.starts AND d.starts_at<=$3)
    GROUP BY ids.id`,[dated.map(line=>line.id),dated.map(line=>line.start),row.cutoff])).rows:[];
  const items:CountReportLine[]=source.map(line=>{
    const adjustment=historical.find(item=>item.id===line.id);
    const consistent=adjustment&&BigInt(adjustment.increase)-BigInt(adjustment.decrease)===BigInt(line.adjustment);
    const legacyZero=!line.start&&line.adjustment==='0'?'0':null;
    return {...line,increase:line.increase??(consistent?adjustment.increase:legacyZero),
      decrease:line.decrease??(consistent?adjustment.decrease:legacyZero),
      inventoryValue:line.inventoryValue!==undefined?line.inventoryValue:line.buy===null?null:String(BigInt(line.actual)*BigInt(line.buy))};
  }).sort((a,b)=>a.sku.localeCompare(b.sku,'vi',{numeric:true}));
  return {ref,title:row.snapshot.title??row.code,cutoff:row.cutoff,cutoffDate:row.cutoffDate,items,
    summary:summarizeCount(items),unknownValues:items.filter(line=>line.inventoryValue===null).length};
}

export async function closePeriod(client: PoolClient, actor: Account, data: Record<string,unknown>, confirm: boolean) {
  check(actor.role==='owner','Chỉ chủ dự án được xem và chốt kỳ kiểm kê.',403);
  const cutoff=moment(data.cutoff);
  const actualRevenue=data.actualRevenue==null||data.actualRevenue===''?null:integer(data.actualRevenue,'Doanh thu thực tế của kỳ');
  const end=Date.parse(cutoff);
  check(end<=Date.now(),'Mốc kiểm kê không thể ở tương lai.');
  check(Array.isArray(data.lines)&&data.lines.length>0&&data.lines.length<=250,'Nhập từ 1 đến 250 mã.');
  const entries=new Map<string,string>();
  for(const value of data.lines) {
    const row=record(value);
    const sku=text(row.sku,'Mã sản phẩm',60,true).toUpperCase();
    check(!entries.has(sku),'Mã kiểm kê bị trùng: '+sku);
    entries.set(sku,integer(row.quantity,'Tồn thực tế của '+sku));
  }
  const code='KKKY-'+cutoff.replace(/[^0-9]/g,'').slice(0,12);
  check(!(await client.query("SELECT 1 FROM stock_documents WHERE kind='count' AND code=$1",[code])).rowCount,
    'Mốc này đã được chốt.',409);
  const products=(await client.query<{id:string;sku:string;name:string;unit:string;retail:string|null}>(`
    SELECT p.id,p.sku,p.name,p.unit,h.retail_price::text AS retail FROM products p
    LEFT JOIN LATERAL (SELECT retail_price FROM product_prices WHERE product_id=p.id ORDER BY effective_at DESC,id DESC LIMIT 1) h ON true
    WHERE p.sku=ANY($1) ORDER BY ${skuOrder}`,[[...entries.keys()]])).rows;
  check(products.length===entries.size,'Có mã hàng không tồn tại.');
  const effective=new Date(end-1).toISOString();
  const items=[];
  const issues=[];
  const priorPeriod=(await periods(client,actor))[0];
  for(const p of products) {
    const base=await opening(client,p.id);
    const [prior]=(await client.query<{at:Date;quantity:string}>(`
      SELECT d.starts_at AS at,l.quantity FROM stock_documents d JOIN stock_document_lines l
        ON l.document_id=d.id AND l.version=d.version
      WHERE d.kind='count' AND left(d.code,5)='KKKY-' AND l.product_id=$1 ORDER BY d.starts_at DESC LIMIT 1`,[p.id])).rows;
    const first=await untimedPeriod(client,p.id);
    check(!first?.cutoffDate||first.cutoff||localStockDay(cutoff)>first.cutoffDate,
      'Kỳ tiếp theo phải sau ngày kiểm kê trước khi chưa biết giờ của kỳ trước.',409);
    const dateOnlyBoundary=first?.cutoffDate?new Date(Date.parse(first.cutoffDate+'T00:00:00+07:00')+86400000-1).toISOString():null;
    const start=prior?.at.toISOString()??first?.cutoff??dateOnlyBoundary??first?.anchor??base?.at;
    check(base&&start&&start<effective,'Chưa có tồn đầu hoặc ngày kiểm kê phải sau mốc chốt của '+p.sku+'.',409);
    const ledger=await movements(client,p.id);
    check(!ledger.some(m=>m.end&&((m.start<start&&m.end>start)||(m.start<=cutoff&&m.end>cutoff))),
      'Kỳ bán thủ công cắt qua mốc kiểm kê của '+p.sku+'.',409);
    const pending=await client.query(`SELECT 1 FROM stock_adjustments a JOIN stock_documents d ON d.id=a.count_id
      WHERE a.product_id=$1 AND a.approved_at IS NULL AND d.starts_at>$2 AND d.starts_at<=$3 LIMIT 1`,[p.id,start,cutoff]);
    check(!pending.rowCount,'Có điều chỉnh chưa duyệt trong kỳ của '+p.sku+'.',409);
    const period=ledger.filter(m=>m.start>start&&m.start<=cutoff);
    const sum=(kind:Movement['kind'])=>period.filter(m=>m.kind===kind).reduce((a,m)=>a+BigInt(m.quantity),0n);
    const received=sum('receipt');
    const manual=sum('sale_day')+sum('sale_period');
    const adj=sum('adjust');
    const increases=period.filter(m=>m.kind==='adjust'&&BigInt(m.quantity)>0n).reduce((a,m)=>a+BigInt(m.quantity),0n);
    const initial=BigInt(prior?.quantity??first?.actual??base.quantity);
    const unresolved=await client.query(`SELECT d.code FROM stock_documents d JOIN stock_document_lines l
      ON l.document_id=d.id AND l.version=d.version
      WHERE d.receipt_reconciliation='pending' AND NOT d.canceled AND l.product_id=$1 AND d.starts_at<=$2`,[p.id,cutoff]);
    if(unresolved.rowCount)issues.push(p.sku+': còn phiếu nhập chờ đối soát ('+unresolved.rows.map(row=>row.code).join(', ')+').');
    const available=initial+received+adj;
    const actual=BigInt(entries.get(p.sku)!);
    const sold=available-actual, additional=sold-manual;
    if(sold<0n) issues.push(p.sku+': tồn thực tế lớn hơn số hàng có thể bán.');
    else if(additional<0n) issues.push(p.sku+': số bán đã ghi lớn hơn số bán suy ra từ kiểm kê.');
    const receipts=(await client.query<{code:string;at:Date;quantity:string;price:string|null}>(`
      SELECT d.code,d.starts_at AS at,l.quantity,l.unit_price AS price
      FROM stock_documents d JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
      WHERE d.kind='receipt' AND NOT d.canceled AND l.product_id=$1 AND
        (d.receipt_reconciliation IS NULL OR d.receipt_reconciliation='additional')
        AND coalesce(d.stock_effective_at,d.starts_at)>$2 AND coalesce(d.stock_effective_at,d.starts_at)<=$3
      ORDER BY d.starts_at,d.id`,[p.id,start,cutoff])).rows;
    const historical=(await client.query<{price:string|null}>(`SELECT DISTINCT l.unit_price AS price
      FROM stock_documents d JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
      WHERE d.kind='receipt' AND NOT d.canceled AND l.product_id=$1 AND
        (d.receipt_reconciliation IS NULL OR d.receipt_reconciliation='additional')
        AND coalesce(d.stock_effective_at,d.starts_at)>$2 AND coalesce(d.stock_effective_at,d.starts_at)<=$3`,[p.id,base.at,cutoff])).rows;
    const buy=base.quantity==='0'&&historical.length===1&&
      !ledger.some(m=>m.kind==='adjust'&&m.start>base.at&&m.start<=cutoff&&BigInt(m.quantity)>0n)?historical[0].price:null;
    const saleIds=period.filter(m=>m.kind==='sale_day'||m.kind==='sale_period').map(m=>m.id);
    const manualValue=(await client.query<{total:string|null}>(`
      SELECT CASE WHEN count(*)=count(l.unit_price) THEN coalesce(sum(l.quantity::numeric*l.unit_price),0)::text END AS total
      FROM stock_documents d JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
      WHERE d.id=ANY($1::bigint[]) AND l.product_id=$2`,[saleIds,p.id])).rows[0].total;
    const cost=sold<0n?null:sold===0n?'0':buy===null?null:String(sold*BigInt(buy));
    const revenue=additional<0n||manualValue===null||(additional>0n&&p.retail===null)?null:String(BigInt(manualValue)+additional*BigInt(p.retail??'0'));
    const gross=cost===null||revenue===null?null:String(BigInt(revenue)-BigInt(cost));
    if(additional>=0n) {
      const updated=additional>0n?[...ledger,{id:'pending',version:1,kind:'sale_period' as const,start:effective,end:cutoff,quantity:String(additional),atClose:true}]:ledger;
      assertStock(p.sku,base,updated);
      check(stockSummary(base,updated.filter(m=>(m.end??m.start)<=cutoff))?.quantity===String(actual),
        'Không đối soát được tồn kho của '+p.sku+'.',409);
    }
    items.push({...p,start,manualSaleIds:saleIds,initial:String(initial),received:String(received),adjustment:String(adj),available:String(available),
      actual:String(actual),sold:String(sold),manual:String(manual),additional:String(additional),buy,cost,revenue,gross,receipts,
      increase:String(increases),decrease:String(increases-adj),
      inventoryValue:historical.length===1&&historical[0].price!==null?String(actual*BigInt(historical[0].price)):null,
      ledgerHash:checksum(ledger)});
  }
  const priorDay=priorPeriod?.cutoff?localStockDay(new Date(priorPeriod.cutoff).toISOString()):priorPeriod?.cutoffDate;
  const revenueStart=priorDay?new Date(Date.parse(priorDay+'T00:00:00Z')+86400000).toISOString().slice(0,10):
    items.map(item=>localStockDay(item.start)).sort()[0];
  const revenueEnd=localStockDay(cutoff);
  if(actualRevenue!==null){
    if(priorPeriod&&!priorDay||revenueStart>revenueEnd)issues.push('Chưa xác định được khoảng ngày để ghi doanh thu thực tế của kỳ.');
    else if((await client.query('SELECT 1 FROM finance_period_revenue WHERE starts_on<=$2 AND ends_on>=$1 LIMIT 1',
      [revenueStart,revenueEnd])).rowCount)issues.push('Khoảng ngày đã có doanh thu theo kỳ. Cần đối soát trước khi chốt.');
  }
  const token=checksum({cutoff,items,issues,actualRevenue});
  if(!confirm)return {cutoff,items,issues,token,actualRevenue};
  check(issues.length===0&&data.token===token,'Dữ liệu đã đổi hoặc còn sai lệch. Hãy xem trước lại.',409);
  const create=async(kind:string,start:string,endAt:string|null)=>
    (await client.query<{id:string}>(`INSERT INTO stock_documents(kind,code,starts_at,ends_at,note,actor_id)
       VALUES($1,$2,$3,$4,'Chốt bán theo tồn thực tế kiểm kê',$5) RETURNING id`,[kind,code,start,endAt,actor.id])).rows[0].id;
  const countId=await create('count',cutoff,null);
  const saleId=items.some(x=>BigInt(x.additional)>0n)?await create('sale_period',effective,cutoff):null;
  for(const item of items) {
    if(saleId&&BigInt(item.additional)>0n) await client.query(`INSERT INTO stock_document_lines(document_id,version,product_id,quantity,unit_price,entered_total)
      VALUES($1,1,$2,$3,$4,$5)`,[saleId,item.id,item.additional,item.retail,item.sold]);
    await client.query(`INSERT INTO stock_document_lines(document_id,version,product_id,quantity,system_quantity)
      VALUES($1,1,$2,$3,$3)`,[countId,item.id,item.actual]);
  }
  await audit(client,actor,'period',countId,'close',null,{cutoff,code,items,saleId});
  if(actualRevenue!==null)await client.query(`INSERT INTO finance_period_revenue(period_ref,starts_on,ends_on,amount,confirmed_by,resolution)
    VALUES($1,$2,$3,$4,$5,'period')`,[code,revenueStart,revenueEnd,actualRevenue,actor.id]);
  return {message:'Đã chốt '+code+'.',id:countId};
}
