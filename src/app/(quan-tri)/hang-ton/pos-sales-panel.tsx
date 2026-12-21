'use client';

import {useEffect,useState} from 'react';
import {stockApi,fmt,money} from './stock-browser';

type Row={day:string;sku:string;name:string;size:string;sold:number;returned:number};
type Report={sales:Row[];incomplete:string[];netRevenue:string|null};
const displayDate=(day:string)=>day.split('-').reverse().join('/');
const normalize=(value:string)=>value.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d').trim();

export function PosSalesPanel(){
  const [filter,setFilter]=useState({from:'2026-12-20',to:''});
  const [data,setData]=useState<Report>();
  const [issue,setIssue]=useState('');
  const [product,setProduct]=useState('');
  useEffect(()=>{
    let live=true;
    setData(undefined);setIssue('');
    stockApi<Report>({op:'pos-sales',...filter})
      .then(result=>{if(live)setData(result);})
      .catch(error=>{if(live)setIssue(error.message);});
    return ()=>{live=false;};
  },[filter]);
  const keyword=normalize(product);
  const sales=data?.sales??[];
  const exact=keyword?sales.filter(row=>normalize(row.sku)===keyword):[];
  const rows=exact.length?exact:sales.filter(row=>normalize(row.sku).includes(keyword)||normalize(row.name).includes(keyword));
  const sold=rows.reduce((sum,row)=>sum+row.sold,0);
  const returned=rows.reduce((sum,row)=>sum+row.returned,0);
  return <section className="panel pos-sales-panel">
    <h2>Hàng đã bán thực tế qua POS</h2>
    <form className="stock-toolbar" onSubmit={event=>{
      event.preventDefault();
      const fields=new FormData(event.currentTarget);
      setFilter({from:String(fields.get('from')),to:String(fields.get('to'))});
    }}>
      <label>Từ ngày <input type="date" name="from" min="2026-12-20" defaultValue={filter.from} /></label>
      <label>Đến ngày <input type="date" name="to" min="2026-12-20" defaultValue={filter.to} /></label>
      <label>Sản phẩm <input type="search" placeholder="Nhập mã hoặc tên sản phẩm" value={product} onChange={event=>setProduct(event.target.value)} /></label>
      <button className="button secondary">Xem số bán POS</button>
    </form>
    {issue&&<p className="notice error" role="alert">{issue}</p>}
    {!data&&!issue&&<p>Đang tải giao dịch POS.</p>}
    {!!data?.incomplete.length&&<p className="notice">Có hóa đơn thiếu chi tiết mã hoặc size ngày {data.incomplete.map(displayDate).join(', ')}. Số lượng chỉ gồm các dòng đủ dữ liệu.</p>}
    {data&&<>
      <div className="stock-summary pos-sales-summary">
        <div><span>Tổng doanh thu thuần POS</span><strong>{money(data.netRevenue)}</strong><small>Toàn bộ sản phẩm trong khoảng ngày</small></div>
        <div><span>Số lượng đã giao</span><strong>{fmt(String(sold))}</strong></div>
        <div><span>Nhận lại khi đổi</span><strong>{fmt(String(returned))}</strong></div>
        <div><span>Số lượng bán ròng</span><strong>{fmt(String(sold-returned))}</strong></div>
      </div>
      {rows.length?<div className="table-scroll"><table>
        <thead><tr><th>Ngày</th><th>Mã hàng</th><th>Tên sản phẩm</th><th>Size</th><th>Bán và giao khi đổi</th><th>Nhận lại khi đổi</th><th>Bán ròng</th></tr></thead>
        <tbody>{rows.map(row=><tr key={JSON.stringify([row.day,row.sku,row.size])}>
          <td>{displayDate(row.day)}</td><td>{row.sku}</td><td>{row.name}</td><td>{row.size}</td>
          <td>{fmt(String(row.sold))}</td><td>{fmt(String(row.returned))}</td><td>{fmt(String(row.sold-row.returned))}</td>
        </tr>)}</tbody>
      </table></div>:<p>Chưa có hàng bán POS phù hợp bộ lọc.</p>}
    </>}
  </section>;
}
