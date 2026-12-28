'use client';

import {useEffect,useState,type FormEvent} from 'react';
import {at,fmt,money,stockApi} from './stock-browser';
import type {inventoryValuation} from '../../../lib/inventory-valuation';

type PosStock={
  period:string;bill:string;anchorDate:string;cutoff:string;
  rows:{sku:string;name:string;base:string|null;received:string;sold:string;quantity:string|null}[];
  incomplete:string[];unmatched:string[];
  totals:{base:string;received:string;sold:string;quantity:string};
  valuation:ReturnType<typeof inventoryValuation>;
};

export function PosStockPanel({summaryOnly=false}:{summaryOnly?:boolean}){
  const [data,setData]=useState<PosStock|null>(null);
  const [error,setError]=useState('');
  const [search,setSearch]=useState('');
  const [revision,setRevision]=useState(0);
  const [saving,setSaving]=useState(false);
  const [correctionMessage,setCorrectionMessage]=useState('');
  async function correct(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=event.currentTarget;
    setSaving(true);
    setCorrectionMessage('');
    try{
      const result=await stockApi<{message:string}>({},{
        ...Object.fromEntries(new FormData(form)),op:'pos-correct-sku',
      });
      setCorrectionMessage(result.message);
      form.reset();
      setRevision(value=>value+1);
    }catch(issue){setCorrectionMessage((issue as Error).message);}
    finally{setSaving(false);}
  }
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

  return <section className={summaryOnly?undefined:'panel'} aria-label="Tồn kho và bán hàng theo POS">
    {summaryOnly?<h3>Tồn kho theo bán hàng POS</h3>:<h2>Tồn kho và bán hàng theo POS</h2>}
    {error&&<p role="alert">{error}{data?' Đang hiển thị lần tải thành công gần nhất.':''}</p>}
    {!data&&!error&&<p role="status">Đang tải số liệu POS…</p>}
    <div className="stock-toolbar">
      {!summaryOnly&&<label>Tìm mã hoặc tên<input value={search} onChange={event=>setSearch(event.target.value)}/></label>}
      <button className="button secondary" type="button" onClick={()=>setRevision(value=>value+1)}>Làm mới số liệu POS</button>
    </div>
    {!summaryOnly&&<details>
      <summary>Sửa mã hàng đã bán</summary>
      <p>Chuyển toàn bộ số lượng của mã cũ trên các hóa đơn được chọn. Báo cáo giữ nguyên size và số tiền đã thu.</p>
      <form className="stock-toolbar" onSubmit={correct}>
        <label>Mã hóa đơn cần sửa<input name="bills" maxLength={500} required/></label>
        <label>Mã hàng cũ<input name="from" maxLength={60} required/></label>
        <label>Mã hàng đúng<input name="to" maxLength={60} required/></label>
        <label>Tổng số lượng cần sửa<input name="quantity" inputMode="numeric" pattern="[0-9]+" required/></label>
        <label>Lý do sửa mã<input name="reason" maxLength={300} required/></label>
        <button type="submit" className="button secondary" disabled={saving}>Lưu sửa mã</button>
        {correctionMessage&&<p role="status">{correctionMessage}</p>}
      </form>
    </details>}
    {data&&<>
      <p>Tồn mốc kiểm kê {at(data.cutoff)}. Tính giao dịch POS sau hóa đơn <strong>{data.bill}</strong> · {at(data.anchorDate)}.</p>
      <dl className="report-metrics">
        <div><dt>Tồn kiểm kê làm mốc</dt><dd>{fmt(data.totals.base)}</dd></div>
        <div><dt>Nhập sau kiểm kê</dt><dd>{fmt(data.totals.received)}</dd></div>
        <div><dt>Bán ròng qua POS sau mốc</dt><dd>{fmt(data.totals.sold)}</dd></div>
        <div><dt>{partial?'Tồn POS đã đối chiếu':'Tồn theo POS'}</dt><dd>{fmt(data.totals.quantity)}</dd></div>
      </dl>
      <div className="inventory-metrics" aria-label="Giá trị tồn kho POS">
        {([
          ['Giá trị hàng tồn theo giá nhập',data.valuation.inventoryValue,data.valuation.unknownPurchaseSkus,''],
          ['Giá trị hàng tồn theo giá bán',data.valuation.retailValue,data.valuation.unknownRetailSkus,'stock-metric-positive'],
          ['Lợi nhuận gộp tiềm năng từ hàng tồn',data.valuation.potentialGross,data.valuation.unknownGrossSkus,
            data.valuation.potentialGross!==null&&BigInt(data.valuation.potentialGross)<0n?'stock-metric-negative':'stock-metric-positive'],
        ] as const).map(([label,value,missing,tone])=><article className="panel dashboard-card" key={label}>
          <h2>{label}</h2>
          <strong className={tone}>{money(value)}</strong>
          {missing.length>0&&<small className="muted">Phần đã xác định · {missing.length} mã cần đối soát
            {missing.length<=5?' ('+missing.join(', ')+')':''}.</small>}
        </article>)}
      </div>
      {partial&&<p role="status">Số liệu còn thiếu mốc tồn hoặc chi tiết giao dịch.
        {data.incomplete.length>0&&' Ngày có hóa đơn thiếu chi tiết: '+data.incomplete.join(', ')+'.'}
        {data.unmatched.length>0&&' Mã POS chưa khớp danh mục: '+data.unmatched.join(', ')+'.'}</p>}
      {data.rows.some(row=>row.quantity!==null&&BigInt(row.quantity)<0n)&&<p role="status">Có mã tồn âm cần đối soát.</p>}
      {!summaryOnly&&<><div className="table-scroll"><table>
        <thead><tr><th>STT</th><th>Mã hàng</th><th>Sản phẩm</th><th>Tồn kiểm kê</th><th>Nhập sau kiểm kê</th><th>Bán ròng POS</th><th>Tồn theo POS</th></tr></thead>
        <tbody>{rows.map((row,index)=><tr key={row.sku}>
          <td>{index+1}</td><td>{row.sku}</td><td>{row.name}</td><td>{fmt(row.base)}</td><td>{fmt(row.received)}</td>
          <td>{fmt(row.sold)}</td><td><strong>{fmt(row.quantity)}</strong></td>
        </tr>)}</tbody>
      </table></div>
      {!rows.length&&<p>Không có mã hàng khớp bộ lọc.</p>}</>}
    </>}
  </section>;
}
