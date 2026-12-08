import {forbidden} from 'next/navigation';
import {requireUser} from '../../../server/auth';
import {profitReport} from '../../../server/profit-report';
import {readAccess,transaction} from '../../../server/stock-ledger';
import {money} from '../../format';

const show=(n:string|null)=>n===null?'Chưa xác định':money(n);
const ratio=(n:number|null)=>n===null?'Chưa xác định':n.toLocaleString('vi-VN',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
const day=(x?:string)=>x&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(x)&&new Date(x+'T00:00Z').toJSON()?.slice(0,10)===x;
const ratioLabels=[
  ['Tỷ suất lợi nhuận gộp lý thuyết','Doanh thu lý thuyết'],['Tỷ suất lợi nhuận gộp thực tế quy đổi','Doanh thu lý thuyết'],
  ['Tỷ suất khuyến mãi và mất hàng','Doanh thu lý thuyết'],['Tỷ lệ hao hụt lợi nhuận gộp','Lợi nhuận gộp lý thuyết'],
  ['Biên lợi nhuận gộp thực tế','Doanh thu thực tế'],['Biên lợi nhuận ròng','Doanh thu thực tế'],
  ['Tỷ suất lợi nhuận còn lại quy đổi','Doanh thu lý thuyết'],
];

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
    ['Doanh thu lý thuyết',r.sale,'total'],['Giá vốn hàng đã bán',r.cost,'deduction'],['Lợi nhuận gộp lý thuyết',r.gross,'total'],
    ['Khuyến mãi và mất hàng',r.gap,'deduction'],['Doanh thu thực tế',r.revenue,''],['Lợi nhuận gộp thực tế',r.actual,'total'],
    ['Chi phí đầu tư trong phạm vi',r.investment,'deduction'],['Chi phí hoạt động trong phạm vi',r.operating,'deduction'],
    ['Lợi nhuận ròng',r.net,'total'],['Chi phí đầu tư đã ghi dùng để đối chiếu',r.knownInvestment,'deduction'],
    ['Chi phí đã ghi dùng để tính số còn lại',r.comparisonExpenses,'deduction'],['Lợi nhuận còn lại sau chi phí đã ghi',r.remaining,'total'],
  ] as const;
  const waterfall=[
    ['Doanh thu lý thuyết',r.sale,null,r.sale],['Giá vốn',r.cost,r.gross,r.sale],
    ['Khuyến mãi và mất hàng',r.gap,r.actual,r.gross],['Chi phí đã ghi',r.comparisonExpenses,r.remaining,r.actual],
    ['Lợi nhuận còn lại',r.remaining,null,r.remaining],
  ] as const;
  const points=waterfall.flatMap(([, ,a,b])=>[Number(a??0),Number(b??0)]);
  const min=Math.min(0,...points),span=Math.max(1,...points)-min;
  const allocation=[['Giá vốn',r.cost],['Khuyến mãi và mất hàng',r.gap],['Chi phí đã ghi',r.comparisonExpenses],['Lợi nhuận còn lại',r.remaining]] as const;
  const canAllocate=r.sale!==null&&BigInt(r.sale)>0n&&allocation.every(([,n])=>n!==null&&BigInt(n)>=0n);
  return <div className="finance-report">
    <div className="page-title"><h1>Tính lợi nhuận</h1></div>
    <section className="finance-hero"><div><p>{r.scopeLabel}</p><h2>Lợi nhuận còn lại sau chi phí đã ghi</h2></div>
      <strong>{show(r.remaining)}</strong><p>{ratio(r.ratios[6])} trên doanh thu lý thuyết</p>
    </section>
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
    <div className="finance-kpis">
      {([['Doanh thu lý thuyết',r.sale,null,false],['Doanh thu thực tế',r.revenue,null,false],
        ['Lợi nhuận gộp lý thuyết',r.gross,r.ratios[0],false],['Lợi nhuận gộp thực tế',r.actual,r.ratios[4],false],
        ['Khuyến mãi và mất hàng',r.gap,r.ratios[2],true],['Tổng chi phí đã ghi dùng đối chiếu',r.comparisonExpenses,null,true]] as const)
        .map(([title,value,rate,negative])=><article className="panel finance-kpi" key={title}><h2>{title}</h2>
          <strong className={negative||value!==null&&BigInt(value)<0n?'finance-loss':undefined}>{show(value)}</strong>
          {rate!==null&&<small>{ratio(rate)} trên {title==='Lợi nhuận gộp thực tế'?'doanh thu thực tế':'doanh thu lý thuyết'}</small>}</article>)}
    </div>
    <div className="finance-charts">
      <section className="panel"><h2>Từ doanh thu đến lợi nhuận còn lại</h2>
        {waterfall.every(([,n])=>n!==null)?<><svg viewBox="0 0 500 145" role="img" aria-label="Biểu đồ thác nước từ doanh thu lý thuyết đến lợi nhuận còn lại">
          <line x1="0" x2="500" y1={130+min/span*120} y2={130+min/span*120} stroke="#a5b7ae"/>
          {waterfall.map(([label,value,a,b],i)=>{const x=Number(a??0),y=Number(b??0);return <rect key={label} x={i*100+19} y={130-(Math.max(x,y)-min)/span*120}
            width="62" height={Math.max(1,Math.abs(x-y)/span*120)} rx="5" fill={i===0||i===4&&y>=0?'#12593b':'#a52f42'}><title>{label} · {show(value)}</title></rect>;})}
        </svg><ol className="finance-legend">{waterfall.map(([name,value])=><li key={name}>{name} <strong>{show(value)}</strong></li>)}</ol></>:<p>Chưa đủ dữ liệu để lập biểu đồ.</p>}
      </section>
      <section className="panel"><h2>Phân bổ doanh thu lý thuyết</h2>
        {canAllocate?<><div className="finance-allocation" aria-hidden="true">{allocation.map(([name,n],i)=><span key={name}
          style={{flexGrow:Number(n),background:['#58736a','#b83d50','#d37661','#145938'][i]}}/>)}</div>
          <ul className="finance-legend">{allocation.map(([name,n])=><li key={name}>{name} <strong>{show(n)}</strong></li>)}</ul></>:
          <p>Biểu đồ phân bổ cần đủ thành phần và các khoản đều từ 0 trở lên. Xem bảng chi tiết bên dưới.</p>}
      </section>
      <section className="panel"><h2>So sánh tỷ suất lợi nhuận gộp</h2><p>Cùng mẫu số là doanh thu lý thuyết.</p>
        {[0,1].map(i=><div key={i} className="finance-rate"><span>{i===0?'Lý thuyết':'Thực tế quy đổi'} <strong>{ratio(r.ratios[i])}</strong></span>
          {r.ratios[i]!==null&&<div className="finance-rate-track"><span style={{width:Math.abs(r.ratios[i]!)/Math.max(1,Math.abs(r.ratios[0]??0),Math.abs(r.ratios[1]??0))*100+'%',
            background:r.ratios[i]!<0?'#a52f42':i===0?'#567c6c':'#12593b'}}/></div>}</div>)}
        <p className="finance-loss">Hao hụt lợi nhuận gộp · {show(r.gap)} · {ratio(r.ratios[3])}</p>
      </section>
    </div>
    <section className="panel"><h2>Chi tiết hình thành lợi nhuận</h2>
      {r.operating===null&&<p className="notice">Chi phí hoạt động trong phạm vi chưa xác định. Lợi nhuận ròng và biên lợi nhuận ròng chưa xác định.</p>}
      {r.period&&r.knownInvestment!==null&&<p>Số còn lại dùng chi phí đầu tư đã ghi đến ngày chốt kỳ và các khoản đầu tư chưa rõ ngày, cùng chi phí hoạt động đã ghi trong kỳ nếu có. Các khoản chưa rõ ngày được trình bày riêng, không gán vào kỳ.</p>}
      {(r.conflict||r.conflictingRevenue||r.partialSales||r.partialRevenue)&&<p className="notice">{r.conflict?
        'Doanh thu từng ngày có chênh lệch với tổng kỳ. Xem nguồn dùng để tính và số chênh lệch tại mục Đối soát doanh thu.':
        'Doanh thu hoặc số bán chưa đủ căn cứ để tính trong phạm vi này. Số bán theo kỳ chỉ được đưa vào báo cáo khi phạm vi bao trọn kỳ.'}</p>}
      <div className="table-scroll"><table className="finance-table"><thead><tr><th>Chỉ tiêu</th><th>Số tiền</th></tr></thead><tbody>
        {rows.map(([label,value,tone])=><tr className={tone} key={label}><th scope="row">{label}</th><td>{show(value)}</td></tr>)}
      </tbody></table></div>
    </section>
    <section className="panel"><h2>Tỷ suất và mẫu số</h2><div className="table-scroll"><table className="finance-table"><thead><tr><th>Chỉ tiêu</th><th>Mẫu số</th><th>Tỷ suất</th></tr></thead><tbody>
      {ratioLabels.map(([label,base],i)=><tr key={label}><th scope="row">{label}</th><td>{base}</td><td>{ratio(r.ratios[i])}</td></tr>)}
      <tr><th scope="row">Biên lợi nhuận còn lại sau chi phí đã ghi</th><td>Doanh thu thực tế</td><td>{ratio(r.remainingMargin)}</td></tr>
    </tbody></table></div></section>
  </div>;
}
