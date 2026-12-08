'use client';

import {useEffect,useState} from 'react';
import {at,download,fmt,stockApi} from './stock-browser';

type CountLine={sku:string;quantity:string};
type Item={sku:string;name:string;unit:string;initial:string;received:string;available:string;actual:string;
  sold:string;manual:string;adjustment:string;buy:string|null;retail:string|null;cost:string|null;revenue:string|null;gross:string|null;
  receipts:{code:string;at:string;quantity:string;price:string|null}[]};
type Preview={items:Item[];issues:string[];token:string};
type History={code:string;cutoff:string|null;cutoffDate:string|null;recorded_at:string;snapshot:{title?:string;items:Item[]}};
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

export function PeriodPanel({onSaved}:{onSaved:(msg:string)=>void}) {
  const [cutoff,setCutoff]=useState('');
  const [lines,setLines]=useState<CountLine[]>([empty]);
  const [preview,setPreview]=useState<Preview|null>(null);
  const [history,setHistory]=useState<History[]>([]);
  const [dateEdit,setDateEdit]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [version,setVersion]=useState(0);
  useEffect(()=>{
    let live=true;
    stockApi<History[]>({op:'periods'}).then(r=>{if(live)setHistory(r);}).catch(e=>{if(live)setError(e.message);});
    return ()=>{live=false;};
  },[version]);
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
      const fields={cutoff,lines:lines.filter(r=>r.sku||r.quantity)};
      if(confirm&&preview) {
        const result=await stockApi<{message:string}>({},{...fields,op:'period-close',token:preview.token});
        onSaved(result.message);setPreview(null);setVersion(x=>x+1);setLines([empty]);setCutoff('');
      } else {
        setPreview(await stockApi<Preview>({},{...fields,op:'period-preview'}));
      }
    });
  }
  return <section className="panel stock-detail">
    <h2>Chốt bán theo kiểm kê</h2>
    <p>Nhập số tồn thực tế. Giữ ô trống nếu chưa kiểm đếm. Kỳ chỉ chốt các mã được nhập đủ số lượng.</p>
    {error&&<p className="notice error" role="alert">{error}</p>}
    <label>Ngày giờ kiểm kê<input type="datetime-local" value={cutoff} onChange={e=>{setCutoff(e.target.value);setPreview(null);}}/></label>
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
      {preview.issues.length>0&&<ul className="notice error">{preview.issues.map(x=><li key={x}>{x}</li>)}</ul>}
      <Results items={preview.items}/>
      <button className="button primary" disabled={busy||preview.issues.length>0} onClick={()=>inspect(true)}>Xác nhận chốt kỳ</button>
    </section>}
    <h3>Lịch sử các kỳ đã chốt</h3>
    {history.map(h=><details key={h.code}><summary>{h.snapshot.title??h.code} · {h.cutoff?at(h.cutoff)
      :h.cutoffDate?h.cutoffDate.split('-').reverse().join('/')+' · Giờ chưa xác định':'Chưa xác định'}</summary>
      <p>Ghi nhận vào hệ thống: {at(h.recorded_at)}</p>
      {!h.cutoff&&<form onSubmit={e=>{e.preventDefault();void action(async()=>{
        const r=await stockApi<{message:string}>({},{op:'period-date',code:h.code,cutoff:dateEdit});onSaved(r.message);setVersion(v=>v+1);
      });}}><label>Ngày giờ kiểm kê thực tế<input required type="datetime-local" value={dateEdit} onChange={e=>setDateEdit(e.target.value)}/></label>
        <button className="button secondary" disabled={busy}>Bổ sung ngày giờ</button></form>}
      <Results items={h.snapshot.items}/>
    </details>)}
  </section>;
}
