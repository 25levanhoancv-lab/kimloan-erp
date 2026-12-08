import Link from 'next/link';
import { ArrowUpRight, Boxes, ListChecks, Tag } from 'lucide-react';
import { requireUser } from '../../server/auth';
import { listProducts } from '../../server/products';
import { inventory } from '../../server/stock-read';
import { transaction } from '../../server/stock-ledger';
import { dashboardMetrics } from '../../server/dashboard';
import { money } from '../format';
import { stockTotal } from '../../lib/stock-total';

export default async function Dashboard() {
  const account = await requireUser();
  const result = account.role === 'owner' ? await listProducts('', 1) : null;
  const metrics = account.role === 'owner' ? await dashboardMetrics() : null;
  const stock = metrics ? await transaction(client=>inventory(client,()=>true,'',1)) : null;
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
      <section className="dashboard-grid history" aria-label="Chỉ số kinh doanh">
        {[
          ['Doanh thu',metrics.totals.revenue,true],['Chi phí đã ghi',metrics.totals.expense,true],
          ['Lợi nhuận ròng',metrics.totals.net,true],['Số lượng nhập',metrics.totals.received,false],
          ['Số lượng bán',metrics.totals.sold,false],
          [stock?.summary.unknownValueCount?'Tổng giá trị tồn đã xác định':'Tổng giá trị tồn',stock?.summary.inventoryValue??null,true],
        ].map(([title,value,inVnd])=><div className="panel dashboard-card" key={String(title)}>
          <h2>{title}</h2><strong>{typeof value !== 'string' ? 'Chưa xác định' : inVnd ? money(value) : BigInt(value).toLocaleString('vi-VN')}</strong>
        </div>)}
        {total&&<div className="panel dashboard-card"><h2>{total.title}</h2>
          <strong>{total.quantity===null?'Chưa xác định':BigInt(total.quantity).toLocaleString('vi-VN')}</strong>
          {total.warning&&<small className="muted">{total.warning}</small>}</div>}
      </section>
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
