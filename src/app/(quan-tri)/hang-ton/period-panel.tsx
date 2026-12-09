'use client';

import {useEffect,useState} from 'react';
import {at,download,fmt,money,stockApi} from './stock-browser';
import {countColumns,countIndicators,type CountReportLine} from '../../../lib/count-report';

type CountLine={sku:string;quantity:string};
type Item={sku:string;name:string;unit:string;initial:string;received:string;available:string;actual:string;
  sold:string;manual:string;adjustment:string;buy:string|null;retail:string|null;cost:string|null;revenue:string|null;gross:string|null;
  receipts:{code:string;at:string;quantity:string;price:string|null}[]};
type Preview={items:Item[];issues:string[];token:string;actualRevenue:string|null};
type History={ref:string;code:string;cutoff:string|null;cutoffDate:string|null;recorded_at:string;snapshot:{title?:string}};
type Report={ref:string;title:string;items:CountReportLine[];summary:Record<string,string|null>;unknownValues:number};
const columns=['STT','Mã hàng','Tên mặt hàng','Đơn vị tính','Tồn đầu kỳ','Nhập trong kỳ','Tổng có thể bán',
  'Tồn thực tế','Đã bán','Giá nhập','Giá bán','Giá vốn','Doanh thu lý thuyết','Lãi gộp lý thuyết'];
const empty={sku:'',quantity:''};

function Results({items}:{items:Item[]}) {
  return <><div className="table-scroll"><table><thead><tr>{columns.map(label=><th key={label}>{label}</th>)}</tr></thead>
    <tbody>{items.map((p,i)=><tr key={p.sku}><td>{i+1}</td><td>{p.sku}</td><td>{p.name}</td><td>{p.unit}</td>
      {[p.initial,p.received,p.available,p.actual,p.sold,p.buy,p.retail,p.cost,p.revenue,p.gross].map((x,index)=><td key={index}>{x===null?'Chưa xác định':fmt(x)}</td>)}
    </tr>)}</tbody></table></div>
    {items.map(p=><details key={p.sku}><summary>{p.sku} · Đợt nhập và đối chiếu</summary>
      <p>Đã ghi bán trước khi chốt: {fmt(p.manual)} · Điều chỉnh có dấu: {fmt(p.adjustment)}</p>
      <ul>{p.receipts.map(r=><li key={r.code}>{r.code} · {at(r.at)} · {fmt(r.quantity)} · {fmt(r.price)} ₫</li>)}</ul>
    </details>)}
  </>;
}

const periodDate=(h:History)=>h.cutoff?at(h.cutoff)
  :h.cutoffDate?h.cutoffDate.split('-').reverse().join('/')+' · Giờ chưa xác định':'Chưa xác định';

