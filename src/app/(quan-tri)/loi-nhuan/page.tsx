import {forbidden} from 'next/navigation';
import {requireUser} from '../../../server/auth';
import {profitReport} from '../../../server/profit-report';
import {readAccess,transaction} from '../../../server/stock-ledger';
import {netProfitLabel} from '../../../lib/profit-formula';
import {money} from '../../format';

const show=(n:string|null)=>n===null?'Chưa xác định':money(n);
const ratio=(n:number|null)=>n===null?'Chưa xác định':n.toLocaleString('vi-VN',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
const day=(x?:string)=>x&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(x)&&new Date(x+'T00:00Z').toJSON()?.slice(0,10)===x;
const loss=(n:string|null)=>n!==null&&BigInt(n)<0n;
type Rate={label:string;value:number|null;formula:string;deduction?:boolean};

function RateGroup({title,rates}:{title:string;rates:Rate[]}) {
  const scale=Math.max(100,...rates.map(({value})=>Math.abs(value??0)));
  return <section className="panel"><h2>{title}</h2>
    {rates.map(({label,value,deduction})=><div className="finance-rate" key={label}>
      <span>{label}<strong className={value!==null&&(deduction||value<0)?'finance-loss':undefined}>{ratio(value)}</strong></span>
      {value!==null&&<div className="finance-rate-track" aria-hidden="true">
        <span style={{width:Math.abs(value)/scale*100+'%',background:deduction||value<0?'#a52f42':undefined}}/>
      </div>}
    </div>)}
  </section>;
}

export default async function Profit({searchParams}:{searchParams:Promise<{tu?:string;den?:string;ky?:string;phamvi?:string}>}) {
  const actor=await requireUser();
  const access=await transaction(client=>readAccess(client,actor));
  if(!access('profit')||!access('cost')||!access('purchase')||!access('revenueRead')||!access('expenseRead'))forbidden();
  const {tu,den,ky,phamvi}=await searchParams;
  const invalid=!ky&&((tu&&!day(tu))||(den&&!day(den))||(tu&&den&&tu>den));
  const r=await profitReport(invalid?undefined:tu,invalid?undefined:den,ky,!ky&&!tu&&!den&&phamvi!=='all');
  const params=new URLSearchParams({op:'profit-export'});
  if(r.period)params.set('ky',r.period);
  else if(!invalid){if(tu)params.set('tu',tu);if(den)params.set('den',den);}
  const rows=[
    ['Doanh thu lý thuyết',r.sale,''],['Khuyến mãi và mất hàng',r.gap,'deduction'],['Doanh thu thực tế',r.revenue,'total'],
    ['Giá vốn hàng bán',r.cost,'deduction'],['Lợi nhuận gộp lý thuyết',r.gross,''],['Lợi nhuận gộp thực tế',r.actual,'total'],
    ['Chi phí đầu tư ban đầu',r.investment,'deduction'],['Chi phí hoạt động đã ghi',r.operating,'deduction'],
    ['Tổng chi phí',r.expenses,'deduction'],[netProfitLabel,r.net,'total'],
  ] as const;
  const a:Rate[]=[
    {label:'Tỷ suất lợi nhuận gộp lý thuyết',value:r.ratios.theoretical,formula:'Lợi nhuận gộp lý thuyết / Doanh thu lý thuyết'},
    {label:'Tỷ suất lợi nhuận gộp thực tế quy đổi',value:r.ratios.actualOnTheoretical,formula:'Lợi nhuận gộp thực tế / Doanh thu lý thuyết'},
    {label:'Tỷ suất khuyến mãi và mất hàng',value:r.ratios.gapOnTheoretical,formula:'Khuyến mãi và mất hàng / Doanh thu lý thuyết',deduction:true},
    {label:'Tỷ suất lợi nhuận ròng quy đổi',value:r.ratios.netOnTheoretical,formula:netProfitLabel+' / Doanh thu lý thuyết'},
  ];
  const b:Rate[]=[
    {label:'Biên lợi nhuận gộp thực tế',value:r.ratios.actualMargin,formula:'Lợi nhuận gộp thực tế / Doanh thu thực tế'},
    {label:'Biên lợi nhuận ròng sau chi phí đã ghi',value:r.ratios.netMargin,formula:netProfitLabel+' / Doanh thu thực tế'},
    {label:'Tỷ lệ hao hụt lợi nhuận gộp',value:r.ratios.grossLoss,formula:'Khuyến mãi và mất hàng / Lợi nhuận gộp lý thuyết',deduction:true},
  ];
  return <div className="finance-report">
    <div className="page-title"><h1>Tính lợi nhuận</h1></div>
    <section className={'finance-hero'+(loss(r.net)?' finance-hero-loss':'')}>
      <div><p>{r.scopeLabel}</p><h2>{netProfitLabel}</h2></div>
      <strong>{show(r.net)}</strong>
      <p>Biên lợi nhuận ròng {ratio(r.ratios.netMargin)}</p>
    </section>
    <div className="finance-kpis profit-key-metrics">
      <article className="panel finance-kpi"><h2>Doanh thu thực tế</h2><strong>{show(r.revenue)}</strong></article>
      <article className="panel finance-kpi"><h2>Lợi nhuận gộp thực tế</h2><strong className={loss(r.actual)?'finance-loss':undefined}>{show(r.actual)}</strong></article>
    </div>
    <section className="panel finance-filters" aria-label="Bộ lọc báo cáo">
      <form className="product-search"><label>Kỳ kiểm kê <select name="ky" defaultValue={r.period??''} required>
        <option value="" disabled>Chọn kỳ</option>{r.options.map(o=><option value={o.id.slice(6)} key={o.id}>{o.title}</option>)}</select></label>
        <button className="button primary">Xem kỳ</button></form>
      <form className="product-search"><label>Từ ngày <input type="date" name="tu" defaultValue={tu} required/></label>
        <label>Đến ngày <input type="date" name="den" defaultValue={den} required/></label><button className="button">Xem khoảng ngày</button></form>
      <div className="actions"><a className="button" href="/loi-nhuan?phamvi=all">Lũy kế toàn bộ</a>
        {access('excelOut')&&<a className="button" href={'/api/tai-chinh?'+params}>Xuất Excel</a>}</div>
    </section>
    {invalid&&<p className="notice" role="alert">Khoảng ngày không hợp lệ. Đang hiển thị báo cáo lũy kế.</p>}
    <div className="finance-charts profit-rate-groups">
      <RateGroup title="So sánh trên doanh thu lý thuyết" rates={a}/>
      <RateGroup title="Hiệu quả kinh doanh thực tế" rates={b}/>
    </div>
    <details className="panel"><summary>Công thức và mẫu số của các tỷ suất</summary>
      <dl className="profit-rate-formulas">{[...a,...b].map(({label,formula})=><div key={label}>
        <dt>{label}</dt><dd>({formula}) × 100%</dd>
      </div>)}</dl>
      <p>Tỷ suất hiển thị hai chữ số thập phân. Mẫu số bằng 0 hoặc thiếu dữ liệu sẽ hiển thị “Chưa xác định”.</p>
    </details>
    <section className="panel"><h2>Kết quả tài chính</h2>
      <div className="table-scroll"><table className="finance-table"><thead><tr><th>Chỉ tiêu</th><th>Số tiền</th></tr></thead><tbody>
        {rows.map(([label,value,tone])=><tr className={tone} key={label}><th scope="row">{label}</th>
          <td className={loss(value)?'finance-loss':undefined}>{show(value)}</td></tr>)}
      </tbody></table></div>
      <p>Phạm vi kết quả gồm các khoản chi đã ghi nhận thuộc báo cáo.{r.operating===null?' Chi phí hoạt động trong phạm vi chưa xác định.':''}</p>
      {r.includeInitialExpenses&&<details><summary>Phạm vi chi phí đầu tư ban đầu</summary><p>Báo cáo bao gồm các khoản đầu tư ban đầu được Kiệt xác nhận cho kỳ kiểm kê đợt 1, kể cả các khoản chưa xác định ngày phát sinh.</p></details>}
      {r.conflict&&<p>Chênh lệch giữa doanh thu theo ngày và tổng kỳ được theo dõi tại <a className="text-link" href="/doanh-thu">Đối soát doanh thu</a>.</p>}
      {(r.conflictingRevenue||r.partialSales||r.partialRevenue)&&<div className="notice">
        <p>Doanh thu hoặc số bán chưa đủ căn cứ trong phạm vi này. Báo cáo theo khoảng ngày chỉ lấy số bán theo kỳ khi phạm vi bao trọn kỳ.</p>
        {r.partialSales&&r.containedPeriods.map(period=><a key={period.id} className="button" href={'/loi-nhuan?ky='+encodeURIComponent(period.id.slice(6))}>Xem {period.period}</a>)}
      </div>}
    </section>
  </div>;
}
