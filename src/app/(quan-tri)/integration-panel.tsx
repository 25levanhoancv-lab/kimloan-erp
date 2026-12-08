'use client';
import { useState } from 'react';

type Row={externalId:string;sourceRef:string;status:string;message:string};
type Batch={id:string;external_batch:string;kind:string;status:string;channel:string};
type Detail={id:string;status:string;kind:string;applyEnabled:boolean;preview:{rows:Row[];ready:number;duplicates:number;held:number;errors:number;token:string;totals:{quantity:string|null;amount:string|null}};
  payload:{records:{externalId:string;data:Record<string,unknown>}[]}; audit:{action:string;channel:string;event_at:string}[]};
const labels:Record<string,string>={ products:'Danh mục và giá',receipt:'Nhập hàng',sale_day:'Bán theo ngày',sale_period:'Bán theo kỳ',count:'Kiểm kê',opening:'Tồn đầu',stock_reference:'Đối soát tồn',price_history:'Lịch sử giá',expense:'Chi phí',revenue:'Doanh thu',profit_reference:'Đối soát lợi nhuận',ready:'Sẵn sàng',duplicate:'Đã nhập',hold:'Chờ xử lý',error:'Lỗi',stage:'Tiếp nhận',preview:'Xem trước',apply:'Xác nhận',draft:'Bản nháp',applied:'Đã xử lý'};
async function api<T>(payload?:object,id?:string):Promise<T>{
  const res=await fetch('/api/tich-hop'+(id?'?id='+encodeURIComponent(id):''),payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{cache:'no-store'});
  const data=await res.json();
  if(!res.ok) throw new Error(data.message);
  return data;
}
const format=new Intl.NumberFormat('vi-VN');
function price(value:unknown){
  return typeof value==='string'&&/^[0-9]+$/.test(value) ? format.format(BigInt(value))+' ₫' : 'Chưa xác định';
}

export function IntegrationPanel(){
  const [file,setFile]=useState<File|null>(null);
  const [list,setList]=useState<Batch[]>([]);
  const [loaded,setLoaded]=useState(false);
  const [detail,setDetail]=useState<Detail|null>(null);
  const [error,setError]=useState('');
  const [note,setNote]=useState('');
  const [pending,setPending]=useState(false);
  const products=detail?.kind==='products' ? new Map(detail.payload.records.map(row=>[row.externalId,row.data])) : null;

  async function run(action:()=>Promise<void>){
    setPending(true);setError('');setNote('');
    try{await action();}catch(issue){setError((issue as Error).message);}finally{setPending(false);}
  }
  async function load(){
    setList((await api<{items:Batch[]}>()).items);setLoaded(true);
  }
  async function show(id:string){setDetail(await api<Detail>(undefined,id));}
  return <section className="panel form-stack stock-detail">
    <h2>Tiếp nhận dữ liệu từ ChatGPT</h2>
    <p className="muted">Lô JSON và lô MCP đều được giữ ở dạng bản nháp để đối chiếu trước khi xác nhận.</p>
    <label>Gói JSON đã chuẩn hóa<input type="file" accept=".json,application/json" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
    <div className="actions">
      <button className="button primary" disabled={!file||pending} onClick={()=>void run(async()=>{
        if(!file) return;
        if(file.size>512*1024) throw new Error('Tệp JSON vượt 512 KB.');
        const result=await api<{id:string}>({op:'stage',batch:JSON.parse(await file.text())});
        await load(); await show(result.id); setNote('Đã tiếp nhận bản nháp.');
      })}>Xem trước gói JSON</button>
      <button className="button secondary" disabled={pending} onClick={()=>void run(load)}>Xem lô đã nhận</button>
    </div>
    {loaded&&list.length===0&&<p className="muted">Chưa có lô dữ liệu.</p>}
    {list.length>0&&<div className="table-scroll"><table><thead><tr><th>Mã lô</th><th>Loại</th><th>Kênh</th><th>Trạng thái</th></tr></thead>
      <tbody>{list.map(row=><tr key={row.id}><td><button type="button" className="stock-link" disabled={pending} onClick={()=>void run(()=>show(row.id))}>{row.external_batch}</button></td><td>{labels[row.kind]}</td><td>{row.channel.toUpperCase()}</td><td>{labels[row.status]}</td></tr>)}</tbody></table></div>}
    {detail&&<section className="form-stack">
      <h3>{labels[detail.kind]} · lô {detail.id}</h3>
      {!detail.applyEnabled&&<p className="notice">Cơ sở dữ liệu kinh doanh đang ở chế độ xem trước.</p>}
      <p>{detail.preview.ready} sẵn sàng · {detail.preview.duplicates} đã nhập · {detail.preview.held} chờ xử lý · {detail.preview.errors} lỗi</p>
      {(detail.preview.totals.quantity!=null||detail.preview.totals.amount!=null)&&<p>Tổng lượng: {detail.preview.totals.quantity??'Chưa xác định'} · Tổng tiền (VNĐ): {detail.preview.totals.amount??'Chưa xác định'}</p>}
      <div className="table-scroll"><table><thead><tr>{products ? <><th>Mã hàng</th><th>Sản phẩm</th><th>Đơn vị</th><th>Giá nhập</th><th>Giá bán</th></> : <th>Mã nguồn</th>}
        <th>Tham chiếu</th><th>Kết quả</th><th>Lý do</th></tr></thead>
      <tbody>{detail.preview.rows.map(row=>{
        const item=products?.get(row.externalId);
        return <tr key={row.externalId}>{products ? <>
          <td>{String(item?.sku??'—')}</td><td>{String(item?.name??'—')}</td><td>{String(item?.unit??'—')}</td>
          <td>{price(item?.purchasePrice)}</td><td>{price(item?.retailPrice)}</td>
        </> : <td>{row.externalId}</td>}<td>{row.sourceRef}</td><td>{labels[row.status]}</td><td>{row.message}</td></tr>;
      })}</tbody></table></div>
      <details><summary>Dữ liệu nguồn đã chuẩn hóa</summary><pre className="sync-data">{JSON.stringify(detail.payload.records,null,2)}</pre></details>
      <details><summary>Nhật ký</summary><ul>{detail.audit.map((item,index)=><li key={index}>{labels[item.action]} · {item.channel.toUpperCase()} · {new Date(item.event_at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</li>)}</ul></details>
      {detail.status==='draft'&&<div className="actions">
        <button className="button secondary" disabled={pending} onClick={()=>void run(async()=>{await api({op:'refresh',id:detail.id});await show(detail.id);})}>Làm mới đối soát</button>
        {detail.applyEnabled&&!detail.preview.errors&&!detail.preview.held&&<button className="button primary" disabled={pending} onClick={()=>{if(window.confirm('Xác nhận xử lý lô '+detail.id+' vào cơ sở dữ liệu đang mở?'))void run(async()=>{
          await api({op:'apply',id:detail.id,token:detail.preview.token});await show(detail.id);await load();setNote('Đã xử lý lô.');
        });}}>Xác nhận lô</button>}
      </div>}
    </section>}
    {error&&<p className="notice error" role="alert">{error}</p>}
    {note&&<p className="notice" role="status">{note}</p>}
  </section>;
}
