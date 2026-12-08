import {forbidden} from 'next/navigation';
import {requireUser} from '../../../server/auth';
import {profitReport} from '../../../server/profit-report';
import {readAccess,transaction} from '../../../server/stock-ledger';
import {money} from '../../format';

const show=(n:string|null)=>n===null?'Chưa xác định':money(n);
const color=(n:string|null)=>n===null?undefined:{color:BigInt(n)<0n?'#a3202a':'#087447'};
const day=(x?:string)=>x&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(x)&&new Date(x+'T00:00Z').toJSON()?.slice(0,10)===x;

export default async function Profit({searchParams}:{searchParams:Promise<{tu?:string;den?:string;ky?:string}>}) {
  const actor=await requireUser();
  const access=await transaction(client=>readAccess(client,actor));
  if(!access('profit')||!access('cost')||!access('purchase')||!access('revenueRead')||!access('expenseRead'))forbidden();
  const {tu,den,ky}=await searchParams;
  const invalid=!ky&&((tu&&!day(tu))||(den&&!day(den))||(tu&&den&&tu>den));
  const report=await profitReport(invalid?undefined:tu,invalid?undefined:den,ky);
  const params=new URLSearchParams({op:'profit-export'});
  if(ky)params.set('ky',ky);
  else if(!invalid){if(tu)params.set('tu',tu);if(den)params.set('den',den);}
  const rows=[
    ['Doanh thu lý thuyết',report.sale],['Giá vốn hàng đã bán',report.cost],['Lợi nhuận gộp lý thuyết',report.gross],
    ['Khuyến mãi và mất hàng',report.gap],['Doanh thu thực tế',report.revenue],['Lợi nhuận gộp thực tế',report.actual],
    ['Chi phí đầu tư ban đầu',report.investment],['Chi phí hoạt động',report.operating],['Tổng chi phí đã ghi',report.expenses],
    ['Lợi nhuận ròng',report.net],
  ] as const;
  const chart=rows.filter(([name])=>['Doanh thu lý thuyết','Giá vốn hàng đã bán','Lợi nhuận gộp thực tế','Lợi nhuận ròng'].includes(name));
  const scale=Math.max(1,...chart.map(([,value])=>Math.abs(Number(value??0))));
  return <>
    <div className="page-title"><h1>Tính lợi nhuận</h1></div>
    <section className="panel history"><form className="product-search">
      <label>Kỳ kiểm kê <select name="ky" defaultValue={ky??''}><option value="">Theo khoảng ngày hoặc lũy kế</option>
        {report.options.map(o=><option value={o.id.slice('count:'.length)} key={o.id}>{o.title}</option>)}</select></label>
      <label>Từ ngày <input type="date" name="tu" defaultValue={tu}/></label>
      <label>Đến ngày <input type="date" name="den" defaultValue={den}/></label>
      <button className="button primary">Xem báo cáo</button><a className="button" href="/loi-nhuan">Lũy kế toàn bộ</a>
      {access('excelOut')&&<a className="button" href={'/api/tai-chinh?'+params}>Xuất Excel</a>}
    </form></section>
    {invalid&&<p role="alert">Khoảng ngày không hợp lệ. Đang hiển thị báo cáo lũy kế.</p>}
    <section className="panel history"><p>{report.scopeLabel}</p><h2>Lợi nhuận còn lại</h2>
      <strong style={color(report.net)}>{show(report.net)}</strong>
      {(report.net===null||report.partialSales||report.partialRevenue)&&<p className="notice">Báo cáo chưa đầy đủ dữ liệu để tính toàn bộ chỉ tiêu.</p>}
      {report.conflictingRevenue&&<p role="status">Doanh thu theo ngày và theo kỳ có chênh lệch đang chờ đối soát.</p>}
      <dl>{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd style={label.startsWith('Lợi nhuận')?color(value):undefined}>{show(value)}</dd></div>)}</dl>
      {report.undated!==null&&<p>Chi phí chưa xác định ngày: {show(report.undated)} · chỉ tính trong lũy kế toàn bộ.</p>}
      <p>Tỷ suất khuyến mãi và mất hàng: Chưa xác định.</p>
    </section>
    <section className="panel history"><h2>Biểu đồ phân tích lợi nhuận</h2>
      {chart.map(([label,value])=><div key={label}><span>{label} · {show(value)}</span>
        {value!==null&&<meter className="daily-meter" aria-label={label}
          min={0} max={scale} value={Math.abs(Number(value))} style={{accentColor:color(value)?.color}}/>}</div>)}
    </section>
  </>;
}
