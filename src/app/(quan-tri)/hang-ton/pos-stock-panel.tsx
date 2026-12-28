'use client';

import {useEffect,useState} from 'react';
import {at,fmt,stockApi} from './stock-browser';

type PosStock={
  period:string;bill:string;anchorDate:string;cutoff:string;
  rows:{sku:string;name:string;base:string|null;received:string;sold:string;quantity:string|null}[];
  incomplete:string[];unmatched:string[];
  totals:{base:string;received:string;sold:string;quantity:string};
};

export function PosStockPanel(){
  const [data,setData]=useState<PosStock|null>(null);
  const [error,setError]=useState('');
  const [search,setSearch]=useState('');
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;
    let pending=false;
    const load=async()=>{
      if(pending)return;
      pending=true;
      try{
        const result=await stockApi<PosStock>({op:'pos-stock'});
        if(active){setData(result);setError('');}
      }catch(issue){
        if(active)setError((issue as Error).message);
      }finally{pending=false;}
    };
    void load();
    const timer=setInterval(()=>{if(!document.hidden)void load();},30000);
    return ()=>{active=false;clearInterval(timer);};
  },[revision]);
  const needle=search.trim().toLocaleLowerCase('vi-VN');
  const rows=data?.rows.filter(row=>[row.sku,row.name].some(value=>value.toLocaleLowerCase('vi-VN').includes(needle)))??[];
  const partial=data&&Boolean(data.incomplete.length||data.unmatched.length||data.rows.some(row=>row.quantity===null));

  return <section className="panel" aria-label="Tồn kho và bán hàng theo POS">
    <h2>Tồn kho và bán hàng theo POS</h2>
    {error&&<p role="alert">{error}{data?' Đang hiển thị lần tải thành công gần nhất.':''}</p>}
    {!data&&!error&&<p role="status">Đang tải số liệu POS…</p>}
    <div className="stock-toolbar">
      <label>Tìm mã hoặc tên<input value={search} onChange={event=>setSearch(event.target.value)}/></label>
      <button className="button secondary" type="button" onClick={()=>setRevision(value=>value+1)}>Làm mới số liệu POS</button>
    </div>
    {data&&<>
      <p>Tồn mốc kiểm kê {at(data.cutoff)}. Tính giao dịch POS sau hóa đơn <strong>{data.bill}</strong> · {at(data.anchorDate)}.</p>
      <dl className="report-metrics">
        <div><dt>Tồn kiểm kê làm mốc</dt><dd>{fmt(data.totals.base)}</dd></div>
        <div><dt>Nhập sau kiểm kê</dt><dd>{fmt(data.totals.received)}</dd></div>
        <div><dt>Bán ròng qua POS sau mốc</dt><dd>{fmt(data.totals.sold)}</dd></div>
        <div><dt>{partial?'Tồn POS đã đối chiếu':'Tồn theo POS'}</dt><dd>{fmt(data.totals.quantity)}</dd></div>
      </dl>
      {partial&&<p role="status">Số liệu còn thiếu mốc tồn hoặc chi tiết giao dịch.
        {data.incomplete.length>0&&' Ngày có hóa đơn thiếu chi tiết: '+data.incomplete.join(', ')+'.'}
        {data.unmatched.length>0&&' Mã POS chưa khớp danh mục: '+data.unmatched.join(', ')+'.'}</p>}
      {data.rows.some(row=>row.quantity!==null&&BigInt(row.quantity)<0n)&&<p role="status">Có mã tồn âm cần đối soát.</p>}
      <div className="table-scroll"><table>
        <thead><tr><th>STT</th><th>Mã hàng</th><th>Sản phẩm</th><th>Tồn kiểm kê</th><th>Nhập sau kiểm kê</th><th>Bán ròng POS</th><th>Tồn theo POS</th></tr></thead>
        <tbody>{rows.map((row,index)=><tr key={row.sku}>
          <td>{index+1}</td><td>{row.sku}</td><td>{row.name}</td><td>{fmt(row.base)}</td><td>{fmt(row.received)}</td>
          <td>{fmt(row.sold)}</td><td><strong>{fmt(row.quantity)}</strong></td>
        </tr>)}</tbody>
      </table></div>
      {!rows.length&&<p>Không có mã hàng khớp bộ lọc.</p>}
    </>}
  </section>;
}
