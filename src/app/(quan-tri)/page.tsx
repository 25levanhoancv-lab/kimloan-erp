import Link from 'next/link';
import { ArrowUpRight, Boxes, ListChecks, Tag } from 'lucide-react';
import { requireUser } from '../../server/auth';
import { listProducts } from '../../server/products';
import { inventory } from '../../server/stock-read';
import { transaction } from '../../server/stock-ledger';
import { dashboardMetrics } from '../../server/dashboard';
import { money } from '../format';
import { stockTotal } from '../../lib/stock-total';
import { profitReport } from '../../server/profit-report';
import { periods } from '../../server/stock-period';
import { listDocuments } from '../../server/stock-read';

export default async function Dashboard({searchParams}:{searchParams:Promise<{tu?:string;den?:string;ky?:string;phamvi?:string}>}) {
  const account = await requireUser();
  const result = account.role === 'owner' ? await listProducts('', 1) : null;
  const metrics = account.role === 'owner' ? await dashboardMetrics() : null;
  const stock = metrics ? await transaction(client=>inventory(client,()=>true,'',1)) : null;
  const {tu,den,ky,phamvi}=await searchParams;
  const valid=(day?:string)=>!day||/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day)&&new Date(day+'T00:00Z').toJSON()?.slice(0,10)===day;
  const filterValid=valid(tu)&&valid(den)&&(!tu||!den||tu<=den);
  const history=metrics?await transaction(async client=>({checks:(await periods(client,account)).slice(0,5),
    receipts:(await listDocuments(client,()=>true,'receipts',{search:'',from:null,to:null,page:1})).items.slice(0,5)})):null;
  const profit=metrics?await profitReport(filterValid?tu:undefined,filterValid?den:undefined,ky,!ky&&!tu&&!den&&phamvi!=='all'):null;
  const profitScope=new URLSearchParams(profit?.period?{ky:profit.period}:tu||den?{tu:tu??'',den:den??''}:{phamvi:'all'});
  const total = stock ? stockTotal(stock.summary,stock.total) : null;
  const peak = metrics?.series.reduce((max,day)=>Math.max(max,Number(day.revenue??0),Number(day.expense??0)),1) ?? 1;
  const business = process.env.KIMLOAN_DB_NAME === 'kimloan_business_tuy_loan';
  return <>
    <div className="page-title"><div><p className="eyebrow">CHI NHÁNH TÚY LOAN</p><h1>Tổng quan</h1><p className="muted">Theo dõi tình trạng các phân hệ của KIM LOAN ERP.</p></div>
      {result && <Link className="button primary" href="/san-pham">Mở danh mục <ArrowUpRight size={17}/></Link>}</div>
    <p className="notice">{business?"Dữ liệu kinh doanh cục bộ":"Môi trường kiểm thử cục bộ · Dữ liệu giả lập"}</p>
    <div className="dashboard-grid">
      {result && <Link className="panel dashboard-card" href="/san-pham"><span className="feature-icon"><Tag size={21}/></span><h2>Sản phẩm</h2><strong>{new Intl.NumberFormat('vi-VN').format(result.total)}</strong><span className="muted">Mã trong danh mục</span></Link>}
      <Link className="panel dashboard-card" href="/hang-ton"><span className="feature-icon"><Boxes size={21}/></span><h2>Hàng tồn & đã bán</h2><span className="muted">Tồn kho, nhập hàng, ghi bán và kiểm kê</span></Link>
      <Link className="panel dashboard-card" href="/cai-dat"><span className="feature-icon"><ListChecks size={21}/></span><h2>Quyền truy cập</h2><span className="muted">Xem vai trò hiện tại</span></Link>
    </div>
    {metrics && <>
      {profit&&<section className="panel history"><form className="product-search">
        <label>Kỳ kiểm kê <select name="ky" defaultValue={profit.period??''}><option value="">Theo khoảng ngày hoặc lũy kế</option>
          {profit.options.map(o=><option key={o.id} value={o.id.slice(6)}>{o.title}</option>)}</select></label>
        <label>Từ ngày <input name="tu" type="date" defaultValue={tu}/></label>
        <label>Đến ngày <input name="den" type="date" defaultValue={den}/></label>
        <input type="hidden" name="phamvi" value="all"/>
        <button className="button secondary">Lọc chỉ số tài chính</button><Link href="/?phamvi=all" className="button">Lũy kế toàn bộ</Link>
      </form><p className="muted">{profit.scopeLabel} · Kho và mã bán chạy hiển thị lũy kế.</p></section>}
      <section className="dashboard-grid history" aria-label="Chỉ số kinh doanh">
        {[
          ['Doanh thu thực tế',profit?.revenue??null,true],['Doanh thu lý thuyết',profit?.sale??null,true],
          ['Lợi nhuận gộp thực tế',profit?.actual??null,true],['Khuyến mãi và mất hàng',profit?.gap??null,true],
          ['Chi phí đã ghi dùng đối chiếu',profit?.comparisonExpenses??null,true],
          ['Lợi nhuận còn lại sau chi phí đã ghi',profit?.remaining??null,true],
          ['Lợi nhuận ròng',profit?.net??null,true],['Số lượng nhập',metrics.totals.received,false],
          ['Số lượng bán',metrics.totals.sold,false],
          [stock?.summary.unknownValueCount?'Tổng giá trị tồn đã xác định':'Tổng giá trị tồn',stock?.summary.inventoryValue??null,true],
        ].map(([title,value,inVnd])=><div className="panel dashboard-card" key={String(title)}>
          <h2>{title}</h2><strong>{typeof value !== 'string' ? 'Chưa xác định' : inVnd ? money(value) : BigInt(value).toLocaleString('vi-VN')}</strong>
        </div>)}
        {total&&<div className="panel dashboard-card"><h2>{total.title}</h2>
          <strong>{total.quantity===null?'Chưa xác định':BigInt(total.quantity).toLocaleString('vi-VN')}</strong>
          {total.warning&&<small className="muted">{total.warning}</small>}</div>}
      </section>
      {profit?.conflictingRevenue&&<p className="notice">Doanh thu lũy kế chờ đối soát giữa số theo ngày và số đã chốt theo kỳ.</p>}
      {profit&&<section className="dashboard-grid history">
        <article className="panel"><h2>Phân tích lợi nhuận</h2>
          {[['Lãi gộp lý thuyết',profit.gross],['Lãi gộp thực tế',profit.actual],['Lãi ròng',profit.net]].map(([name,value])=>
            <p key={name}>{name} · {value===null?'Chưa xác định':money(value)}</p>)}<Link className="text-link" href={'/loi-nhuan?'+profitScope}>Xem biểu đồ lợi nhuận</Link>
        </article>
        <article className="panel"><h2>Cơ cấu chi phí</h2>
          {[['Đầu tư ban đầu',profit.investment],['Hoạt động',profit.operating]].map(([name,value])=><p key={name}>{name} · {value===null?'Chưa xác định':money(value)}
            {value!==null&&profit.expenses!==null&&Number(profit.expenses)>0&&<meter aria-label={name??''} className="daily-meter"
              min={0} max={Number(profit.expenses)} value={Number(value)}/>}</p>)}
        </article>
        <article className="panel"><h2>Phiếu nhập gần nhất</h2>
          {history?.receipts.map(row=><p key={row.id}>{row.code} · {new Date(row.starts_at).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</p>)}
          <h2>Kỳ kiểm kê gần nhất</h2>{history?.checks.map(row=><p key={row.ref}>{row.snapshot.title??row.code}</p>)}
          <Link className="text-link" href="/hang-ton">Mở phân hệ kho</Link>
        </article>
      </section>}
      <section className="panel history">
        <h2>Sản phẩm bán chạy theo số lượng</h2>
        {metrics.products.length ? <ol>{metrics.products.map(p=><li key={p.sku}>{p.sku} · {p.name} · {p.sold}</li>)}</ol> : <p>Chưa có số bán.</p>}
      </section>
      <section className="panel history">
        <h2>Doanh thu và chi phí theo ngày</h2>
        {metrics.series.length ? <div className="table-scroll"><table><thead><tr><th>Ngày</th><th>Doanh thu</th><th>Chi phí</th></tr></thead>
          <tbody>{metrics.series.map(day=><tr key={day.day}><td>{day.day.split('-').reverse().join('/')}</td>
            <td>{day.revenue===null?'Chưa xác định':<>{money(day.revenue)}<meter className="daily-meter" min={0} max={peak} value={Number(day.revenue)} aria-label="Doanh thu"/></>}</td>
            <td>{day.expense===null?'Chưa xác định':<>{money(day.expense)}<meter className="daily-meter" min={0} max={peak} value={Number(day.expense)} aria-label="Chi phí"/></>}</td></tr>)}</tbody>
        </table></div>:<p>Chưa có dữ liệu theo ngày.</p>}
      </section>
    </>}
  </>;
}
