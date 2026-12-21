'use client';

import {useEffect,useState,type FormEvent} from 'react';
import type {FinanceRow} from '../../server/finance';
import {money} from '../format';

type Row=FinanceRow&{updated_by:string|null;total_rows:string;filtered_total:string};
type Point={date:string;total:string};
type Snapshot={cards:{today:string|null;month:string|null;total:string|null};series:Point[];conflicts:{
  ref:string;from:string;to:string;amount:string;daily:string|null;resolution:'period'|'daily'|null;
}[]};
type Audit={id:string;display_name:string;changed_at:string;before_data:FinanceRow|null;after_data:FinanceRow};
const api='/api/tai-chinh?so=doanh-thu';
const dateLabel=(value:string)=>value.split('-').reverse().join('/');
const localDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
const show=(value:string|null|undefined)=>value==null?'Chưa cập nhật':money(value);
const totalOf=(row:FinanceRow)=>row.amount??String(BigInt(row.cash!)+BigInt(row.transfer!));

async function response<T>(r:Response):Promise<T>{
  const payload=await r.json();
  if(!r.ok)throw new Error(payload.message);
  return payload;
}

function charts(points:Point[]){
  const max=Math.max(1,...points.map(p=>Number(p.total)));
  const low=Date.parse(points[0]?.date??'');
  const range=Math.max(1,Date.parse(points.at(-1)?.date??'')-low);
  const x=(p:Point)=>points.length===1?300:20+(Date.parse(p.date)-low)/range*560;
  const y=(p:Point)=>140-Number(p.total)/max*125;
  return <div className="finance-charts revenue-charts">
    <section className="panel"><h2>Doanh thu theo ngày</h2>{points.length?<div className="revenue-bars">
      {points.map(p=><div key={p.date}><strong>{money(p.total)}</strong><div className="revenue-column"><span style={{height:Number(p.total)/max*100+'%'}}/></div><span>{dateLabel(p.date)}</span></div>)}
    </div>:<p>Chưa cập nhật doanh thu trong phạm vi này.</p>}</section>
    <section className="panel"><h2>Xu hướng doanh thu</h2>{points.length?<><svg viewBox="0 0 600 154" role="img" aria-label="Xu hướng các ngày đã cập nhật doanh thu">
      <line x1="20" x2="580" y1="140" y2="140" stroke="#a5b7ae"/>
      <polyline points={points.map(p=>x(p)+','+y(p)).join(' ')} fill="none" stroke="#12593b" strokeWidth="3"/>
      {points.map(p=><circle key={p.date} cx={x(p)} cy={y(p)} r="4" fill="#12593b"><title>{dateLabel(p.date)} · {money(p.total)}</title></circle>)}
    </svg><div className="finance-trend-labels"><span>{dateLabel(points[0].date)}</span><span>{dateLabel(points.at(-1)!.date)}</span></div>
      <p>Biểu đồ dùng các ngày đã cập nhật. Ngày chưa ghi nhận hiển thị “Chưa cập nhật”.</p></>:<p>Chưa có dữ liệu để thể hiện xu hướng.</p>}</section>
  </div>;
}

