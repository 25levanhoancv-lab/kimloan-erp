import {forbidden,notFound} from 'next/navigation';
import {requireUser} from '../../../server/auth';
import {firstPosDay,posReport} from '../../../server/pos-report';
import {businessPerformance,profitReport} from '../../../server/profit-report';
import {readAccess,transaction} from '../../../server/stock-ledger';
import {inventory as readInventory} from '../../../server/stock-read';
import {StockError} from '../../../server/stock-input';
import {marginGap,percent} from '../../../lib/profit-formula';
import {posDateScope} from '../../../lib/pos-date-scope';
import {posSkuOrder,rankPosSales,rankedPosSizes} from '../../../lib/pos-rank';
import {money} from '../../format';
import {PosReportFilter} from './pos-report-filter';
import {PerformanceFilter} from './performance-filter';
import {performanceScope} from '../../../lib/business-performance';
import {InventoryMetrics} from '../inventory-metrics';
import {PeriodFinanceForm} from './period-finance-form';
import {PosStockPanel} from '../hang-ton/pos-stock-panel';

const number=new Intl.NumberFormat('vi-VN',{maximumFractionDigits:2});
const currency=(value:string|null)=>value===null?'Chưa xác định':money(value);
const ratio=(value:number|null)=>value===null?'Chưa xác định':number.format(value)+'%';
const displayDate=(value:string)=>value.split('-').reverse().join('/');
const average=(total:bigint,count:number)=>count?String(BigInt(Math.round(Number(total)/count))):null;

