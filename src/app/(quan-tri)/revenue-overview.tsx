'use client';
import {useEffect,useState} from 'react';
import {money} from '../format';

type Conflict={ref:string;from:string;to:string;amount:string;daily:string|null;resolution:'period'|'daily'|null};
type Snapshot={cards:Record<string,string|null>;series:{grouping:string;date:string;total:string}[];conflicts:Conflict[]};
const api='/api/tai-chinh?so=doanh-thu&op=revenue-dashboard';
const cards=[['today','Doanh thu hôm nay'],['month','Doanh thu tháng này'],['total','Tổng doanh thu ngày lũy kế'],
  ['cash','Tổng tiền mặt đã phân loại'],['transfer','Tổng chuyển khoản đã phân loại'],['unclassified','Doanh thu chưa phân loại']];
const show=(value:string|null)=>value===null?'Chưa xác định':money(value);
export function RevenueOverview({revision,canWrite}:{revision:number;canWrite:boolean}) {
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [issue,setIssue]=useState('');
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    fetch(api,{signal:controller.signal}).then(async r=>{
      if(!r.ok)throw new Error((await r.json()).message);
      setSnapshot(await r.json());
    }).catch(e=>{if(!controller.signal.aborted)setIssue(e.message);});
    return ()=>controller.abort();
  },[revision,refresh]);
  async function resolve(item:Conflict,choice:'daily'|'period') {
    const label=choice==='daily'?'doanh thu từng ngày':'tổng kỳ đã chốt';
    if(!window.confirm('Xác nhận dùng '+label+' làm nguồn doanh thu chính thức cho kỳ này?'))return;
    const res=await fetch('/api/tai-chinh',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({op:'resolve-revenue',ref:item.ref,choice,daily:item.daily,amount:item.amount})});
    if(!res.ok){setIssue((await res.json()).message);return;}
    setIssue('');setRefresh(v=>v+1);
  }
  return <>
    {issue&&<p className="notice error" role="alert">{issue}</p>}
    {snapshot&&<>
      <div className="dashboard-grid">{cards.map(([key,title])=><article className="panel dashboard-card" key={key}>
        <h2>{title}</h2><strong>{show(snapshot.cards[key])}</strong></article>)}</div>
      {snapshot.conflicts.filter(r=>r.daily!==null&&r.daily!==r.amount).map(r=><section key={r.ref} className="panel history">
        <h2>Chênh lệch doanh thu · {r.ref}</h2>
        <p>Tổng kỳ đã chốt {show(r.amount)} · Tổng theo ngày {show(r.daily)} · Chênh lệch {show(String(BigInt(r.daily!)-BigInt(r.amount)))}</p>
        <p>{r.resolution==='daily'?'Đã chọn nguồn từng ngày':r.resolution==='period'?'Đã chọn nguồn tổng kỳ':'Chờ Kiệt đối soát. Lợi nhuận lũy kế chưa xác định.'}</p>
        {canWrite&&<div className="actions"><button className="button secondary" onClick={()=>void resolve(r,'period')}>Xác nhận tổng kỳ</button>
          <button className="button secondary" onClick={()=>void resolve(r,'daily')}>Xác nhận số từng ngày</button></div>}
      </section>)}
      {(['day','month'] as const).map(group=>{
        const values=snapshot.series.filter(x=>x.grouping===group);
        const max=Math.max(1,...values.map(x=>Number(x.total)));
        return <details key={group} className="panel history"><summary>Biểu đồ doanh thu theo {group==='day'?'ngày':'tháng'}</summary>
          {values.length?values.map(x=><p key={x.date}>{x.date.split('-').reverse().join('/')} · {show(x.total)}
            <meter className="daily-meter" min={0} max={max} value={Number(x.total)}/></p>):<p>Chưa có dữ liệu.</p>}
        </details>;
      })}
    </>}
  </>;
}
