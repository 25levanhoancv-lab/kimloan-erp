import {timingSafeEqual} from 'node:crypto';
import {readPosState} from '../../../server/pos-proxy';
import {posTelegramConfig,sendPosTelegram} from '../../../server/pos-telegram';
import {telegramSalesReport,type TelegramReportType} from '../../../lib/telegram-sales-report';

function authorized(expected:string|undefined,received:string|null){
  if(!expected||!received)return false;
  const a=Buffer.from(expected),b=Buffer.from(received);
  return a.length===b.length&&timingSafeEqual(a,b);
}

export async function POST(request:Request){
  const config=posTelegramConfig();
  const mode=new URL(request.url).searchParams.get('mode');
  const isCommand=mode==='command';
  const authorizedRequest=isCommand
    ?authorized(process.env.POS_TELEGRAM_WEBHOOK_SECRET,request.headers.get('X-Telegram-Bot-Api-Secret-Token'))
    :authorized(process.env.POS_TELEGRAM_SCHEDULE_SECRET,request.headers.get('X-POS-Report-Secret'));
  if(!config||!authorizedRequest)return new Response(null,{status:403});
  let type:TelegramReportType;
  let now=new Date();
  if(isCommand){
    const update=await request.json().catch(()=>null);
    const message=update?.message;
    const command=typeof message?.text==='string'?message.text.trim().split(/\s+/)[0]:'';
    if(String(message?.chat?.id)!==config.chat||!/^\/baocao(?:@KimLoanERPThongBaoBot)?$/i.test(command))return Response.json({ok:true});
    if(!Number.isSafeInteger(message.date)||message.date<=0||message.date*1000>Date.now()+60_000)return Response.json({ok:true});
    now=new Date(message.date*1000);
    type='now';
  }else{
    if(mode!=='shift'&&mode!=='yesterday')return new Response(null,{status:400});
    const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',hourCycle:'h23'}).format(now));
    if(hour!==(mode==='shift'?21:7))return new Response(null,{status:409});
    type=mode;
  }
  try{
    const state=await readPosState() as {h?:unknown};
    if(!Array.isArray(state?.h))throw Error();
    const sent=await sendPosTelegram(config,telegramSalesReport(state.h,type,now));
    return Response.json({ok:sent},{status:sent?200:502});
  }catch{return Response.json({ok:false},{status:502});}
}