function Metrics({entries}:{entries:[string,string][]}){
  return <dl className="report-metrics">{entries.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export default async function Reports({searchParams}:{searchParams:Promise<{
  period?:string;tu?:string;den?:string;ky?:string;hq?:string;hqKy?:string;hqMoc?:string;hqTu?:string;hqDen?:string;
}>}){
  const user=await requireUser();
  if(user.role!=='owner')forbidden();
  const access=await transaction(client=>readAccess(client,user));
  if(!access('profit')||!access('cost')||!access('purchase')||!access('revenueRead')||!access('expenseRead'))forbidden();
  const params=await searchParams;
  const {period,tu,den,ky,hq,hqKy,hqMoc,hqTu,hqDen}=params;
  const performanceParams={hq,hqKy,hqMoc,hqTu,hqDen};
  const performanceRange=performanceScope(performanceParams);
  const scope=posDateScope(period,tu,den);
  const [pos,inventory,products,performance,stock]=await Promise.all([
    scope.invalid?null:posReport(scope.from,scope.to,true).catch(error=>{
      if(error instanceof StockError)return null;
      throw error;
    }),
    profitReport(undefined,undefined,ky==='all'?undefined:ky,!ky,ky==='all').catch(error=>{
      if(error instanceof StockError && error.status===404)notFound();
      throw error;
    }),
    transaction(async client=>(await client.query<{sku:string;name:string}>('SELECT sku,name FROM products')).rows),
    performanceRange.invalid?null:businessPerformance(performanceRange).catch(error=>{
      if(error instanceof StockError&&error.status===404)return null;
      throw error;
    }),
    transaction(client=>readInventory(client,access,'',1,false,true)),
  ]);
  const net=pos?.daily.length?pos.daily.reduce((sum,[,amount])=>sum+BigInt(amount),0n):null;
  const cost=net!==null?pos?.metrics.cost??null:null;
  const gross=net!==null&&cost!==null?net-cost:null;
  const hasUnits=pos&&!pos.incomplete.length;
  const ranks=pos?rankPosSales({products,sales:pos.sales}):[];
  const top=ranks.filter(row=>row.quantity>0).slice(0,5);
  const all=[...ranks].sort((a,b)=>posSkuOrder.compare(a.sku,b.sku));
  const reportFrom=scope.from??firstPosDay;
  const inventoryChoice=ky==='all'?'all':inventory.period;
  return <div className="total-report">
    <div className="page-title"><h1>Báo cáo tổng</h1></div>
    <section className="panel">
      <h2>Báo cáo bán hàng POS</h2>
      <PosReportFilter key={JSON.stringify(scope)} period={scope.period} from={scope.from} to={scope.to} inventory={inventoryChoice} preserve={performanceParams}/>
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
      {inventory.period&&inventory.cost===null&&<PeriodFinanceForm key={inventory.period} period={inventory.period}/>}
      {inventory.options.length>0?<><form className="stock-toolbar report-toolbar" action="/bao-cao#kiem-ke" method="get">
        {Object.entries(performanceParams).map(([key,value])=>value&&<input key={key} type="hidden" name={key} value={value}/>)}
        <input type="hidden" name="period" value={scope.period}/>
        {scope.period==='custom'&&<><input type="hidden" name="tu" value={scope.from}/><input type="hidden" name="den" value={scope.to}/></>}
        <label>Đợt kiểm kê<select name="ky" defaultValue={inventoryChoice}>
          <option value="all">Tất cả đợt kiểm kê</option>
          {inventory.options.map(option=><option key={option.id} value={option.id.slice(6)}>{option.title}</option>)}
        </select></label>
        <button type="submit" className="button secondary">Xem đợt kiểm kê</button>
      </form>
      {ky==='all'&&inventory.revenue===null&&<p className="muted">Có kỳ chưa xác nhận doanh thu thực tế nên chưa đủ dữ liệu tính tổng doanh thu thực tế.</p>}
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
            ['Chênh lệch biên lãi gộp',ratio(marginGap(inventory.ratios.theoretical,inventory.ratios.actualMargin))],
          ]}/>
          <p className="muted">Chênh lệch lãi gộp giữa lý thuyết và thực tế, gồm mất hàng, khuyến mãi và đổi trả nếu có. Chênh lệch biên lãi gộp bằng biên lý thuyết trừ biên thực tế.</p>
        </section>
      </div></>:
      <p>Chưa có kỳ kiểm kê đã chốt.</p>}
    </section>
    <section className="panel" id="ton-kho">
      <h2>Quản lý tồn kho</h2>
      <h3>Tồn kho sổ sách theo kiểm kê</h3>
      <p className="muted">Số liệu tồn sổ sách theo các biến động đã ghi nhận đến hiện tại.</p>
      <InventoryMetrics inventory={stock} currentOnly/>
      <PosStockPanel summaryOnly/>
    </section>
    <section className="panel" id="hieu-qua">
      <h2>Hiệu quả kinh doanh</h2>
      <PerformanceFilter key={JSON.stringify(performanceRange)} scope={performanceRange} periods={inventory.options} preserve={{period,tu,den,ky:inventoryChoice}}/>
      {!performance?<p className="notice error" role="alert">Hãy chọn khoảng thời gian hoặc đợt kiểm kê hợp lệ.</p>:<>
        <p className="muted">
          {performance.from&&performance.to?displayDate(performance.from)+' – '+displayDate(performance.to):
            performance.to?'Lũy kế đến '+displayDate(performance.to):'Chưa xác định ngày kiểm kê'} · {performance.count} đợt kiểm kê
        </p>
        <div className="performance-result" data-state={performance.net===null?'unknown':BigInt(performance.net)<0n?'loss':'profit'}>
          <h3>Lợi nhuận ròng sau chi phí đã ghi</h3>
          <strong>{currency(performance.net)}</strong>
        </div>
        <h3>Kết quả bán hàng</h3>
        <Metrics entries={[
          ['Doanh thu đã chốt',currency(performance.revenue)],
          ['Giá vốn phải trả',currency(performance.cost)],
          ['Lãi gộp thực tế',currency(performance.actual)],
        ]}/>
        <h3>Chi phí đã ghi</h3>
        <Metrics entries={[
          ['Tổng chi phí đã ghi',performance.total===null&&performance.dated?'Chưa ghi chi phí':currency(performance.total)],
          ['Chi phí đầu tư',currency(performance.investment)],
          ['Chi phí hoạt động',currency(performance.operating)],
        ]}/>
        <p className="muted">Lãi gộp tính theo các đợt đã chốt trong phạm vi. Chi phí tính cho toàn bộ khoảng lọc, kể cả thời gian chưa kiểm kê.</p>
        {performance.net===null&&<p className="notice">Chưa đủ doanh thu đã chốt, giá vốn hoặc mốc thời gian để tính lợi nhuận ròng.</p>}
      </>}
    </section>
  </div>;
}
