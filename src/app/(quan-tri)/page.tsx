import Link from 'next/link';
import { ArrowUpRight, Boxes, CalendarDays, CircleDollarSign, ListChecks, Tag, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { requireUser } from '../../server/auth';
import { listProducts } from '../../server/products';
import { inventory } from '../../server/stock-read';
import { transaction } from '../../server/stock-ledger';
import { dashboardMetrics } from '../../server/dashboard';
import { money } from '../format';
import { InventoryMetrics } from './inventory-metrics';
import { profitReport } from '../../server/profit-report';
import { netProfitLabel } from '../../lib/profit-formula';
import { periods } from '../../server/stock-period';
import { listDocuments } from '../../server/stock-read';

const amount=(value:string|null)=>value===null?'Chưa xác định':money(value);
const percent=(value:number)=>(new Intl.NumberFormat('vi-VN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(value))+'%';

export default async function Dashboard({searchParams}:{searchParams:Promise<{tu?:string;den?:string;ky?:string;phamvi?:string}>}) {
  const account = await requireUser();
  const result = account.role === 'owner' ? await listProducts('', 1) : null;
  const metrics = account.role === 'owner' ? await dashboardMetrics() : null;
  const stock = metrics ? await transaction(client=>inventory(client,()=>true,'',1,false,true)) : null;
  const {tu,den,ky,phamvi}=await searchParams;
  const valid=(day?:string)=>!day||/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day)&&new Date(day+'T00:00Z').toJSON()?.slice(0,10)===day;
  const filterValid=valid(tu)&&valid(den)&&(!tu||!den||tu<=den);
  const history=metrics?await transaction(async client=>({checks:(await periods(client,account)).slice(0,5),
    receipts:(await listDocuments(client,()=>true,'receipts',{search:'',from:null,to:null,page:1})).items.slice(0,5)})):null;
  const profit=metrics?await profitReport(filterValid?tu:undefined,filterValid?den:undefined,ky,!ky&&!tu&&!den&&phamvi!=='all'):null;
  const profitScope=new URLSearchParams(profit?.period?{ky:profit.period}:tu||den?{tu:tu??'',den:den??''}:{phamvi:'all'});
  const peak = metrics?.series.reduce((max,day)=>Math.max(max,Number(day.revenue??0),Number(day.expense??0)),1) ?? 1;
  const rates=[
    ['Tỷ suất lợi nhuận gộp lý thuyết',profit?.ratios.theoretical??null,'#12593b'],
    ['Tỷ suất lợi nhuận gộp thực tế quy đổi',profit?.ratios.actualOnTheoretical??null,'#27649d'],
    ['Tỷ suất khuyến mãi và mất hàng',profit?.ratios.gapOnTheoretical??null,'#a52f42'],
  ] as const;
  const rateScale=Math.max(100,...rates.map(([,value])=>Math.abs(value??0)));
  const business = process.env.KIMLOAN_DB_NAME === 'kimloan_business_tuy_loan';
  return <>
    <div className="page-title"><div><p className="eyebrow">CHI NHÁNH TÚY LOAN</p><h1>Tổng quan</h1><p className="muted">Theo dõi tình trạng các phân hệ của KIM LOAN ERP.</p></div>
      {result && <Link className="button primary" href="/san-pham">Mở danh mục <ArrowUpRight size={17}/></Link>}</div>
    <p className="notice">{business?"Dữ liệu kinh doanh cục bộ":"Môi trường kiểm thử cục bộ · Dữ liệu giả lập"}</p>
    {metrics && <>
      {profit&&<section className="business-metrics history" aria-label="Chỉ số kinh doanh chính">
        <Link href="/doanh-thu?ky=thang-nay" className="panel business-kpi business-month">
          <span className="business-kpi-icon"><CalendarDays size={22}/></span>
          <h2>Doanh thu tháng này</h2><strong>{metrics.month.total===null?'Chưa cập nhật':money(metrics.month.total)}</strong>
          <span>Tháng {Number(metrics.month.to.slice(5,7))}/{metrics.month.to.slice(0,4)} · Đến ngày {metrics.month.to.slice(-2)}</span>
          <small>{metrics.month.recorded} ngày đã ghi nhận{metrics.month.conflict?' · Có chênh lệch đối soát với tổng kỳ':''}</small>
          <span className="business-month-link">Xem doanh thu tháng <ArrowUpRight size={16}/></span>
        </Link>
        {([
          ['Doanh thu thực tế',profit.revenue,'actual',CircleDollarSign,null],
          ['Lợi nhuận gộp thực tế',profit.actual,'gross',TrendingUp,
            profit.ratios.actualMargin===null?null:'Biên lợi nhuận gộp thực tế '+percent(profit.ratios.actualMargin)],
          ['Khuyến mãi và mất hàng',profit.gap,'gap',TrendingDown,
            profit.ratios.gapOnTheoretical===null?null:'Tỷ suất khuyến mãi và mất hàng '+percent(profit.ratios.gapOnTheoretical)],
          [netProfitLabel,profit.net,profit.net!==null&&BigInt(profit.net)<0n?'gap':'net',Wallet,
            profit.ratios.netMargin===null?null:'Biên lợi nhuận ròng sau chi phí đã ghi '+percent(profit.ratios.netMargin)],
        ] as const).map(([title,value,tone,Icon,ratio])=><article className={'panel business-kpi business-'+tone} key={title}>
          <span className="business-kpi-icon"><Icon size={20}/></span><h2>{title}</h2><strong>{amount(value)}</strong>
          <small>{profit.scopeLabel}</small>{ratio&&<small>{ratio}</small>}
        </article>)}
      </section>}
      {profit&&<section className="panel history"><form className="product-search">
        <label>Kỳ kiểm kê <select name="ky" defaultValue={profit.period??''}><option value="">Theo khoảng ngày hoặc lũy kế</option>
          {profit.options.map(o=><option key={o.id} value={o.id.slice(6)}>{o.title}</option>)}</select></label>
        <label>Từ ngày <input name="tu" type="date" defaultValue={tu}/></label>
        <label>Đến ngày <input name="den" type="date" defaultValue={den}/></label>
        <input type="hidden" name="phamvi" value="all"/>
        <button className="button secondary">Lọc chỉ số tài chính</button><Link href="/?phamvi=all" className="button">Lũy kế toàn bộ</Link>
      </form><p className="muted">Phạm vi tài chính · {profit.scopeLabel}. Doanh thu tháng lấy từ các khoản thu theo ngày.</p></section>}
      <section className="history" aria-label="Chỉ số tài chính bổ sung">
        <h2 className="business-stock-title">Chỉ số tài chính bổ sung</h2>
        <div className="dashboard-grid">
        {[
          ['Doanh thu lý thuyết',amount(profit?.sale??null)],['Giá vốn hàng đã bán',amount(profit?.cost??null)],
          ['Chi phí đã ghi',amount(profit?.expenses??null)],['Lợi nhuận gộp lý thuyết',amount(profit?.gross??null)],
          ...rates.slice(0,2).map(([label,value])=>[label,value===null?'Chưa xác định':percent(value)] as const),
        ].map(([title,value])=><div className="panel dashboard-card business-secondary" key={String(title)}>
          <h2>{title}</h2><strong>{value}</strong>
        </div>)}
        </div>
        <section className="panel history"><h3>So sánh tỷ suất</h3><p className="muted">Mẫu số chung là doanh thu lý thuyết · {profit?.scopeLabel}</p>
          {rates.map(([label,value,color])=><div className="finance-rate" key={label}>
            <span>{label}<strong>{value===null?'Chưa xác định':percent(value)}</strong></span>
            {value!==null&&<div className="finance-rate-track" aria-hidden="true">
              <span style={{width:Math.abs(value)/rateScale*100+'%',background:color}}/>
            </div>}
          </div>)}
        </section>
      </section>
      {stock&&<section className="history"><h2 className="business-stock-title">Tổng quan hàng hóa</h2>
        <p className="muted">Tồn sổ sách dựa trên lần kiểm kê gần nhất và các biến động đã ghi nhận. Nhập và bán hiển thị lũy kế.</p>
        <InventoryMetrics inventory={stock} compact/></section>}
      {profit?.conflictingRevenue&&<p className="notice">Doanh thu lũy kế chờ đối soát giữa số theo ngày và số đã chốt theo kỳ.</p>}
      {profit&&<section className="dashboard-grid history">
        <article className="panel"><h2>Phân tích lợi nhuận</h2>
          <p>Lãi gộp lý thuyết · {profit.gross===null?'Chưa xác định':money(profit.gross)}</p>
          {profit.operating===null&&<p>Chi phí hoạt động trong phạm vi chưa xác định.</p>}
          <Link className="text-link" href={'/loi-nhuan?'+profitScope}>Xem báo cáo lợi nhuận</Link>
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
    <div className="dashboard-grid history">
      {result && <Link className="panel dashboard-card" href="/san-pham"><span className="feature-icon"><Tag size={21}/></span><h2>Sản phẩm</h2><strong>{new Intl.NumberFormat('vi-VN').format(result.total)}</strong><span className="muted">Mã trong danh mục</span></Link>}
      <Link className="panel dashboard-card" href="/hang-ton"><span className="feature-icon"><Boxes size={21}/></span><h2>Hàng tồn & đã bán</h2><span className="muted">Tồn kho, nhập hàng, ghi bán và kiểm kê</span></Link>
      <Link className="panel dashboard-card" href="/cai-dat"><span className="feature-icon"><ListChecks size={21}/></span><h2>Quyền truy cập</h2><span className="muted">Xem vai trò hiện tại</span></Link>
    </div>
  </>;
}
