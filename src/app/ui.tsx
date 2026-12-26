'use client';

import {createPortal} from 'react-dom';
import {Maximize,Minimize,Scale,X} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useActionState, useState, useRef, useEffect } from 'react';
import { Boxes, Wallet, Tag, ChartNoAxesCombined, ReceiptText, Settings, Menu } from 'lucide-react';
import { loginAction, productAction } from './actions';

const menu = [
  { url: '/bao-cao', label: 'Báo cáo tổng', Icon: ChartNoAxesCombined },
  { url: '/pos', label: 'Bán hàng POS', Icon: ReceiptText },
  { url: '/hang-ton', label: 'Hàng tồn & đã bán', Icon: Boxes },
  { url: '/chi-phi', label: 'Quản lý chi phí', Icon: Wallet },
  { url: '/san-pham', label: 'Thông tin sản phẩm', Icon: Tag },
  { url: '/doanh-thu', label: 'Doanh thu hằng ngày', Icon: ReceiptText },
  { url: '/cai-dat', label: 'Cài đặt hệ thống', Icon: Settings },
];

export function Navigation({ mobile = false, reports = false, staff = false }: { mobile?: boolean; reports?: boolean; staff?: boolean }) {
  const pathname = usePathname();
  const links = <nav aria-label={mobile ? 'Điều hướng điện thoại' : 'Điều hướng chính'}>
    {menu.filter(({url})=>staff?url==='/pos':url!=='/bao-cao'||reports).map(({ url, label, Icon }) => {
      const current = pathname.startsWith(url);
      return <Link key={url} href={url} aria-current={current ? 'page' : undefined}><Icon size={19} aria-hidden="true"/>{label}</Link>;
    })}
  </nav>;
  return mobile ? <details className="mobile-nav" key={pathname}><summary aria-label="Mở điều hướng"><Menu size={22}/></summary>{links}</details> : links;
}

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, {});
  return <form action={action} className="form-stack">
    <label>Tên đăng nhập<input name="username" autoComplete="username" required maxLength={64} placeholder="Nhập tên đăng nhập"/></label>
    <label>Mật khẩu<input name="password" type="password" autoComplete="current-password" required maxLength={128} placeholder="Nhập mật khẩu"/></label>
    {state.message && <p className="notice error" role="alert">{state.message}</p>}
    <button className="button primary" disabled={pending}>{pending ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
  </form>;
}

type Draft = { id: string; version: number; sku: string; name: string; unit: string; active: boolean; purchase_price: string | null; retail_price: string | null };
export function ProductForm({ product }: { product?: Draft }) {
  const [state, action, pending] = useActionState(productAction.bind(null, product?.id ?? null, product?.version ?? 0), {});
  const [draft, setDraft] = useState({
    sku: product?.sku ?? '',
    name: product?.name ?? '',
    unit: product?.unit ?? '',
    purchase_price: product?.purchase_price ?? '',
    retail_price: product?.retail_price ?? '',
    reason: '',
  });
  const [active, setActive] = useState(product?.active ?? true);
  function input(name: keyof typeof draft) {
    return {
      name,
      value: draft[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const value = event.currentTarget.value;
        setDraft(current => ({ ...current, [name]: value }));
      },
    };
  }
  return <form action={action} className="panel form-stack">
    <div className="form-grid">
      <label>Mã sản phẩm<input required {...input('sku')} maxLength={60}/></label>
      <label>Tên sản phẩm<input required {...input('name')} maxLength={160}/></label>
      <label>Đơn vị<input required {...input('unit')} maxLength={30}/></label>
      <label className="check"><input type="checkbox" name="active" checked={active} onChange={event => setActive(event.currentTarget.checked)}/> Đang sử dụng</label>
    </div>
    <h2>Bảng giá</h2>
    <p className="muted">Để trống giá chưa có. Nhập 0 nếu giá được xác nhận là 0 ₫.</p>
    <div className="form-grid">
      <label>Giá nhập (VNĐ)<input {...input('purchase_price')} inputMode="numeric" maxLength={19}/></label>
      <label>Giá bán (VNĐ)<input {...input('retail_price')} inputMode="numeric" maxLength={19}/></label>
    </div>
    {product && <label>Lý do chỉnh sửa<textarea required {...input('reason')} maxLength={300} rows={2}/></label>}
    {state.message && <p className="notice error" role="alert">{state.message}</p>}
    <div className="actions"><button className="button primary" disabled={pending}>{pending ? 'Đang lưu…' : 'Lưu sản phẩm'}</button>
      <Link className="button secondary" href={product ? '/san-pham/' + product.id : '/san-pham'}>Quay lại</Link></div>
  </form>;
}