export function RevenueOverview({canWrite,canExport,canSyncPos,currentMonth=false}:{canWrite:boolean;canExport:boolean;canSyncPos:boolean;currentMonth?:boolean}) {
  const [snapshot,setSnapshot]=useState<Snapshot>();
  const [rows,setRows]=useState<Row[]>([]);
  const [page,setPage]=useState(1);
  const [query,setQuery]=useState(()=>{const today=localDay();return currentMonth?'tu='+today.slice(0,7)+'-01&den='+today:'';});
  const [preset,setPreset]=useState(currentMonth?'month':'all');
  const [revision,setRevision]=useState(0);
  const [issue,setIssue]=useState('');
  const [notice,setNotice]=useState('');
  const [loading,setLoading]=useState(true);
  const [form,setForm]=useState<{date:string;amount:string;note:string;prior?:Row;confirm?:boolean}>();
  const [history,setHistory]=useState<Audit[]>();
  const [busy,setBusy]=useState(false);
  const base=api+'&'+query;

  useEffect(()=>{
    const abort=new AbortController();
    Promise.all([
      fetch(base+'&op=revenue-dashboard',{signal:abort.signal}).then(response<Snapshot>),
      fetch(base+'&trang='+page,{signal:abort.signal}).then(response<Row[]>),
    ]).then(([summary,list])=>{if(!abort.signal.aborted){setSnapshot(summary);setRows(list);setIssue('');}})
      .catch(error=>{if(!abort.signal.aborted){setSnapshot(undefined);setRows([]);setIssue(error.message);}})
      .finally(()=>{if(!abort.signal.aborted)setLoading(false);});
    return ()=>abort.abort();
  },[base,page,revision]);

  function filter(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const input=new FormData(event.currentTarget),params=new URLSearchParams();
    const keyword=String(input.get('q')??'').trim();
    if(keyword)params.set('q',keyword);
    if(preset==='custom'){params.set('tu',String(input.get('tu')));params.set('den',String(input.get('den')));}
    if(['today','week','month','previous'].includes(preset)){
      const start=new Date(localDay()+'T00:00Z'),end=new Date(start);
      if(preset==='week'){start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);end.setTime(+start+6*86400000);}
      if(preset==='month'||preset==='previous'){
        start.setUTCDate(1);
        if(preset==='previous')start.setUTCMonth(start.getUTCMonth()-1);
        if(preset==='previous'){end.setTime(+start);end.setUTCMonth(end.getUTCMonth()+1);end.setUTCDate(0);}
      }
      params.set('tu',start.toISOString().slice(0,10));params.set('den',end.toISOString().slice(0,10));
    }
    if(query!==params.toString()||page!==1)setLoading(true);
    setPage(1);setQuery(params.toString());
  }

  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!form||busy)return;
    setBusy(true);setIssue('');setNotice('');
    try{
      const lookup=async()=>(await response<Row[]>(await fetch(api+'&tu='+form.date+'&den='+form.date)))[0];
      if(!form.prior){
        const prior=await lookup();
        if(prior){setForm({...form,prior,confirm:true});return;}
      }
      const result=await fetch('/api/tai-chinh',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({kind:'revenue',date:form.date,amount:form.amount,note:form.note,id:form.prior?.id,version:form.prior?.version})});
      if(result.status===409&&!form.prior){
        const prior=await lookup();
        if(prior){setForm({...form,prior,confirm:true});return;}
      }
      await response(result);
      setForm(undefined);setHistory(undefined);setNotice('Đã lưu doanh thu.');setRevision(v=>v+1);
    }catch(error){setIssue(error instanceof Error?error.message:'Không thể lưu doanh thu.');}
    finally{setBusy(false);}
  }

  async function syncPos() {
    setBusy(true);setIssue('');setNotice('');
    try {
      const result=await response<{created:number;updated:number;matched:number;blocked:string[]}>(await fetch('/api/tai-chinh',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'sync-pos-revenue'}),
      }));
      setNotice(`POS từ 20/12/2026 · thêm ${result.created}, cập nhật ${result.updated}, đã khớp ${result.matched} ngày.`);
      if(result.blocked.length)setIssue('Cần đối soát doanh thu ngày '+result.blocked.map(dateLabel).join(', ')+'.');
      setRevision(v=>v+1);
    } catch(error) {setIssue(error instanceof Error?error.message:'Không thể đồng bộ doanh thu POS.');}
    finally{setBusy(false);}
  }
  const points=snapshot?.series??[];
  const sum=points.reduce((a,p)=>a+BigInt(p.total),0n);
  const highest=points.reduce<Point|undefined>((best,p)=>!best||BigInt(p.total)>BigInt(best.total)?p:best,undefined);
  const changePage=(value:number)=>{setLoading(true);setPage(value);};
  const conflicts=snapshot?.conflicts.filter(r=>r.daily!==null&&r.daily!==r.amount)??[];
  return <div className="finance-report">
    <section className="finance-hero"><div><p>Doanh thu thực tế ghi theo ngày</p><h2>Tổng doanh thu ngày lũy kế</h2></div>
      <strong>{show(snapshot?.cards.total)}</strong>
      {canWrite&&<div><button className="button" onClick={()=>setForm(form?undefined:{date:localDay(),amount:'',note:''})}>
        {form?'Đóng biểu mẫu':'+ Ghi nhận doanh thu'}</button></div>}
      {canSyncPos&&<div><button type="button" className="button" disabled={busy} onClick={()=>void syncPos()}>Đồng bộ doanh thu POS</button></div>}
    </section>
    {form&&<section className="panel"><h2>{form.prior?'Cập nhật doanh thu':'Ghi nhận doanh thu'}</h2>
      <form className="stack" onSubmit={save}>
        <label>Ngày ghi nhận <input type="date" value={form.date} required disabled={!!form.prior||busy} onChange={e=>setForm({...form,date:e.target.value})}/></label>
        <label>Tổng số tiền doanh thu thực tế (VNĐ) <input inputMode="numeric" required disabled={busy}
          value={form.amount?BigInt(form.amount).toLocaleString('vi-VN'):''}
          onChange={e=>{if(/^[\d.]*$/.test(e.target.value))setForm({...form,amount:e.target.value.replaceAll('.','').slice(0,18)});}}/></label>
        <label>Ghi chú <input maxLength={500} value={form.note} disabled={busy} onChange={e=>setForm({...form,note:e.target.value})}/></label>
        {form.prior&&<p className="notice">Ngày {dateLabel(form.date)} đã ghi {money(totalOf(form.prior))}. {form.confirm?'Xác nhận cập nhật bản ghi hiện có.':'Thao tác lưu sẽ cập nhật bản ghi hiện có.'}</p>}
        <div className="actions"><button className="button primary" disabled={busy}>{form.prior?'Xác nhận cập nhật':'Lưu doanh thu'}</button>
          <button className="button" type="button" disabled={busy} onClick={()=>setForm(undefined)}>Hủy</button></div>
      </form>
    </section>}
    {issue&&<p className="notice error" role="alert">{issue}</p>}
    {notice&&<p className="notice" role="status">{notice}</p>}
    <div className="finance-kpis revenue-kpis">
      {[['Doanh thu hôm nay',snapshot?.cards.today],['Doanh thu tháng này',snapshot?.cards.month],['Doanh thu trong phạm vi lọc',points.length?String(sum):null]]
        .map(([name,amount])=><article className="panel finance-kpi" key={name}><h2>{name}</h2><strong>{show(amount)}</strong></article>)}
    </div>
    <section className="panel finance-filters"><form className="product-search" onSubmit={filter}>
      <label>Phạm vi <select value={preset} onChange={e=>setPreset(e.target.value)}>
        <option value="all">Toàn bộ thời gian</option><option value="today">Hôm nay</option><option value="week">Tuần này</option>
        <option value="month">Tháng này</option><option value="previous">Tháng trước</option><option value="custom">Khoảng thời gian tùy chọn</option>
      </select></label>
      {preset==='custom'&&<><label>Từ ngày <input type="date" name="tu" required/></label><label>Đến ngày <input type="date" name="den" required/></label></>}
      <label>Tìm kiếm <input name="q" placeholder="Ngày hoặc ghi chú"/></label><button className="button primary">Lọc doanh thu</button>
      {canExport&&<a className="button" href={base+'&xuat=1'}>Xuất Excel</a>}
    </form></section>
    <section className="panel"><h2>Thống kê theo bộ lọc</h2><dl className="revenue-stats">
      <div><dt>Trung bình mỗi ngày đã ghi</dt><dd>{points.length?money(String((sum+BigInt(Math.floor(points.length/2)))/BigInt(points.length))):'Chưa cập nhật'}</dd></div>
      <div><dt>Ngày có doanh thu cao nhất</dt><dd>{highest?dateLabel(highest.date)+' · '+money(highest.total):'Chưa cập nhật'}</dd></div>
      <div><dt>Số ngày đã cập nhật</dt><dd>{points.length.toLocaleString('vi-VN')}</dd></div>
    </dl></section>
    {charts(points)}
    <section className="panel"><h2>Lịch sử doanh thu</h2>
      {loading?<p>Đang tải dữ liệu.</p>:rows.length===0?<p>Chưa cập nhật doanh thu trong phạm vi này.</p>:<div className="table-scroll"><table className="revenue-table">
        <thead><tr><th>STT</th><th>Ngày</th><th>Doanh thu thực tế</th><th>Ghi chú</th><th>Người cập nhật</th><th>Thao tác</th></tr></thead>
        <tbody>{rows.map((row,i)=><tr key={row.id}><td>{(page-1)*100+i+1}</td><td>{dateLabel(row.entry_date!)}</td><td>{money(totalOf(row))}</td>
          <td>{row.note??'—'}</td><td>{row.updated_by??'Chưa xác định'}</td><td><div className="actions">
            {canWrite&&<button className="button" onClick={()=>{setForm({date:row.entry_date!,amount:totalOf(row),note:row.note??'',prior:row});window.scrollTo(0,0);}}>Sửa</button>}
            <button className="button" onClick={async()=>{try{setHistory(await response<Audit[]>(await fetch(api+'&lich-su='+row.id)));}catch(e){setIssue((e as Error).message);}}}>Lịch sử</button>
          </div></td></tr>)}</tbody>
        <tfoot><tr><th colSpan={2}>Tổng theo bộ lọc</th><td>{money(rows[0].filtered_total)}</td><td colSpan={3}/></tr></tfoot>
      </table></div>}
      <div className="actions">{page>1&&<button className="button" onClick={()=>changePage(page-1)}>Trang trước</button>}
        {Number(rows[0]?.total_rows)>page*100&&<button className="button" onClick={()=>changePage(page+1)}>Trang sau</button>}</div>
    </section>
    {history&&<section className="panel"><h2>Lịch sử chỉnh sửa</h2><button className="button" onClick={()=>setHistory(undefined)}>Đóng lịch sử</button>
      {history.length?<ul>{history.map(item=><li key={item.id}>{item.display_name} · {new Date(item.changed_at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}
        <p>{item.before_data?money(totalOf(item.before_data))+' → ':''}{money(totalOf(item.after_data))} · {item.after_data.note??'Không có ghi chú'}</p></li>)}</ul>:<p>Chưa có lịch sử chỉnh sửa.</p>}</section>}
    <section className="panel"><h2>Đối soát doanh thu</h2>
      {conflicts.length?conflicts.map(r=><article key={r.ref} className="revenue-conflict">
        <h3>{r.ref} · {dateLabel(r.from)} – {dateLabel(r.to)}</h3>
        <dl><div><dt>Doanh thu đã chốt theo kỳ</dt><dd>{money(r.amount)}</dd></div>
          <div><dt>Doanh thu theo ngày cùng kỳ</dt><dd>{show(r.daily)}</dd></div>
          <div><dt>Chênh lệch</dt><dd className="finance-loss">{money(String(BigInt(r.daily!)-BigInt(r.amount)))}</dd></div></dl>
        <p>{r.resolution==='period'?'Nguồn tính lợi nhuận kỳ là doanh thu đã chốt.':r.resolution==='daily'?'Nguồn tính lợi nhuận kỳ là doanh thu theo ngày.':'Chênh lệch cần đối soát.'}</p>
      </article>):<p>Chưa có chênh lệch cần đối soát.</p>}
    </section>
  </div>;
}
