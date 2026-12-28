import {stockTotal} from '../../lib/stock-total';
import {money} from '../format';
import type {Inventory} from './hang-ton/stock-browser';

export function InventoryMetrics({inventory,compact=false,currentOnly=false}:{
  inventory:Pick<Inventory,'summary'|'total'|'valuationVisible'|'retailVisible'|'pendingReceipts'>;
  compact?:boolean;
  currentOnly?:boolean;
}) {
  const {summary}=inventory;
  const total=stockTotal(summary,inventory.total);
  const quantity=(value:string|null)=>value===null?'Chưa xác định':BigInt(value).toLocaleString('vi-VN');
  const amount=(value:string|null)=>value===null?'Chưa xác định':money(value);
  const missing=(codes:string[])=>codes.length>0
    ?'Tổng phần đã xác định · '+codes.length+' mã còn thiếu dữ liệu'+(codes.length<=5?' ('+codes.join(', ')+')':'')+'.'
    :undefined;
  const ledgerQuantity=String(BigInt(summary.received)-BigInt(summary.sold));
  const balance={label:'Số lượng tồn kho',value:quantity(ledgerQuantity),
    note:'Tổng nhập trừ số lượng xuất đã ghi trong sổ kho.'};
  const metrics:{label:string;value:string;note?:string|null;tone?:string}[]=[
    ...(currentOnly?[]:[
      {label:'Tổng số lượng nhập',value:quantity(summary.received)},
      {label:'Tổng số lượng đã bán',value:quantity(summary.sold)},
      balance,
    ]),
    ...(inventory.valuationVisible?[{label:'Giá trị hàng tồn theo giá nhập',value:amount(summary.inventoryValue),note:missing(summary.unknownPurchaseSkus)}]:[]),
    ...(inventory.retailVisible?[
      {label:'Giá trị hàng tồn theo giá bán',value:amount(summary.retailValue),note:missing(summary.unknownRetailSkus),tone:'stock-metric-positive'},
      {label:'Lợi nhuận gộp tiềm năng từ hàng tồn',value:amount(summary.potentialGross),note:missing(summary.unknownGrossSkus),
        tone:summary.potentialGross===null?undefined:BigInt(summary.potentialGross)<0n?'stock-metric-negative':'stock-metric-positive'},
    ]:[]),
    ...(currentOnly?[balance]:[]),
  ];
  const incomplete=[...new Set([...summary.unknownSkus,
    ...(inventory.valuationVisible?summary.unknownPurchaseSkus:[]),...(inventory.retailVisible?summary.unknownRetailSkus:[])])];
  return <><div className="inventory-metrics" aria-label="Chỉ số hàng hóa">
    {metrics.map(({label,value,note,tone})=><article className="panel dashboard-card" key={label}>
      <h2>{label}</h2><strong className={tone}>{value}</strong>{note&&!compact&&<small className="muted">{note}</small>}
    </article>)}
  </div>
  {compact&&<p className="muted">{balance.note}</p>}
  {total.warning&&<p className="muted">Chi tiết theo mã: {total.warning}. Tồn đã xác định: {quantity(total.quantity)}.</p>}
  {compact&&incomplete.length>0&&<p className="muted">Giá trị tồn chỉ gồm phần đã xác định. {incomplete.length} mã thiếu dữ liệu{incomplete.length<=5?' · '+incomplete.join(', '):''}.</p>}
  {inventory.pendingReceipts.length>0&&<p className="notice">Phiếu đã ghi vào lịch sử nhập, đang chờ đối soát tồn kho · {inventory.pendingReceipts.map(p=>p.code+' ('+quantity(p.quantity)+')').join(', ')}.</p>}
  </>;
}
