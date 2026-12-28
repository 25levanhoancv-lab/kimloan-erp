import 'server-only';
import type {PoolClient} from 'pg';
import type {Account} from './auth';
import {audit,mapProducts} from './stock-ledger';
import {check,integer,record,text} from './stock-input';

export type PosSkuCorrection={from:string;to:string;name:string;quantity:number};

export async function correctPosSku(client:PoolClient,actor:Account,input:Record<string,unknown>,state:unknown){
  check(actor.role==='owner','Chỉ chủ dự án được sửa mã hàng trên báo cáo POS.',403);
  const codes=text(input.bills,'Mã hóa đơn',500,true).split(/[\s,]+/).map(code=>code.toUpperCase());
  check(codes.length<=10&&new Set(codes).size===codes.length&&codes.every(code=>/^KL\d{8}-\d+$/.test(code)),
    'Nhập tối đa 10 mã hóa đơn khác nhau.');
  const from=text(input.from,'Mã cũ',60,true).toUpperCase();
  const to=text(input.to,'Mã đúng',60,true).toUpperCase();
  check(from!==to,'Hai mã hàng phải khác nhau.');
  const expected=Number(integer(input.quantity,'Tổng số lượng sửa',true));
  check(Number.isSafeInteger(expected),'Số lượng vượt giới hạn.');
  const reason=text(input.reason,'Lý do sửa',300,true);
  const catalog=await mapProducts(client,[from,to]);
  const payload=record(state);
  check(Array.isArray(payload.h),'Không đọc được lịch sử POS.',502);
  const bills=payload.h.map(record);
  const selected=codes.map(code=>{
    const matches=bills.filter(bill=>bill.short===code);
    check(matches.length===1,'Không tìm thấy duy nhất hóa đơn '+code+'.',409);
    const bill=matches[0];
    check(typeof bill.id==='string'&&bill.id&&!bill.status&&!bill.exchangeFrom&&Array.isArray(bill.items),
      'Chỉ hỗ trợ hóa đơn bán hoàn tất chưa đổi hoặc hủy: '+code+'.',409);
    const lines=bill.items.map(record).filter(item=>String(item.code).trim().toUpperCase()===from);
    check(lines.length&&lines.every(line=>typeof line.qty==='number'&&Number.isSafeInteger(line.qty)&&line.qty>0),
      'Không tìm thấy số lượng hợp lệ của '+from+' trên '+code+'.',409);
    return {id:bill.id,code,billDate:bill.date,quantity:lines.reduce((sum,line)=>sum+Number(line.qty),0)};
  });
  check(selected.reduce((sum,bill)=>sum+bill.quantity,0)===expected,'Số lượng trên các hóa đơn khác số đã xác nhận.',409);
  const prior=await client.query(`SELECT 1 FROM stock_audit
    WHERE entity='pos-bill' AND operation='correct-sku' AND entity_id=ANY($1::text[])`,[selected.map(bill=>bill.id)]);
  check(!prior.rowCount,'Một trong các hóa đơn đã có phiếu sửa mã. Hãy đối soát trước.',409);
  for(const bill of selected){
    await audit(client,actor,'pos-bill',bill.id,'correct-sku',{sku:from,quantity:bill.quantity},
      {...bill,from,to,name:catalog.get(to)!.name},reason);
  }
  return {message:`Đã ghi sửa mã cho ${expected} sản phẩm trên ${selected.length} hóa đơn.`};
}