type ProductRow={sku:string;name:string;unit:string;active:boolean};
type SaleItem={code:string;size:string;name:string;unit:string;qty:number};
type Summary=Omit<SaleItem,'qty'|'code'> & {key:string;sku:string;state:string;out:number;returned:number};
type Bill={id:string;short:string;date:string;status:string;total:number;exchange:boolean;exchangeFrom:boolean;exchangeDiff:number;items:SaleItem[];exchangeNew:SaleItem[];exchangeReturned:SaleItem[]};
function daily(history:Bill[], day:string) {
  if (!Array.isArray(history)) throw Error('history');
  const seen = new Set(), rows = [];
  let total = 0;
  for (const b of history) {
    if (typeof b.id !== 'string' || !b.id || seen.has(b.id) || typeof b.date !== 'string' || !Number.isFinite(Date.parse(b.date))) throw Error('bill');
    seen.add(b.id);
    if (new Date(b.date).toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}) !== day) continue;
    const status = b.status || '';
    if (!['','exchanged','cancel','refund'].includes(status)) throw Error('status');
    const net = status && status !== 'exchanged' ? 0 : b.exchangeFrom ? b.exchangeDiff : b.total;
    if (!Number.isSafeInteger(net) || !Number.isSafeInteger(total + net)) throw Error('amount');
    total += net;
    rows.push({id:b.id, code:String(b.short || b.id), net,
      label:status==='cancel'?'Đã hủy':status==='refund'?'Đã hoàn':status==='exchanged'?'Đã đổi':b.exchangeFrom?'Đơn thay thế':'Hoàn tất'});
  }
  return {rows,total};
}

// Preview only. Never turn an unrecognized exchange into another full sale.
function reconcile(history:Bill[], day:string, products:ProductRow[]) {
  const selected = new Set(daily(history, day).rows.map(r=>r.id));
  const catalog = new Map(products.map(p=>[p.sku,p]));
  const totals = new Map<string,Summary>();
  const exceptions = [];
  for (const bill of history) {
    if (!selected.has(bill.id) || ['cancel','refund'].includes(bill.status)) continue;
    const groups:[SaleItem[],number][] = bill.exchangeFrom
      ? [[bill.exchangeReturned,-1],[bill.exchangeNew,1]] : [[bill.items,1]];
    if ((!bill.exchangeFrom && bill.exchange) ||
        groups.some(([items])=>!Array.isArray(items) || items.some(x=>
          !x || typeof x.code!=='string' || !x.code.trim() ||
          !Number.isSafeInteger(x.qty) || x.qty<=0)) ||
        !groups.some(([items])=>items.length)) {
      exceptions.push(String(bill.short || bill.id));
      continue;
    }
    for (const [items,sign] of groups) for (const x of items) {
      const key = JSON.stringify([x.code,x.size??'',x.unit??'',x.name??'']);
      const product = catalog.get(x.code);
      const state = !product ? 'Thiếu mã ERP' : !product.active ? 'Ngừng bán' :
        product.unit!==x.unit ? 'Kiểm tra đơn vị' : product.name!==x.name ? 'Kiểm tra tên' : 'Khớp';
      const row = totals.get(key) || {key,sku:x.code,name:String(x.name??''),size:String(x.size??''),
        unit:String(x.unit??''),state,out:0,returned:0};
      if(sign===1) row.out+=x.qty;
      else row.returned+=x.qty;
      if(!Number.isSafeInteger(row.out+row.returned)) throw Error('quantity');
      totals.set(key,row);
    }
  }
  return {items:Array.from(totals.values()),exceptions};
}


