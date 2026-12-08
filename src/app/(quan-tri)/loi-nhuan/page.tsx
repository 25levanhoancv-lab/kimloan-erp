import { forbidden } from 'next/navigation';
import { requireUser } from '../../../server/auth';
import { profitReport } from '../../../server/profit-report';
import { readAccess, transaction } from '../../../server/stock-ledger';
import { money } from '../../format';

function valid(date: string|undefined): date is string {
  if (!date || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) return false;
  const value=new Date(date+'T00:00:00Z');
  return !Number.isNaN(value.valueOf()) && value.toISOString().slice(0,10)===date;
}

export default async function Profit({searchParams}:{searchParams:Promise<{tu?:string;den?:string}>}) {
  const actor=await requireUser();
  const access=await transaction(client=>readAccess(client,actor));
  if(!access('profit')||!access('cost')||!access('purchase')||!access('revenueRead')||!access('expenseRead')) forbidden();
  const {tu,den}=await searchParams;
  const report=valid(tu)&&valid(den)&&tu<=den?await profitReport(tu,den):null;
  return <>
    <div className="page-title"><h1>Tính lợi nhuận</h1></div>
    <section className="panel history"><form className="product-search">
      <label>Từ ngày <input type="date" name="tu" defaultValue={tu} required /></label>
      <label>Đến ngày <input type="date" name="den" defaultValue={den} required /></label>
      <button className="button primary">Tính theo kỳ</button>
    </form>
    <p className="muted">Chọn khoảng ngày cần đối chiếu, cùng phạm vi lũy kế đã dùng cho tiền nhập và doanh thu.</p>
    {!report && (tu||den) && <p role="alert">Kiểm tra lại ngày bắt đầu và kết thúc.</p>}
    </section>
    {report && <section className="panel history"><h2>Kết quả theo dữ liệu đã ghi</h2>
      <dl>{[
        ['Doanh thu lý thuyết',report.sale],['Giá vốn lý thuyết',report.cost],['Lợi nhuận gộp lý thuyết',report.gross],
        ['Doanh thu thực tế',report.revenue],['Tổng tiền hàng nhập',report.receipt],['Lợi nhuận thực tế',report.actual],
        ['Giá trị khuyến mãi và mất hàng',report.gap],['Tỷ suất khuyến mãi và mất hàng',null],
        ['Chi phí đầu tư',report.investment],['Chi phí hoạt động',report.operating],['Tổng chi phí',report.costs],['Lợi nhuận ròng',report.net],
      ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value===null?'Chưa xác định':money(value)}</dd></div>)}</dl>
      <p className="muted">Kỳ bán cắt qua ngày chốt, giá bán chưa ghi và giá vốn có nhiều mức giá có thể làm chỉ số chưa xác định.</p>
    </section>}
  </>;
}
