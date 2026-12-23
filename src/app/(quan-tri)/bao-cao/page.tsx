import {forbidden,notFound} from 'next/navigation';
import {requireUser} from '../../../server/auth';
import {firstPosDay,posReport} from '../../../server/pos-report';
import {profitReport} from '../../../server/profit-report';
import {readAccess,transaction} from '../../../server/stock-ledger';
import {StockError} from '../../../server/stock-input';
import {percent} from '../../../lib/profit-formula';
import {posDateScope} from '../../../lib/pos-date-scope';
import {posSkuOrder,rankPosSales,rankedPosSizes} from '../../../lib/pos-rank';
import {money} from '../../format';
import {PosReportFilter} from './pos-report-filter';

const number=new Intl.NumberFormat('vi-VN',{maximumFractionDigits:2});
const currency=(value:string|null)=>value===null?'Chưa xác định':money(value);
const ratio=(value:number|null)=>value===null?'Chưa xác định':number.format(value)+'%';
const displayDate=(value:string)=>value.split('-').reverse().join('/');
const average=(total:bigint,count:number)=>count?String(BigInt(Math.round(Number(total)/count))):null;

function Metrics({entries}:{entries:[string,string][]}){
  return <dl className="report-metrics">{entries.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export default async function Reports({searchParams}:{searchParams:Promise<{period?:string;tu?:string;den?:string;ky?:string}>}){
  const user=await requireUser();
  if(user.role!=='owner')forbidden();
  const access=await transaction(client=>readAccess(client,user));
  if(!access('profit')||!access('cost')||!access('purchase')||!access('revenueRead')||!access('expenseRead'))forbidden();
  const {period,tu,den,ky}=await searchParams;
  const scope=posDateScope(period,tu,den);
  const [pos,inventory,products]=await Promise.all([
    scope.invalid?null:posReport(scope.from,scope.to,true).catch(error=>{
      if(error instanceof StockError)return null;
      throw error;
    }),
    profitReport(undefined,undefined,ky,!ky).catch(error=>{
      if(error instanceof StockError && error.status===404)notFound();
      throw error;
    }),
    transaction(async client=>(await client.query<{sku:string;name:string}>('SELECT sku,name FROM products')).rows),
  ]);
  const net=pos?.daily.length?pos.daily.reduce((sum,[,amount])=>sum+BigInt(amount),0n):null;
  const cost=net!==null?pos?.metrics.cost??null:null;
  const gross=net!==null&&cost!==null?net-cost:null;
  const hasUnits=pos&&!pos.incomplete.length;
  const ranks=pos?rankPosSales({products,sales:pos.sales}):[];
  const top=ranks.filter(row=>row.quantity>0).slice(0,5);
  const all=[...ranks].sort((a,b)=>posSkuOrder.compare(a.sku,b.sku));
  const reportFrom=scope.from??firstPosDay;
  return <div className="total-report">
    <div className="page-title"><h1>Báo cáo tổng</h1></div>
    <section className="panel">
      <h2>Báo cáo bán hàng POS</h2>
      <PosReportFilter key={JSON.stringify(scope)} period={scope.period} from={scope.from} to={scope.to} inventory={inventory.period}/>
      {scope.invalid?<p className="notice error" role="alert">Hãy chọn khoảng ngày hợp lệ.</p>:
        <p className="muted">{displayDate(reportFrom)} – {displayDate(scope.to)} · Giờ Việt Nam</p>}
      {!scope.invalid&&!pos&&<p className="notice error" role="alert">Chưa tải được số liệu POS. Hãy thử lại.</p>}
      {!!pos?.incomplete.length&&<p className="notice">Một số hóa đơn thiếu chi tiết hàng bán. Chỉ số số lượng dựa trên các dòng có dữ liệu.</p>}
      {pos&&<>
        <h3>Doanh thu</h3>
        <Metrics entries={[
          ['Doanh thu thuần POS',currency(net?.toString()??null)],
          ['Trung bình tiền / đơn',currency(average(pos.metrics.orderRevenue,pos.metrics.orders))],
          ['Trung bình SP / đơn',hasUnits&&pos.metrics.orders?number.format(pos.metrics.units/pos.metrics.orders):'Chưa xác định'],
          ['Giá bán trung bình / SP',currency(hasUnits?average(pos.metrics.orderRevenue,pos.metrics.units):null)],
        ]}/>
        <p className="muted">Chỉ số trung bình tính trên đơn bán mới hợp lệ, không tính bill đổi hàng.</p>
        <h3>Hiệu quả bán hàng</h3>
        <Metrics entries={[
          ['Lãi gộp',currency(gross?.toString()??null)],
          ['Biên lãi gộp',ratio(net!==null&&net>0n?percent(gross?.toString()??null,net.toString()):null)],
          ['Giá vốn',currency(cost?.toString()??null)],
        ]}/>
        <h3>Hàng bán thực tế</h3>
        <Metrics entries={[[ 'Số lượng bán ròng', number.format(ranks.reduce((sum,row)=>sum+row.quantity,0)) ]]}/>
        <h4>Top 5 sản phẩm bán chạy</h4>
        {top.length?<ol className="report-top-sales">{top.map(row=><li key={row.sku}><strong>{row.sku}</strong> · {row.name}<span>{number.format(row.quantity)}</span></li>)}</ol>:
          <p className="muted">Chưa có mã có số bán ròng dương trong khoảng ngày.</p>}
        <details className="report-disclosure">
          <summary>Xem tất cả mã sản phẩm ({all.length})</summary>
          {all.map(row=><details key={row.sku} className="report-sku">
            <summary><strong>{row.sku}</strong> · {row.name} <span>{number.format(row.quantity)}</span></summary>
            {row.sizes.size?<dl className="pos-sales-sizes">{rankedPosSizes(row.sizes).map(([size,quantity])=>
              <div key={size}><dt>{size}</dt><dd>{number.format(quantity)}</dd></div>)}</dl>:
              <p className="muted">Chưa có giao dịch theo size trong khoảng ngày.</p>}
          </details>)}
        </details>
      </>}
    </section>
    <section className="panel" id="kiem-ke">
      <h2>Báo cáo sau kiểm kê</h2>
      {inventory.period?<><form className="stock-toolbar report-toolbar" action="/bao-cao#kiem-ke" method="get">
        <input type="hidden" name="period" value={scope.period}/>
        {scope.period==='custom'&&<><input type="hidden" name="tu" value={scope.from}/><input type="hidden" name="den" value={scope.to}/></>}
        <label>Đợt kiểm kê<select name="ky" defaultValue={inventory.period}>
          {inventory.options.map(option=><option key={option.id} value={option.id.slice(6)}>{option.title}</option>)}
        </select></label>
        <button type="submit" className="button secondary">Xem đợt kiểm kê</button>
      </form>
      <div className="report-inventory-groups">
        <section>
          <h3>Lý thuyết</h3>
          <Metrics entries={[
            ['Doanh thu',currency(inventory.sale)],
            ['Giá vốn phải trả',currency(inventory.cost)],
            ['Lợi nhuận gộp',currency(inventory.gross)],
            ['Biên lãi gộp',ratio(inventory.ratios.theoretical)],
          ]}/>
        </section>
        <section>
          <h3>Thực tế</h3>
          <Metrics entries={[
            ['Doanh thu',currency(inventory.revenue)],
            ['Giá vốn phải trả',currency(inventory.cost)],
            ['Lợi nhuận gộp',currency(inventory.actual)],
            ['Biên lãi gộp',ratio(inventory.ratios.actualMargin)],
          ]}/>
        </section>
        <section>
          <h3>Chênh lệch</h3>
          <Metrics entries={[
            ['Số tiền chênh lệch',currency(inventory.gap)],
            ['Tỷ lệ so với lãi gộp lý thuyết',ratio(inventory.ratios.grossLoss)],
          ]}/>
          <p className="muted">Chênh lệch lãi gộp giữa lý thuyết và thực tế, gồm mất hàng, khuyến mãi và đổi trả nếu có.</p>
        </section>
      </div></>:
      <p>Chưa có kỳ kiểm kê đã chốt.</p>}
    </section>
  </div>;
}
