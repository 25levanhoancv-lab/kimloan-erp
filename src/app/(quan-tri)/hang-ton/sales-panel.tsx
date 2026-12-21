'use client';

import {useEffect,useState} from 'react';
import type { SalesRow } from '../../../server/sales-report';
import { download, fmt, money, stockApi } from './stock-browser';

type Data={items:SalesRow[];total:number;periods:{id:string;title:string}[];summary:Pick<SalesRow,'sold'|'cost'|'revenue'|'gross'>};
const initial={q:'',period:'',from:'',to:'',source:'inventory'};
export function SalesPanel({revision,canExport,onManual}:{revision:number;canExport:boolean;onManual:(id:string)=>void}) {
  const [input,setInput]=useState(initial);
  const [filter,setFilter]=useState(initial);
  const [page,setPage]=useState(1);
  const [data,setData]=useState<Data|null>(null);
  const [issue,setIssue]=useState('');
  useEffect(()=>{
    let live=true;
    stockApi<Data>({op:'sales-report',...filter,page:String(page)})
      .then(r=>{if(live){setData(r);setIssue('');}})
      .catch(e=>{if(live){setData(null);setIssue(e.message);}});
    return ()=>{live=false;};
  },[filter,page,revision]);
  return <>
    <form className="stock-toolbar" onSubmit={e=>{e.preventDefault();setPage(1);setFilter({...input});}}>
      <label>Tìm chứng từ hoặc mã hàng <input value={input.q} onChange={e=>setInput({...input,q:e.target.value})}/></label>
      <label>Kỳ kiểm kê <select value={input.period} onChange={e=>setInput({...input,period:e.target.value})}>
        <option value="">Tất cả</option>{data?.periods.map(p=><option value={p.id} key={p.id}>{p.title}</option>)}</select></label>
      <label>Nguồn <select value={input.source} onChange={e=>setInput({...input,source:e.target.value})}>
        <option value="inventory">Theo kiểm kê</option><option value="">Gồm chứng từ nhập thủ công</option>
      </select></label>
      <label>Từ ngày <input type="date" value={input.from} onChange={e=>setInput({...input,from:e.target.value})}/></label>
      <label>Đến ngày <input type="date" value={input.to} onChange={e=>setInput({...input,to:e.target.value})}/></label>
      <button className="button secondary">Lọc hàng đã bán</button>
      {canExport&&<button type="button" className="button secondary"
        onClick={()=>void download({op:'export',view:'sales',...filter}).catch(e=>setIssue(e.message))}>Xuất Excel hàng bán</button>}
    </form>
    {issue&&<p role="alert" className="notice error">{issue}</p>}
    {data&&<>
      <div className="stock-summary">
        <div className="panel"><span>Tổng số lượng đã bán</span><strong>{fmt(data.summary.sold)}</strong></div>
        <div className="panel"><span>Doanh thu lý thuyết</span><strong>{money(data.summary.revenue)}</strong></div>
        <div className="panel"><span>Giá vốn hàng đã bán</span><strong>{money(data.summary.cost)}</strong></div>
        <div className="panel"><span>Lợi nhuận gộp lý thuyết</span><strong>{money(data.summary.gross)}</strong></div>
      </div>
      <section className="panel table-panel"><p className="stock-table-meta">Bộ lọc ngày dùng ngày kiểm kê cho số liệu theo kỳ. Số bán kiểm kê không được chia theo từng ngày.</p>
        <div className="table-scroll"><table><thead><tr>
          {['Mã chứng từ','Nguồn ghi nhận','Kỳ bán hàng','Ngày kiểm kê','Số lượng đã bán','Doanh thu lý thuyết','Giá vốn','Lợi nhuận gộp','Người ghi nhận','Trạng thái'].map(x=><th key={x}>{x}</th>)}
        </tr></thead><tbody>{data.items.map(row=><tr key={row.id}>
          <td><details><summary>{row.code}</summary>
            <table><thead><tr><th>Mã</th><th>Sản phẩm</th><th>Đã bán</th><th>Doanh thu lý thuyết</th><th>Giá vốn</th><th>Lãi gộp</th></tr></thead>
              <tbody>{row.lines.map(l=><tr key={l.sku}><td>{l.sku}</td><td>{l.name}</td><td>{fmt(l.sold)}</td>
                <td>{money(l.revenue)}</td><td>{money(l.cost)}</td><td>{money(l.gross)}</td></tr>)}</tbody></table>
            {row.source==='manual'&&<button className="button secondary" onClick={()=>onManual(row.id.slice(7))}>Mở chứng từ gốc</button>}
          </details></td>
          <td>{row.source==='inventory'?'Kiểm kê':'Nhập thủ công'}</td><td>{row.period}</td>
          <td>{row.inspection??(row.source==='inventory'?'Chưa xác định':'—')}</td><td>{fmt(row.sold)}</td>
          <td>{money(row.revenue)}</td><td>{money(row.cost)}</td><td>{money(row.gross)}</td>
          <td>{row.actor}</td><td>{row.canceled?'Đã hủy':'Có hiệu lực'}</td>
        </tr>)}</tbody></table></div>
        {data.total===0&&<p className="empty muted">Chưa có chứng từ phù hợp.</p>}
      </section>
      {(page>1||page*20<data.total)&&<div className="pagination">
        <button disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Trang trước</button><span>Trang {page}</span>
        <button disabled={page*20>=data.total} onClick={()=>setPage(p=>p+1)}>Trang sau</button>
      </div>}
    </>}
  </>;
}
