'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type { FinanceRow } from '../../server/finance';
import { money } from '../format';

const api = '/api/tai-chinh';
const day = (value: string|null) => value?.split('-').reverse().join('/')??'Chưa xác định';
const displayMoney=(value:string|null)=>value===null?'Chưa xác định':money(value);
const kindLabel = (kind: string) => kind === 'investment' ? 'Đầu tư ban đầu' : 'Hoạt động';
type Row = FinanceRow & {total_rows: string; filtered_total: string};
type Audit = {id:string; display_name:string; changed_at:string; before_data:FinanceRow|null; after_data:FinanceRow};

export function FinancePanel({ canWrite,canExport,owner }: { canWrite:boolean; canExport:boolean; owner:boolean }) {
  const [rows,setRows] = useState<Row[]>([]);
  const [filter,setFilter] = useState('');

  const [page,setPage] = useState(1);
  const [edited,setEdited] = useState<Row>();
  const [creating,setCreating] = useState(false);
  const [expenseCards,setExpenseCards]=useState<Record<string,string|null>|null>(null);
  const [history,setHistory] = useState<Audit[]>();
  const [status,setStatus] = useState('');
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [revision,setRevision] = useState(0);
  const [group,setGroup] = useState('payer');
  const [breakdown,setBreakdown] = useState<{label:string;total:string}[]>([]);
  const query = new URLSearchParams(filter);
  query.set('so', 'chi-phi');
  const base = api + '?' + query;
  const list = base + '&trang=' + page;
  useEffect(()=>{

    const controller=new AbortController();
    fetch(api+'?op=expense-overview',{signal:controller.signal}).then(async r=>{
      if(!r.ok)throw new Error((await r.json()).message);
      setExpenseCards(await r.json());
    }).catch(e=>{if(!controller.signal.aborted)setStatus(e.message);});
    return ()=>controller.abort();
  },[revision]);
  useEffect(() => {
    const controller = new AbortController();
    fetch(list,{signal:controller.signal}).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.message);
      if (!controller.signal.aborted) setRows(data);
    }).catch(error => {
      if (!controller.signal.aborted) {setRows([]);setStatus(error.message);}
    }).finally(() => {if (!controller.signal.aborted) setLoading(false);});
    return () => controller.abort();
  },[list,revision]);

  useEffect(() => {

    const controller=new AbortController();
    fetch(base+'&tong-hop='+group,{signal:controller.signal}).then(async response=>{
      if(!response.ok) throw new Error((await response.json()).message);
      const data=await response.json();
      if(!controller.signal.aborted) setBreakdown(data);
    }).catch(error=>{if(!controller.signal.aborted){setBreakdown([]);setStatus(error.message);}});
    return ()=>controller.abort();
  },[base,group,revision]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    setStatus('');
    try {
      const result = await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...data,kind:data.kind,id:edited?.id,version:edited?.version})});
      const payload = await result.json();
      if (!result.ok) throw new Error(payload.message);
      setStatus('Đã lưu bản ghi.');
      form.reset();
      setEdited(undefined);
      setHistory(undefined);
      setLoading(true);
      setRevision(n=>n+1);
    } catch(error) {
      setStatus(error instanceof Error ? error.message : 'Không thể lưu bản ghi.');
    } finally {setBusy(false);}
  }

  async function viewHistory(id: string) {
    try {
      const response = await fetch(base+'&lich-su='+id);
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setHistory(result);
    } catch(error) {
      setStatus(error instanceof Error ? error.message : 'Không thể xem lịch sử.');
    }
  }
  async function voidRow(row:Row) {
    const reason=window.prompt('Lý do hủy hiệu lực khoản chi:')?.trim();
    if(!reason)return;
    const r=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({op:'void-expense',id:row.id,version:row.version,reason})});
    const data=await r.json();
    setStatus(data.message);
    if(r.ok){setEdited(undefined);setRevision(v=>v+1);void viewHistory(row.id);}
  }

  function applyFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values=new URLSearchParams();
    for(const [key,value] of new FormData(event.currentTarget)) if(typeof value === 'string' && value) values.set(key,value);
    setStatus('');
    if(values.toString()!==filter || page!==1) setLoading(true);
    setFilter(values.toString());
    setPage(1);
  }

  const total = rows[0]?.filtered_total ?? null;
  return <>

    {expenseCards&&<div className="dashboard-grid">
      {[['total','Tổng chi phí'],['investment','Chi phí đầu tư ban đầu'],['operating','Chi phí vận hành'],
        ['owner','Kiệt đã chi'],['father','Ba đã chi'],['quynh','Quỳnh đã chi'],['count','Số khoản chi']].map(([key,title])=>
        <article key={key} className="panel dashboard-card"><h2>{title}</h2>
          <strong>{key==='count'?expenseCards[key]:displayMoney(expenseCards[key])}</strong></article>)}
    </div>}
    {canWrite&&<div className="actions history"><button className="button primary" onClick={()=>{setEdited(undefined);setCreating(v=>!v);}}>
      {creating?'Đóng biểu mẫu':'+ Thêm khoản chi'}</button></div>}
    {canWrite && (creating||edited) && <section className="panel history">
      <h2>{edited ? 'Chỉnh sửa bản ghi' : 'Ghi nhận chi phí'}</h2>
      <form key={edited?.id ?? 'new'} onSubmit={save} className="stack">
        <label>Ngày phát sinh <input name="date" type="date" defaultValue={edited?.entry_date??undefined}/></label>
        <label>Loại <select name="kind" defaultValue={edited?.kind??'investment'}><option value="investment">Đầu tư ban đầu</option><option value="operating">Hoạt động</option></select></label>
        <label>Hạng mục <input name="category" maxLength={100} required defaultValue={edited?.category??''}/></label>
        <label>Nội dung <input name="description" maxLength={500} required defaultValue={edited?.description??''}/></label>
        <label>Người chi <input name="payer" maxLength={100} required defaultValue={edited?.payer??''}/></label>
        <label>Số tiền (VNĐ) <input name="amount" inputMode="numeric" pattern="[0-9]+" required defaultValue={edited?.amount??''}/></label>
        <label>Ghi chú <input name="note" maxLength={500} defaultValue={edited?.note??''}/></label>

        <div><button className="button primary" disabled={busy}>Lưu bản ghi</button>
          {edited && <button type="button" className="button" onClick={()=>setEdited(undefined)}>Hủy chỉnh sửa</button>}</div>
      </form>
    </section>}
    {status && <p className="notice" role="status">{status}</p>}
    <section className="panel history">
      <form onSubmit={applyFilter} className="product-search">
        <label>Từ ngày <input name="tu" type="date"/></label>
        <label>Đến ngày <input name="den" type="date"/></label>
        <label>Loại chi phí <select name="loai"><option value="">Tất cả</option><option value="investment">Đầu tư ban đầu</option><option value="operating">Hoạt động</option></select></label>
        <label>Tìm kiếm <input name="q" /></label>
        <label>Người chi <input name="nguoi" placeholder="Tên người chi" /></label>
        <label><input type="checkbox" name="chua-ngay" value="1"/> Chỉ xem khoản chưa xác định ngày</label>

        <button className="button">Lọc</button>
        {canExport && <a className="button" href={base+'&xuat=1'}>Xuất Excel</a>}
      </form>
      <h2>Tổng theo bộ lọc · {loading ? 'Đang tải' : total===null?'Chưa xác định':money(total)}</h2>
      {!loading && rows.length===0 && <p>Chưa có bản ghi trong khoảng đã lọc.</p>}
      {rows.length>0 && <div className="table-scroll"><table>
        <thead><tr><th>STT</th><th>Ngày</th><th>Loại</th><th>Hạng mục</th><th>Nội dung</th><th>Người chi</th><th>Số tiền</th><th>Ghi chú</th><th>Thao tác</th></tr></thead>
        <tbody>{rows.map((row,i)=><tr key={row.id}><td>{(page-1)*100+i+1}</td><td>{day(row.entry_date)}</td><td>{kindLabel(row.kind)}</td><td>{row.category}</td><td>{row.description}</td><td>{row.payer}</td><td>{money(row.amount)}</td><td>{row.note??'—'}</td>
          <td>{canWrite && <button className="button" onClick={()=>setEdited(row)}>Sửa</button>}
            <button className="button" onClick={()=>void viewHistory(row.id)}>Lịch sử</button>
            {owner&&<button className="button secondary" onClick={()=>void voidRow(row)}>Hủy hiệu lực</button>}</td>
        </tr>)}</tbody>
      </table></div>}
      {page>1 && <button className="button" onClick={()=>{setLoading(true);setPage(page-1);}}>Trang trước</button>}
      {Number(rows[0]?.total_rows)>page*100 && <button className="button" onClick={()=>{setLoading(true);setPage(page+1);}}>Trang sau</button>}
    </section>
    <section className="panel history"><h2>Tổng hợp chi phí theo bộ lọc</h2>
      <label>Nhóm theo <select value={group} onChange={event=>setGroup(event.target.value)}>
        <option value="payer">Người chi</option><option value="category">Hạng mục</option><option value="kind">Loại chi phí</option>
      </select></label>
      {breakdown.length ? <dl>{breakdown.map(item=><div key={item.label}>
        <dt>{group==='kind'?kindLabel(item.label):item.label}</dt><dd>{money(item.total)}</dd>
      </div>)}</dl> : <p>Chưa có dữ liệu tổng hợp.</p>}
    </section>
    {history && <section className="panel history"><h2>Lịch sử chỉnh sửa</h2><button className="button" onClick={()=>setHistory(undefined)}>Đóng lịch sử</button>
      <ul>{history.map(item=><li key={item.id}>{item.display_name} · {new Date(item.changed_at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}
        <p>{item.before_data?'Trước: '+describe(item.before_data)+' → ':''}{describe(item.after_data)}</p></li>)}</ul>
    </section>}
  </>;
}

function describe(row:FinanceRow) {
  return [day(row.entry_date),kindLabel(row.kind),row.category,row.description,row.payer,money(row.amount)].join(' · ');
}
