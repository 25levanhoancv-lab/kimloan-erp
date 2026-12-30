import 'server-only';

import {telegramSalesReport} from '../lib/telegram-sales-report';
const time=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'});
const numbers=new Intl.NumberFormat('vi-VN');

export function markPosCheckout(html:string) {
  const changes=[
    ['function api(method,data){','function api(method,data,newOrderId){'],
    ["x.setRequestHeader('X-POS','1');","x.setRequestHeader('X-POS','1');if(newOrderId)x.setRequestHeader('X-POS-New-Order',newOrderId);"],
    ["function persist(){try{rev=api('POST',{rev,p,h,ops}).rev","function persist(newOrderId){try{rev=api('POST',{rev,p,h,ops},newOrderId).rev"],
    ['h.unshift(b);try{persist()}catch(e){ops.heldOrders=oldHeld;','h.unshift(b);try{persist(b.id)}catch(e){ops.heldOrders=oldHeld;'],
  ] as const;
  if(!changes.every(([before])=>html.includes(before)))return html;
  return changes.reduce((result,[before,after])=>result.replace(before,after),html);
}

export function posTelegramMessage(body:string,id:string,now=Date.now()) {
  if(!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id))return null;
  try{
    const {h}=JSON.parse(body);
    const bill=Array.isArray(h)?h[0]:null;
    if(!bill||bill.id!==id||bill.status||bill.exchangeFrom||!/^KL[\w-]{1,40}$/.test(bill.short)||
      !Number.isSafeInteger(bill.total)||bill.total<0||!Array.isArray(bill.items)||!bill.items.length)return null;
    const timestamp=Date.parse(bill.date);
    if(!Number.isFinite(timestamp)||Math.abs(now-timestamp)>10*60_000)return null;
    let units=0;
    for(const item of bill.items){
      if(!Number.isSafeInteger(item?.qty)||item.qty<=0)return null;
      units+=item.qty;
    }
    if(!Number.isSafeInteger(units))return null;
    const order=['KIM LOAN ERP · Đơn hàng mới','Mã đơn: '+bill.short,'Giờ bán: '+time.format(timestamp),
      'Số sản phẩm: '+numbers.format(units),'Tổng tiền: '+numbers.format(bill.total)+' ₫'].join('\n');
    try{
      return order+'\n\n────────────\n\n'+telegramSalesReport(h,'now',new Date(Math.max(now,timestamp+1)));
    }catch{
      return order+'\n\nChưa đủ dữ liệu để tổng hợp báo cáo hôm nay.';
    }
  }catch{return null;}
}

export function newPosOrderId(previous:unknown,body:string) {
  try {
    const before=previous as {h?:unknown[];rev?:number};
    const next=JSON.parse(body);
    if(!Array.isArray(before?.h)||!Array.isArray(next.h)||!Number.isSafeInteger(before.rev)||
      before.rev!==next.rev||next.h.length!==before.h.length+1)return null;
    const id=next.h[0]?.id;
    if(typeof id!=='string'||!before.h.every((bill,index)=>{
      const prior=bill as {id?:string}|null;
      return prior?.id&&prior.id!==id&&prior.id===next.h[index+1]?.id;
    }))return null;
    return id;
  }catch{return null;}
}

export function posTelegramConfig() {
  const token=process.env.POS_TELEGRAM_BOT_TOKEN;
  const chat=process.env.POS_TELEGRAM_GROUP_ID;
  return token&&/^\d+:[\w-]+$/.test(token)&&chat&&/^-[1-9]\d*$/.test(chat)?{token,chat}:null;
}

export async function sendPosTelegram(config:{token:string;chat:string},message:string) {
  try{
    const response=await fetch('https://api.telegram.org/bot'+config.token+'/sendMessage',{
      method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({chat_id:config.chat,text:message}),signal:AbortSignal.timeout(8000),
    });
    if(response.ok&&(await response.json()).ok===true)return true;
  }catch{ /* Avoid including a credential-bearing URL in logs. */ }
  console.warn('Telegram POS: không xác nhận được tin nhắn.');
  return false;
}
