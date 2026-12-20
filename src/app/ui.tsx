'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useActionState, useState, useRef, useEffect } from 'react';
import { LayoutDashboard, Boxes, Wallet, Tag, ChartNoAxesCombined, ReceiptText, Settings, Menu } from 'lucide-react';
import { loginAction, productAction } from './actions';

const menu = [
  { url: '/', label: 'Tổng quan', Icon: LayoutDashboard },
  { url: '/pos', label: 'Bán hàng POS', Icon: ReceiptText },
  { url: '/hang-ton', label: 'Hàng tồn & đã bán', Icon: Boxes },
  { url: '/chi-phi', label: 'Quản lý chi phí', Icon: Wallet },
  { url: '/san-pham', label: 'Thông tin sản phẩm', Icon: Tag },
  { url: '/loi-nhuan', label: 'Tính lợi nhuận', Icon: ChartNoAxesCombined },
  { url: '/doanh-thu', label: 'Doanh thu hằng ngày', Icon: ReceiptText },
  { url: '/cai-dat', label: 'Cài đặt hệ thống', Icon: Settings },
];

export function Navigation({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  const links = <nav aria-label={mobile ? 'Điều hướng điện thoại' : 'Điều hướng chính'}>
    {menu.map(({ url, label, Icon }) => {
      const current = url === '/' ? pathname === url : pathname.startsWith(url);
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


const posOrigin='https://th-i-trang-kim-loan.onrender.com';
export function PosDesk({products,today}:{products:ProductRow[];today:string}) {
  const frame=useRef<HTMLIFrameElement>(null);
  const popup=useRef<Window|null>(null);
  const [separate,setSeparate]=useState(false);
  const [day,setDay]=useState(today);
  const [request,setRequest]=useState('');
  const [notice,setNotice]=useState('');
  const [report,setReport]=useState<(ReturnType<typeof daily> & ReturnType<typeof reconcile>)|null>(null);
  useEffect(()=>{
    if(!request) return;
    const source=separate ? popup.current : frame.current?.contentWindow;
    if(!source || source.closed){setRequest('');setNotice('Hãy mở lại quầy riêng hoặc chọn quầy trong trang.');return;}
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
    const timer=setTimeout(()=>{setRequest('');setNotice('POS chưa phản hồi. Hãy đăng nhập trong khung quầy rồi thử lại.');},18000);
    source.postMessage({type:'kl-pos-read',day,requestId:request},posOrigin);
    return ()=>{clearTimeout(timer);window.removeEventListener('message',receive);};
  },[request,day,products,separate]);
  return <>
    <div className="page-title"><h1>Bán hàng POS</h1><button className="button secondary" onClick={()=>{
      if(!popup.current || popup.current.closed) popup.current=window.open(posOrigin,'_blank');
      if(popup.current){popup.current.focus();setSeparate(true);setNotice('');setReport(null);setRequest('');}
      else setNotice('Trình duyệt đã chặn cửa sổ POS. Hãy cho phép mở cửa sổ cho ERP.');
    }}>Mở quầy riêng</button></div>
    <p className="muted">Đăng nhập trong khung dưới. Nếu đăng nhập không thành công, chọn Mở quầy riêng và giữ cửa sổ đó khi lấy số liệu. Khi dùng máy chung, hãy đăng xuất POS trước khi rời ERP.</p>
    <iframe title="Quầy bán hàng Kim Loan" referrerPolicy="no-referrer" ref={frame} src={posOrigin} style={{width:'100%',height:'80vh',border:0,borderRadius:14}}/>
    <section className="panel">
    <h2>Đối chiếu hóa đơn POS</h2>
    <p>Số đã bán theo kiểm kê = tổng số đã nhập − số còn thực tế. <Link href="/hang-ton">Mở Hàng tồn &amp; đã bán</Link></p>
    <p>ERP không tự trừ kho hoặc ghi doanh thu từ POS. Đơn đổi chỉ tính tiền chênh lệch. Đơn hủy và hoàn không tính vào số bán.</p>
    <form className="actions" onSubmit={e=>{e.preventDefault();setReport(null);setNotice('Đang lấy số liệu…');setRequest(crypto.randomUUID());}}>
      <label>Nguồn <select value={separate?"popup":"frame"} onChange={e=>{setSeparate(e.target.value==="popup");setReport(null);setRequest("");setNotice("");}}><option value="frame">Quầy trong trang</option><option value="popup">Quầy riêng</option></select></label><label>Ngày bán <input required type="date" value={day} onChange={e=>{setDay(e.target.value);setReport(null);setNotice('');setRequest('');}}/></label>
      <button disabled={!!request} className="button primary">Lấy số liệu POS</button>
    </form>
    <p role="status">{notice}</p>
    {report && <>
      <h3>{report.rows.length} hóa đơn · {report.total.toLocaleString('vi-VN')} ₫</h3>
      <details><summary>Chi tiết hóa đơn</summary>{report.rows.map(r=><p key={r.id}>{r.code} · {r.label} · {r.net.toLocaleString('vi-VN')} ₫</p>)}</details>
      {report.exceptions.length>0 && <p role="alert">Bảng thiếu chi tiết hàng của đơn {report.exceptions.join(', ')}.</p>}
      <div style={{overflowX:'auto'}}><table><thead><tr>{['Mã','Sản phẩm','Cỡ','Đơn vị','Giao','Nhận lại','Bán ròng POS','Danh mục ERP'].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{report.items.map(r=><tr key={r.key}><td>{r.sku}</td><td>{r.name}</td><td>{r.size}</td><td>{r.unit}</td><td>{r.out}</td><td>{r.returned}</td><td>{r.out-r.returned}</td><td>{r.state}</td></tr>)}</tbody></table></div>
    </>}
    </section>
  </>;
}