const posOrigin='https://kimloan-erp.onrender.com';
export function PosDesk({products,today,staff=false}:{products:ProductRow[];today:string;staff?:boolean}) {
  const frame=useRef<HTMLIFrameElement>(null);
  const desk=useRef<HTMLDivElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const exchangeObserver=useRef<MutationObserver|null>(null);
  const [bar,setBar]=useState<HTMLElement|null>(null);
  const [wide,setWide]=useState(false);
  const [exchanging,setExchanging]=useState(false);
  const [loaded,setLoaded]=useState(false);
  useEffect(()=>{
    setBar(document.querySelector<HTMLElement>('.topbar .top-title'));
    function changed(){setWide(document.fullscreenElement===desk.current)}
    function escape(ev:KeyboardEvent){
      if(ev.key==='Escape'&&!document.fullscreenElement&&!dialog.current?.open)setWide(false);
    }
    document.addEventListener('fullscreenchange',changed);
    window.addEventListener('keydown',escape);
    return ()=>{document.removeEventListener('fullscreenchange',changed);window.removeEventListener('keydown',escape);exchangeObserver.current?.disconnect()};
  },[]);
  async function expand(){
    if(wide){
      if(document.fullscreenElement===desk.current && document.fullscreenElement)await document.exitFullscreen();
      setWide(false);return;
    }
    setWide(true);
    try {await desk.current?.requestFullscreen?.();} catch { /* Fit the viewport if OS fullscreen is unavailable. */ }
  }
  function fitDesk(){
    exchangeObserver.current?.disconnect();
    setExchanging(false);
    const doc=frame.current?.contentDocument;
    if(!doc)return;
    const nav=doc.querySelector('body > nav');
    if(!nav)return;
    const tabs=['sale','customers','history','settings','catalog','overview']
      .map(tab=>nav.querySelector(`button[data-tab="${tab}"]`));
    if(tabs.every(tab=>tab!==null))nav.prepend(...tabs);
    const history=nav.querySelector('button[data-tab="history"]');
    if(history)history.textContent='Lịch sử';
    const style=doc.createElement('style');
    style.textContent=`@media screen {
      body>header{display:none!important}
      body>nav,body>main{width:100%;max-width:none!important;box-sizing:border-box;margin:0}
      body>nav{position:sticky;top:0;z-index:12;align-items:center;background:#fff;border-bottom:1px solid #dce6df;border-radius:0;gap:4px;padding:8px 14px;box-shadow:0 2px 5px #14382206}
      body>nav button{font-size:14px;padding:10px 14px;min-height:38px;border-radius:8px}
      body>nav #syncStatus{margin-left:auto;color:#245f43;font-size:12px;font-weight:600;padding:6px 9px;border-radius:20px;background:#edf6ee}
      body>main{padding:14px;background:#f5f6f8}
      body>main .panel{min-width:0;padding:16px;border-radius:12px}
      body>main .layout{gap:14px}
      body>main .products{gap:9px}
      body>main h2{margin:6px 0 12px}
      body>main section{min-width:0}
      @media(max-width:950px){body>nav{padding:6px;gap:2px}body>nav button{font-size:13px;padding:8px}body>main{padding:8px}body>main .panel{padding:12px}}
      @media(max-width:650px){body>nav{position:static}body>nav button{flex:1 0 auto;min-height:36px}body>nav #syncStatus{margin:auto}}
    }`;
    doc.head.appendChild(style);
    const status=doc.getElementById('syncStatus');
    if(status)nav.appendChild(status);
    const updateExchange=()=>setExchanging(!!doc.querySelector('#exchangeDialog[open]'));
    const observer=new MutationObserver(updateExchange);
    observer.observe(doc.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
    exchangeObserver.current=observer;
    updateExchange();
    doc.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!document.fullscreenElement&&!doc.querySelector('dialog[open]'))setWide(false);
    });
    setLoaded(true);
  }
  const [day,setDay]=useState(today);
  const [request,setRequest]=useState('');
  const [notice,setNotice]=useState('');
  const [report,setReport]=useState<(ReturnType<typeof daily> & ReturnType<typeof reconcile>)|null>(null);
  useEffect(()=>{
    if(!request) return;
    const source=frame.current?.contentWindow;
    if(!source || source.closed){setRequest('');setNotice('Hãy đợi quầy tải xong và thử lại.');return;}
    function receive(e:MessageEvent) {
      if(e.origin!==posOrigin || e.source!==source || e.data?.type!=='kl-pos-result' ||
         e.data.requestId!==request || e.data.day!==day) return;
      setRequest('');
      try {
        const h=e.data.history;
        setReport({...daily(h,day),...reconcile(h,day,products)});
        setNotice('');
      } catch {setNotice('Không đọc được hóa đơn. Kiểm tra phiên POS và dữ liệu ngày đã chọn.');}
    }
    window.addEventListener('message',receive);
    const timer=setTimeout(()=>{setRequest('');setNotice('Quầy chưa phản hồi. Đợi quầy tải xong rồi lấy lại số liệu.');},18000);
    source.postMessage({type:'kl-pos-read',day,requestId:request},posOrigin);
    return ()=>{clearTimeout(timer);window.removeEventListener('message',receive);};
  },[request,day,products]);
  const controls=<div className="kl-controls">
    {!staff&&<button type="button" onClick={()=>dialog.current?.showModal()}><Scale size={17}/>Đối chiếu</button>}
    <button type="button" className="kl-expand" aria-pressed={wide} onClick={expand}>
      {wide?<Minimize size={17}/>:<Maximize size={17}/>} {wide?'Thu nhỏ':'Toàn màn hình'}
    </button>
  </div>;
  return <div ref={desk} className={'kl-desk'+(wide?' kl-wide':'')+(exchanging?' kl-exchanging':'')}>
    <style>{`
      .workspace:has(.kl-desk){height:100dvh;display:flex;flex-direction:column;min-width:0}
      .main:has(>.kl-desk){padding:0;margin:0;width:100%;max-width:none;flex:1;min-height:0}
      .shell:has(.kl-desk)>.sidebar{overflow-y:auto}
      .workspace:has(.kl-desk)>.topbar{padding:8px 16px;min-height:56px;flex:none}
      .workspace:has(.kl-desk) .top-title{flex:1;min-width:0}
      .workspace:has(.kl-desk) .mobile-nav nav{z-index:50;max-height:80dvh;overflow:auto}
      .kl-desk{width:100%;height:100%;min-height:0;display:flex;flex-direction:column;background:#f5f6f8}
      .kl-desk.kl-wide,.kl-desk.kl-exchanging,.kl-desk:fullscreen{position:fixed;inset:0;z-index:9999;width:100%;height:100dvh}
      .kl-desk.kl-exchanging>.kl-fullbar{display:none}
      .kl-desk iframe{display:block;border:0;width:100%;flex:1;min-height:0;background:white}
      .kl-controls,.kl-fullbar,.kl-controls button{display:flex;align-items:center;gap:8px}
      .kl-controls{margin-left:auto}
      .kl-fullbar{padding:6px 14px;background:white;border-bottom:1px solid #dce6df;flex:none}
      .kl-controls button,.kl-close{cursor:pointer;background:#fff;color:#145335;border:1px solid #d1e2d8;padding:8px 12px;min-height:36px;border-radius:8px;font:inherit;font-size:14px;font-weight:600;white-space:nowrap}
      .kl-controls button.kl-expand{background:#145335;color:white;border-color:#145335}
      .kl-controls button:hover,.kl-close:hover{filter:brightness(.94)}
      .kl-report{width:min(1060px,96vw);max-height:90dvh;overflow:auto;color:inherit;border:1px solid #dde6df;border-radius:16px;padding:22px;margin:auto}
      .kl-report::backdrop{background:#10231f66}
      .kl-close{float:right;display:flex;align-items:center;gap:5px}
      @media(max-width:1100px){.workspace:has(.kl-desk) .top-title>span{display:none}}
      @media(max-width:660px){.workspace:has(.kl-desk) .account>span,.kl-fullbar strong{display:none}
        .workspace:has(.kl-desk)>.topbar{padding:6px;gap:4px}
        .kl-controls{gap:4px}.kl-controls button{font-size:12px;padding:6px 8px;gap:4px}}
      @media(max-width:420px){.kl-controls button svg{display:none}.workspace:has(.kl-desk) .top-title{gap:4px}}
    `}</style>
    {!exchanging&&(bar&&!wide?createPortal(controls,bar):<div className="kl-fullbar"><strong>Kim Loan · Bán hàng POS</strong>{controls}</div>)}
    <iframe title="Quầy bán hàng Kim Loan" referrerPolicy="no-referrer" ref={frame} onLoad={fitDesk} src="/api/quay"/>
    <dialog className="kl-report" ref={dialog} aria-labelledby="kl-report-title">
    <button type="button" className="kl-close" onClick={()=>dialog.current?.close()}><X size={16}/>Đóng</button>
    <h2 id="kl-report-title">Đối chiếu hóa đơn POS</h2>
    <p>Số đã bán theo kiểm kê = tổng số đã nhập − số còn thực tế. <Link href="/hang-ton">Mở Hàng tồn &amp; đã bán</Link></p>
    <p>ERP không tự trừ kho hoặc ghi doanh thu từ POS. Đơn đổi chỉ tính tiền chênh lệch. Đơn hủy và hoàn không tính vào số bán.</p>
    <form className="actions" onSubmit={e=>{e.preventDefault();setReport(null);setNotice('Đang lấy số liệu…');setRequest(crypto.randomUUID());}}>
      <label>Ngày bán <input required type="date" value={day} onChange={e=>{setDay(e.target.value);setReport(null);setNotice('');setRequest('');}}/></label>
      <button disabled={!!request||!loaded} className="button primary">Lấy số liệu POS</button>
    </form>
    <p role="status">{notice}</p>
    {report && <>
      <h3>{report.rows.length} hóa đơn · {report.total.toLocaleString('vi-VN')} ₫</h3>
      <details><summary>Chi tiết hóa đơn</summary>{report.rows.map(r=><p key={r.id}>{r.code} · {r.label} · {r.net.toLocaleString('vi-VN')} ₫</p>)}</details>
      {report.exceptions.length>0 && <p role="alert">Bảng thiếu chi tiết hàng của đơn {report.exceptions.join(', ')}.</p>}
      <div style={{overflowX:'auto'}}><table><thead><tr>{['Mã','Sản phẩm','Cỡ','Đơn vị','Giao','Nhận lại','Bán ròng POS','Danh mục ERP'].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{report.items.map(r=><tr key={r.key}><td>{r.sku}</td><td>{r.name}</td><td>{r.size}</td><td>{r.unit}</td><td>{r.out}</td><td>{r.returned}</td><td>{r.out-r.returned}</td><td>{r.state}</td></tr>)}</tbody></table></div>
    </>}
    </dialog>
  </div>;
}