export function PeriodPanel({onSaved,canExport}:{onSaved:(msg:string)=>void;canExport:boolean}) {
  const [cutoff,setCutoff]=useState('');
  const [actualRevenue,setActualRevenue]=useState('');
  const [lines,setLines]=useState<CountLine[]>([empty]);
  const [preview,setPreview]=useState<Preview|null>(null);
  const [history,setHistory]=useState<History[]>([]);
  const [selected,setSelected]=useState('');
  const [report,setReport]=useState<Report|null>(null);
  const [creating,setCreating]=useState(false);
  const [dateEdit,setDateEdit]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [version,setVersion]=useState(0);
  const current=history.find(h=>h.ref===selected)??history[0];
  useEffect(()=>{
    let live=true;
    stockApi<History[]>({op:'periods'}).then(r=>{if(live)setHistory(r);}).catch(e=>{if(live)setError(e.message);});
    return ()=>{live=false;};
  },[version]);
  const ref=current?.ref;
  useEffect(()=>{
    if(!ref)return;
    let live=true;
    stockApi<Report>({op:'period-report',ref}).then(r=>{if(live)setReport(r);}).catch(e=>{if(live)setError(e.message);});
    return ()=>{live=false;};
  },[ref,version]);
  function change(index:number,key:keyof CountLine,value:string) {
    setLines(current=>current.map((row,i)=>i===index?{...row,[key]:value}:row));setPreview(null);
  }
  async function action(work:()=>Promise<void>) {
    if(busy)return;
    setBusy(true);setError('');
    try {await work();} catch(e){setError((e as Error).message);} finally{setBusy(false);}
  }
  function inspect(confirm:boolean) {
    void action(async()=>{
      const fields={cutoff,actualRevenue,lines:lines.filter(r=>r.sku||r.quantity)};
      if(confirm&&preview) {
        const result=await stockApi<{message:string}>({},{...fields,op:'period-close',token:preview.token});
        onSaved(result.message);setPreview(null);setSelected('');setCreating(false);setVersion(x=>x+1);setLines([empty]);setCutoff('');setActualRevenue('');
      } else {
        setPreview(await stockApi<Preview>({},{...fields,op:'period-preview'}));
      }
    });
  }
  return <section className="panel stock-detail">
    <div className="stock-heading"><h2>{current?'Kết quả kiểm kê':'Kiểm kê theo kỳ'}</h2>
      <button className="button primary" aria-expanded={creating} onClick={()=>setCreating(v=>!v)}>
        {creating?'Đóng biểu mẫu':'+ Tạo kỳ kiểm kê'}</button></div>
    {error&&<p className="notice error" role="alert">{error}</p>}
    {current&&<section aria-label="Kỳ đang xem">
      <div className="stock-heading"><h3>{current.snapshot.title??current.code}</h3>
        <a className="button secondary" href={'/loi-nhuan?ky='+encodeURIComponent(current.code)}>Tính lợi nhuận kỳ này</a>
        {canExport&&<button className="button secondary" disabled={busy}
          onClick={()=>void action(()=>download({op:'period-export',ref:current.ref}))}>Xuất Excel kỳ này</button>}</div>
      <p>Ngày kiểm kê {periodDate(current)} · Ghi nhận vào hệ thống {at(current.recorded_at)}</p>
      {report?.ref===current.ref ? <>
        <div className="stock-summary">{countIndicators.map(([key,label,currency])=>
          <div className="panel" key={key}><span>{label}</span>
            <strong>{currency?money(report.summary[key]):fmt(report.summary[key])}</strong></div>)}</div>
        {report.unknownValues>0&&<p className="muted">{report.unknownValues} mã trong kỳ chưa xác định giá trị tồn.</p>}
        <div className="table-scroll"><table><thead><tr><th>STT</th>{countColumns.map(([key,label])=><th key={key}>{label}</th>)}</tr></thead>
          <tbody>{report.items.map((line,index)=><tr key={line.sku}><td>{index+1}</td>{countColumns.map(([key],column)=>
            <td key={key}>{column<2?line[key]:column>=8?money(line[key]):fmt(line[key])}</td>)}</tr>)}</tbody>
        </table></div>
      </>:<p role="status">Đang tải chi tiết kỳ…</p>}
      {!current.cutoff&&<details><summary>Bổ sung giờ kiểm kê</summary><form onSubmit={e=>{e.preventDefault();void action(async()=>{
        const r=await stockApi<{message:string}>({},{op:'period-date',code:current.code,cutoff:dateEdit});onSaved(r.message);setVersion(v=>v+1);
      });}}><label>Ngày giờ kiểm kê thực tế<input required type="datetime-local" value={dateEdit} onChange={e=>setDateEdit(e.target.value)}/></label>
        <button className="button secondary" disabled={busy}>Lưu ngày giờ</button></form></details>}
    </section>}
    <h3>Lịch sử các kỳ đã chốt</h3>
    {history.length ? <ul>{history.map(h=><li key={h.ref}><button className="button secondary"
      aria-pressed={h.ref===current?.ref} onClick={()=>{setSelected(h.ref);setDateEdit('');setError('');}}>
      {h.snapshot.title??h.code} · {periodDate(h)}{h.ref===history[0].ref?' · Gần nhất':''}</button></li>)}</ul>
      : !error&&<p>Chưa có kỳ đã chốt.</p>}
    {creating&&<section aria-label="Tạo kỳ kiểm kê">
    <h3>Tạo kỳ kiểm kê</h3>
    <p>Nhập số tồn thực tế. Giữ ô trống nếu chưa kiểm đếm. Kỳ chỉ chốt các mã được nhập đủ số lượng.</p>
    <label>Ngày giờ kiểm kê<input type="datetime-local" value={cutoff} onChange={e=>{setCutoff(e.target.value);setPreview(null);}}/></label>
    <label>Doanh thu thực tế của kỳ (VNĐ, nếu đã xác nhận)<input inputMode="numeric" value={actualRevenue}
      onChange={e=>{setActualRevenue(e.target.value);setPreview(null);}}/></label>
    <div className="actions">
      <button className="button secondary" onClick={()=>void action(()=>download({op:'period-template'}))}>Tải mẫu Excel kiểm kê kỳ</button>
      <label>Đọc tồn thực tế từ Excel<input type="file" accept=".xlsx" disabled={busy} onChange={e=>{
        const f=e.target.files?.[0];if(!f)return;
        const payload=new FormData();payload.set('category','count-period');payload.set('file',f);
        void action(async()=>{const result=await stockApi<{lines:CountLine[]}>({},payload);setLines(result.lines);setPreview(null);});
      }}/></label>
    </div>
    <div className="table-scroll"><table><thead><tr><th>Mã</th><th>Tồn thực tế</th><th>Thao tác</th></tr></thead><tbody>
      {lines.map((r,i)=><tr key={i}><td><input aria-label={'Mã dòng '+(i+1)} value={r.sku} onChange={e=>change(i,'sku',e.target.value)}/></td>
        <td><input aria-label={'Tồn dòng '+(i+1)} inputMode="numeric" value={r.quantity} onChange={e=>change(i,'quantity',e.target.value)}/></td>
        <td><button className="button secondary" onClick={()=>{setLines(v=>v.filter((_,n)=>n!==i));setPreview(null);}}>Bỏ dòng nháp</button></td></tr>)}
    </tbody></table></div>
    <div className="actions"><button className="button secondary" disabled={lines.length>=250}
      onClick={()=>{setLines(v=>[...v,empty]);setPreview(null);}}>Thêm mã</button>
      <button className="button primary" disabled={busy} onClick={()=>inspect(false)}>Xem trước kỳ kiểm kê</button></div>
    {preview&&<section><h3>Xem trước kỳ</h3>
      {preview.actualRevenue&&<p>Doanh thu thực tế của kỳ · {money(preview.actualRevenue)}</p>}
      {preview.issues.length>0&&<ul className="notice error">{preview.issues.map(x=><li key={x}>{x}</li>)}</ul>}
      <Results items={preview.items}/>
      <button className="button primary" disabled={busy||preview.issues.length>0} onClick={()=>inspect(true)}>Xác nhận chốt kỳ</button>
    </section>}
    </section>}
  </section>;
}
