const timeZone='Asia/Ho_Chi_Minh';
const dayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone});
const clockFormat=new Intl.DateTimeFormat('vi-VN',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const number=new Intl.NumberFormat('vi-VN',{maximumFractionDigits:2});
const money=(value:number)=>number.format(value)+' ₫';

export type TelegramReportType='shift'|'yesterday'|'now';

export function telegramReportRange(type:TelegramReportType,now:Date){
  const today=dayFormat.format(now);
  const midnight=new Date(today+'T00:00:00+07:00');
  const start=type==='yesterday'?new Date(+midnight-86400000):midnight;
  const end=type==='yesterday'?midnight:type==='shift'?new Date(today+'T21:00:00+07:00'):now;
  const cutoff=type==='yesterday'?'24:00':type==='shift'?'21:00':clockFormat.format(now);
  return {start,end,day:dayFormat.format(start).split('-').reverse().join('/'),cutoff};
}

type Bill={
  id:string;date:string;status?:string;total:number;method?:string;transfer?:number;
  exchangeFrom?:string;exchangeDiff?:number;exchangeMethod?:string;items?:{qty:number}[];
};

export function telegramSalesReport(history:Bill[],type:TelegramReportType,now:Date){
  const {start,end,day,cutoff}=telegramReportRange(type,now);
  const title=type==='shift'?'Tổng kết ca':type==='yesterday'?'Tổng kết hôm qua':'Báo cáo hôm nay';
  let revenue=0,orders=0,units=0,orderRevenue=0,cash=0,transfer=0,unclassified=0;
  let missingUnits=false;
  const seen=new Set<string>();
  for(const bill of history){
    const time=Date.parse(bill.date);
    if(!Number.isFinite(time))throw Error('Ngày đơn POS thiếu hoặc không hợp lệ');
    if(time<+start||time>=+end)continue;
    if(!bill.id||seen.has(bill.id))throw Error('ID đơn POS thiếu hoặc trùng');
    seen.add(bill.id);
    const status=bill.status||'';
    if(status==='cancel'||status==='refund')continue;
    if(status&&status!=='exchanged')throw Error('Trạng thái đơn POS không hợp lệ');
    const net=bill.exchangeFrom?bill.exchangeDiff:bill.total;
    if(!Number.isSafeInteger(net))throw Error('Số tiền POS không hợp lệ');
    revenue+=net!;
    if(!bill.exchangeFrom){
      orders++;
      orderRevenue+=net!;
      if(!bill.items?.length||bill.items.some(item=>!Number.isSafeInteger(item.qty)||item.qty<=0))missingUnits=true;
      else units+=bill.items.reduce((sum,item)=>sum+item.qty,0);
    }
    const method=bill.exchangeFrom?bill.exchangeMethod:bill.method;
    if(method==='Tiền mặt')cash+=net!;
    else if(method==='Chuyển khoản')transfer+=net!;
    else if(method==='Kết hợp'&&!bill.exchangeFrom&&Number.isSafeInteger(bill.transfer)&&bill.transfer!>=0&&bill.transfer!<=net!){
      transfer+=bill.transfer!;
      cash+=net!-bill.transfer!;
    }else unclassified+=net!;
  }
  return [
    '📊 '+title.toLocaleUpperCase('vi-VN')+' · KIM LOAN ERP',
    day+' · 00:00 – '+cutoff+' (giờ Việt Nam)',
    '',
    '💰 KẾT QUẢ BÁN HÀNG',
    'Doanh thu thuần: '+money(revenue),
    'Số đơn bán hàng mới: '+number.format(orders),
    '',
    '📊 CHỈ SỐ TRUNG BÌNH',
    '• Trung bình tiền / đơn: '+(orders?money(Math.round(orderRevenue/orders)):'—'),
    '• Trung bình SP / đơn: '+(orders&&!missingUnits?number.format(units/orders):'—'),
    '',
    '💳 THANH TOÁN',
    '• Tiền mặt: '+money(cash),
    '• Chuyển khoản: '+money(transfer),
    ...(unclassified?['• Chưa phân loại: '+money(unclassified)]:[]),
  ].join('\n');
}
