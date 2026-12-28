import 'server-only';
import type { PoolClient } from 'pg';
import { filters, requireView } from './stock-read';
import { localStockDay, type Access } from './stock-ledger';
import { skuOrder } from './sku-order';

type Amount = string|null;
export type SalesLine = {sku:string;name:string;sold:string;revenue:Amount;cost:Amount;gross:Amount};
type ManualLine = SalesLine & {id:string;product_id:string;code:string;actor:string;start:Date;end:Date|null;canceled:boolean};
type ArchiveLine = SalesLine & {id:string;start?:string;manualSaleIds?:string[]};
type Archive = {code:string;actor:string;stamp:Date|null;date:string|null;recorded:Date;snapshot:{title?:string;openingBefore?:string;items:ArchiveLine[]};
  supplement:{sku:string;sold:string;cost:string}|null};
export type SalesRow = {id:string;code:string;source:'inventory'|'manual';period:string;inspection:string|null;actor:string;canceled:boolean;lines:SalesLine[];
  startsOn:string|null;endsOn:string|null;sold:string;revenue:Amount;cost:Amount;gross:Amount};

function amounts(lines:SalesLine[]) {
  const sum=(key:'sold'|'revenue'|'cost'|'gross')=>lines.length&&lines.every(l=>l[key]!==null)
    ?String(lines.reduce((a,l)=>a+BigInt(l[key]!),0n)):null;
  return {sold:sum('sold')??'0',revenue:sum('revenue'),cost:sum('cost'),gross:sum('gross')};
}

const dateLabel=(date:string)=>date.split('-').reverse().join('/');
const eventLabel=(date:Date)=>date.toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});

