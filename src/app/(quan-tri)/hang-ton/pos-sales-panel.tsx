'use client';

import {Fragment,useEffect,useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {stockApi,fmt,money} from './stock-browser';

type Product={sku:string;name:string};
type Row=Product & {size:string;sold:number;returned:number};
type Report={sales:Row[];products:Product[];incomplete:string[];netRevenue:string|null};
const periods={
  today:'Hôm nay',yesterday:'Hôm qua',month:'Tháng này',previous:'Tháng trước',quarter:'3 tháng gần nhất',all:'Tất cả',
};
type Period=keyof typeof periods;
const localDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});
const natural=new Intl.Collator('vi',{numeric:true});
const unknownSize='Chưa ghi size';
const displayDate=(day:string)=>day.split('-').reverse().join('/');
const normalize=(value:string)=>value.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d').trim();

function dateRange(period:Period){
  const today=localDay.format(new Date());
  const [year,month,day]=today.split('-').map(Number);
  const date=(offset:number,dayOfMonth:number)=>new Date(Date.UTC(year,month-1+offset,dayOfMonth)).toISOString().slice(0,10);
  switch(period){
    case 'today': return {from:today,to:today};
    case 'yesterday': return {from:date(0,day-1),to:date(0,day-1)};
    case 'month': return {from:date(0,1),to:today};
    case 'previous': return {from:date(-1,1),to:date(0,0)};
    case 'quarter': return {from:date(-2,1),to:today};
    case 'all': return {from:'',to:today};
  }
}

function rank(data:Report){
  const products=new Map<string,Product & {quantity:number;sizes:Map<string,number>}>();
  for(const product of data.products) products.set(product.sku,{...product,quantity:0,sizes:new Map()});
  for(const row of data.sales){
    const product=products.get(row.sku)??{sku:row.sku,name:row.name,quantity:0,sizes:new Map<string,number>()};
    const size=row.size===unknownSize?unknownSize:row.size.toUpperCase();
    const quantity=row.sold-row.returned;
    product.quantity+=quantity;
    product.sizes.set(size,(product.sizes.get(size)??0)+quantity);
    products.set(row.sku,product);
  }
  return [...products.values()].sort((a,b)=>b.quantity-a.quantity||natural.compare(a.sku,b.sku));
}

export function PosSalesPanel(){
  const [period,setPeriod]=useState<Period>('all');
  const [data,setData]=useState<Report>();
  const [issue,setIssue]=useState('');
  const [product,setProduct]=useState('');
  const [expanded,setExpanded]=useState<string>();
  useEffect(()=>{
    let live=true;
    setData(undefined);setIssue('');setExpanded(undefined);
    stockApi<Report>({op:'pos-sales',catalog:'1',...dateRange(period)})
      .then(result=>{if(live)setData(result);})
      .catch(error=>{if(live)setIssue(error.message);});
    return ()=>{live=false;};
  },[period]);
  const keyword=normalize(product);
  const ranking=data?rank(data):[];
  const exact=keyword?ranking.find(row=>normalize(row.sku)===keyword):undefined;
  const rows=exact?[exact]:ranking.filter(row=>normalize(row.sku).includes(keyword)||normalize(row.name).includes(keyword));
  const range=dateRange(period);
  return <section className="panel pos-sales-panel">
    <h2>Hàng đã bán thực tế qua POS</h2>
    <div className="stock-toolbar">
      <label>Lọc thời gian <select value={period} onChange={event=>setPeriod(event.target.value as Period)}>
        {Object.entries(periods).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Sản phẩm <input type="search" placeholder="Nhập mã hoặc tên sản phẩm" value={product} onChange={event=>setProduct(event.target.value)} /></label>
    </div>
    {range.from&&<p className="muted pos-sales-range">{displayDate(range.from)} – {displayDate(range.to)}</p>}
    {issue&&<p className="notice error" role="alert">{issue}</p>}
    {!data&&!issue&&<p role="status">Đang tải giao dịch POS.</p>}
    {!!data?.incomplete.length&&<p className="notice">Có hóa đơn thiếu chi tiết ngày {data.incomplete.map(displayDate).join(', ')}. Xếp hạng dựa trên các dòng có dữ liệu.</p>}
    {data&&<>
      <div className="stock-summary pos-sales-summary">
        <div><span>Tổng doanh thu thuần POS</span><strong>{money(data.netRevenue)}</strong><small>Toàn bộ sản phẩm trong khoảng ngày</small></div>
        <div><span>Số lượng bán ròng</span><strong>{fmt(String(rows.reduce((sum,row)=>sum+row.quantity,0)))}</strong></div>
      </div>
      {rows.length?<div className="table-scroll"><table className="pos-sales-ranking">
        <thead><tr><th scope="col">STT</th><th scope="col">Mã hàng</th><th scope="col">Số lượng bán ròng</th></tr></thead>
        <tbody>{rows.map((row,index)=>{
          const open=expanded===row.sku;
          const detailId='pos-sizes-'+index;
          const sizes=[...row.sizes].sort(([a,n],[b,m])=>Number(a===unknownSize)-Number(b===unknownSize)||m-n||natural.compare(a,b));
          return <Fragment key={row.sku}>
            <tr><td>{index+1}</td><td><button className="pos-sales-code" type="button" aria-expanded={open} aria-controls={open?detailId:undefined} onClick={()=>setExpanded(open?undefined:row.sku)}>
              <ChevronDown size={16} aria-hidden="true"/><strong>{row.sku}</strong><span>{row.name}</span>
            </button></td><td>{fmt(String(row.quantity))}</td></tr>
            {open&&<tr className="pos-sales-size-row"><td colSpan={3}><div id={detailId}>
              {sizes.length?<dl className="pos-sales-sizes">{sizes.map(([size,quantity])=><div key={size}><dt>{size}</dt><dd>{fmt(String(quantity))}</dd></div>)}</dl>:<small>Chưa có giao dịch theo size trong kỳ.</small>}
            </div></td></tr>}
          </Fragment>;
        })}</tbody>
      </table></div>:<p>Không tìm thấy mã hàng phù hợp.</p>}
    </>}
  </section>;
}
