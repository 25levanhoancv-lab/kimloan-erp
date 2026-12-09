import {stockTotal} from '../../lib/stock-total';
import {money} from '../format';
import type {Inventory} from './hang-ton/stock-browser';

export function InventoryMetrics({inventory}:{inventory:Pick<Inventory,'summary'|'total'|'valuationVisible'|'retailVisible'>}) {
  const {summary}=inventory;
  const total=stockTotal(summary,inventory.total);
  const quantity=(value:string|null)=>value===null?'Chưa xác định':BigInt(value).toLocaleString('vi-VN');
  const amount=(value:string|null)=>value===null?'Chưa xác định':money(value);
  const missing=(codes:string[])=>codes.length>0
    ?'Tổng phần đã xác định · '+codes.length+' mã còn thiếu dữ liệu'+(codes.length<=5?' ('+codes.join(', ')+')':'')+'.'
    :undefined;
  const metrics=[
    {label:'Tổng số lượng nhập',value:quantity(summary.received)},
    {label:'Tổng số lượng đã bán',value:quantity(summary.sold)},
    {label:'Số lượng tồn kho',value:quantity(total.quantity),note:total.warning},
    ...(inventory.valuationVisible?[{label:'Giá trị hàng tồn theo giá nhập',value:amount(summary.inventoryValue),note:missing(summary.unknownPurchaseSkus)}]:[]),
    ...(inventory.retailVisible?[
      {label:'Giá trị hàng tồn theo giá bán',value:amount(summary.retailValue),note:missing(summary.unknownRetailSkus),tone:'stock-metric-positive'},
      {label:'Lợi nhuận gộp tiềm năng từ hàng tồn',value:amount(summary.potentialGross),note:missing(summary.unknownGrossSkus),
        tone:summary.potentialGross===null?undefined:BigInt(summary.potentialGross)<0n?'stock-metric-negative':'stock-metric-positive'},
    ]:[]),
  ];
  return <div className="inventory-metrics" aria-label="Chỉ số hàng hóa">
    {metrics.map(({label,value,note,tone})=><article className="panel dashboard-card" key={label}>
      <h2>{label}</h2><strong className={tone}>{value}</strong>{note&&<small className="muted">{note}</small>}
    </article>)}
  </div>;
}