export async function salesReport(client:PoolClient,access:Access,query:URLSearchParams,exportAll=false) {
  requireView(access,'sales');
  const f=filters(query);
  const financial=access('purchase')&&access('cost');
  const archives=(await client.query<Archive>(`
    SELECT coalesce(d.code,a.entity_id) AS code,u.display_name AS actor,a.happened_at AS recorded,
      coalesce(d.starts_at,notes.stamp::timestamptz) AS stamp,notes.day AS date,a.after_data AS snapshot,s.after_data AS supplement
    FROM stock_audit a JOIN users u ON u.id=a.actor_id
    LEFT JOIN stock_documents d ON d.id::text=a.entity_id AND d.kind='count'
    LEFT JOIN LATERAL (
      SELECT after_data FROM stock_audit WHERE entity='period-finance' AND operation='supplement'
        AND entity_id=d.code ORDER BY id DESC LIMIT 1
    ) s ON $1::boolean
    LEFT JOIN LATERAL (
      SELECT max(x.after_data->>'cutoff') FILTER(WHERE x.operation='date') AS stamp,
        max(x.after_data->>'date') FILTER(WHERE x.operation='date-day') AS day
      FROM stock_audit x WHERE x.entity='period' AND x.entity_id=a.entity_id
    ) notes ON true
    WHERE a.entity='period' AND a.operation IN ('close','close-unknown')
    ORDER BY a.id DESC
  `,[financial])).rows;
  const manual=(await client.query<ManualLine>(`
    SELECT d.id,d.code,u.display_name AS actor,d.starts_at AS start,d.ends_at AS end,d.canceled,
      l.product_id,p.sku,p.name,l.quantity::text AS sold,(l.quantity::numeric*l.unit_price)::text AS revenue,
      CASE WHEN $1 AND o.quantity=0 AND price.n=1 AND price.missing=0 AND NOT EXISTS (
        SELECT 1 FROM stock_adjustments adj JOIN stock_documents a ON a.id=adj.count_id
        WHERE adj.product_id=p.id AND adj.quantity>0 AND adj.approved_at IS NOT NULL
          AND a.starts_at<=coalesce(d.ends_at,d.starts_at))
        THEN (l.quantity::numeric*price.value)::text END AS cost
    FROM stock_documents d JOIN stock_document_lines l ON d.id=l.document_id AND d.version=l.version
    JOIN users u ON u.id=d.actor_id JOIN products p ON p.id=l.product_id
    LEFT JOIN opening_stock o ON o.product_id=p.id LEFT JOIN warehouse_clock w ON true
    LEFT JOIN LATERAL (
      SELECT count(DISTINCT r.unit_price) AS n,count(*) FILTER(WHERE r.unit_price IS NULL) AS missing,min(r.unit_price) AS value
      FROM stock_documents s JOIN stock_document_lines r ON s.id=r.document_id AND s.version=r.version
      WHERE $1 AND s.kind='receipt' AND NOT s.canceled AND r.product_id=p.id AND s.starts_at>w.opened_at
        AND (s.starts_at<=d.starts_at OR s.starts_at<d.ends_at)
    ) price ON true
    WHERE d.kind IN ('sale_day','sale_period') AND left(d.code,5)<>'KKKY-' AND l.quantity>0
    ORDER BY d.starts_at DESC,d.id DESC,${skuOrder}
  `,[financial])).rows;
  const covered=new Map<string,{from:string;to:string}[]>();
  const linked=new Map<string,Set<string>>();
  for(const a of archives) for(const line of a.snapshot.items) {
    if(line.manualSaleIds) {
      const ids=linked.get(line.id)??new Set<string>();
      line.manualSaleIds.forEach(id=>ids.add(id));linked.set(line.id,ids);
    } else if(line.start&&a.stamp) {
      const ranges=covered.get(line.id)??[];
      ranges.push({from:line.start,to:a.stamp.toISOString()});covered.set(line.id,ranges);
    }
  }
  const entries:{row:SalesRow;sort:number;day:string|null;start?:string;end?:string|null}[]=[];
  const needle=f.search.toLocaleLowerCase('vi-VN');
  const add=(row:Omit<SalesRow,'sold'|'revenue'|'cost'|'gross'>,sort:number,day:string|null,start?:string,end?:string|null)=>{
    if(query.get('source')==='inventory'&&row.source!=='inventory')return;
    const period=query.get('period');
    if(period&&row.id!==period)return;
    if(start) {
      if((f.from&&(end?end<=f.from:start<f.from))||(f.to&&start>=f.to))return;
    } else if((f.from||f.to)&&(!day||(f.from&&day<localStockDay(f.from))||(f.to&&day>=localStockDay(f.to))))return;
    if(needle&&![row.code,row.period,row.actor,...row.lines.flatMap(l=>[l.sku,l.name])].some(v=>v.toLocaleLowerCase('vi-VN').includes(needle)))return;
    entries.push({row:{...row,...amounts(row.lines)},sort,day,start,end});
  };
  const inventoryTitles=new Map(archives.map((archive,index)=>{
    const day=archive.stamp?localStockDay(archive.stamp.toISOString()):archive.date;
    const title='Đợt kiểm kê '+(archives.length-index);
    return [archive.code,day?title+' - '+dateLabel(day):title] as const;
  }));
  for(const a of archives) {
    const day=a.stamp?localStockDay(a.stamp.toISOString()):a.date;
    const first=a.snapshot.openingBefore??a.snapshot.items.flatMap(l=>l.start?[l.start]:[]).sort()[0];
    const lines=a.snapshot.items.filter(l=>BigInt(l.sold)>0n).map(l=>{
      const extra=a.supplement;
      const cost=financial?(l.cost??(extra?.sku===l.sku&&extra.sold===l.sold?extra.cost:null)):null;
      return {sku:l.sku,name:l.name,sold:l.sold,revenue:l.revenue,cost,
        gross:cost!==null&&l.revenue!==null?String(BigInt(l.revenue)-BigInt(cost)):null};
    });
    add({id:'count:'+a.code,code:a.code,source:'inventory',period:inventoryTitles.get(a.code)!,
      inspection:a.stamp?eventLabel(a.stamp):day?dateLabel(day)+' · Giờ chưa xác định':null,actor:a.actor,canceled:false,lines,
      startsOn:first?localStockDay(first):null,endsOn:day},
      a.stamp?.valueOf()??(day?Date.parse(day):a.recorded.valueOf()),day);
  }
  const grouped=new Map<string,ManualLine[]>();
  for(const l of manual) {
    if(!l.canceled&&(linked.get(l.product_id)?.has(l.id)||covered.get(l.product_id)?.some(r=>
      l.start.toISOString()>r.from&&(l.end??l.start).toISOString()<=r.to)))continue;
    const rows=grouped.get(l.id)??[];rows.push(l);grouped.set(l.id,rows);
  }
  for(const [id,lines] of grouped) {
    const [l]=lines;
    add({id:'manual:'+id,code:l.code,source:'manual',period:eventLabel(l.start)+(l.end?' – '+eventLabel(l.end):''),
      inspection:null,actor:l.actor,canceled:l.canceled,startsOn:localStockDay(l.start.toISOString()),
      endsOn:localStockDay(l.end?new Date(+l.end-1).toISOString():l.start.toISOString()),lines:lines.map(x=>({sku:x.sku,name:x.name,sold:x.sold,revenue:x.revenue,
        cost:x.cost,gross:x.revenue===null||x.cost===null?null:String(BigInt(x.revenue)-BigInt(x.cost))}))},
      l.start.valueOf(),null,l.start.toISOString(),l.end?.toISOString());
  }
  entries.sort((a,b)=>b.sort-a.sort||a.row.code.localeCompare(b.row.code));
  return {items:(exportAll?entries:entries.slice((f.page-1)*20,f.page*20)).map(e=>e.row),
    periods:archives.map(a=>({id:'count:'+a.code,title:inventoryTitles.get(a.code)!})),
    total:entries.length,summary:amounts(entries.filter(e=>!e.row.canceled).flatMap(e=>e.row.lines))};
}
