import 'server-only';
import {createHash, randomBytes} from 'node:crypto';
import {after} from 'next/server';
import {currentUser} from './auth';
import {hasSameOrigin} from '../lib/request-origin';
import {addCheckoutSizes} from './pos-checkout-sizes';
import {addPosOverviewLayout} from './pos-overview-layout';
import {addPosSalesReport} from './pos-sales-dialog';
import {addPosExchangeLayout} from './pos-exchange-layout';
import {markPosCheckout,posTelegramConfig,posTelegramMessage,sendPosTelegram} from './pos-telegram';

const pos='https://th-i-trang-kim-loan.onrender.com';
const runtime=globalThis as typeof globalThis & {pendingPos?: Map<string,number>};
const pending=runtime.pendingPos ??= new Map<string,number>();
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN'};
function fail(status:number) {
  return new Response('Không kết nối được quầy. Hãy kiểm tra đăng nhập ERP và tải lại trang.',{status,headers});
}
async function requestPos(path:string,method:string,body?:Buffer<ArrayBuffer>) {
  const ticket=randomBytes(32).toString('hex');
  const proof=createHash('sha256').update([ticket,method,path,''].join('\n')).update(body??'').digest('hex');
  pending.set(proof,Date.now()+90000);
  try {
    const upstream=await fetch(pos+path,{method,body,redirect:'error',cache:'no-store',
      headers:{'X-Kimloan-Proof':ticket,'X-POS':'1','Content-Type':'application/json'},signal:AbortSignal.timeout(90000)});
    return pending.has(proof) ? fail(503) : upstream;
  } finally { pending.delete(proof); }
}
export async function readPosState() {
  const response=await requestPos('/api/state','GET');
  if(!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw Error('POS');
  return response.json() as Promise<unknown>;
}
async function relay(req:Request) {
  const url=new URL(req.url);
  if(req.method==='POST' && url.search==='?verify=1') {
    const proof=req.headers.get('x-kimloan-check')||'';
    const until=pending.get(proof);
    if (!until || until<Date.now()) return fail(403);
    pending.delete(proof);
    return new Response('ok:'+proof,{headers});
  }
  const path=url.searchParams.get('path')??'/';
  const write=req.method==='POST';
  if(write) {
    if(!hasSameOrigin(req.headers)||req.headers.get('x-pos')!=='1'||
        !/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||'')||
        !['/api/state','/api/printer','/api/print-jobs'].includes(path)) return fail(403);
  } else if(req.method!=='GET'||!/^\/$|^\/api\/(state|agent-status|printer|print-jobs\/[a-f0-9]{32})$/.test(path)) return fail(404);
  if((await currentUser())?.role!=='owner') return fail(403);
  if(Number(req.headers.get('content-length'))>20971520) return fail(413);
  const body=write?Buffer.from(await req.arrayBuffer()):undefined;
  if(body && body.length>20971520) return fail(413);
  try {
    const upstream=await requestPos(path,req.method,body);
    if(upstream.status===503) return fail(503);
    if(path==='/') {
      if(!upstream.ok) return fail(502);
      const html=(await upstream.text()).replaceAll("'/api/","'/api/quay?path=/api/")
        .replace('href="/logout"','target="_top" href="/"').replace('>Đăng xuất</a>','>Về ERP</a>');
      const content=addPosExchangeLayout(addPosSalesReport(addPosOverviewLayout(addCheckoutSizes(markPosCheckout(html)))));
      return new Response(content,{headers:{...headers,'Content-Type':'text/html; charset=utf-8',
        'Content-Security-Policy':"default-src 'none'; frame-ancestors 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob: 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'"}});
    }
    if(!upstream.headers.get('content-type')?.includes('application/json')) return fail(502);
    const orderId=req.headers.get('x-pos-new-order');
    if(upstream.status===200&&path==='/api/state'&&body&&orderId){
      const config=posTelegramConfig();
      const message=config?posTelegramMessage(body.toString('utf8'),orderId):null;
      if(config&&message)after(async()=>{await sendPosTelegram(config,message);});
    }
    return new Response(upstream.body,{status:upstream.status,headers:{...headers,'Content-Type':'application/json'}});
  } catch {return fail(502);}
}
export const GET=relay;
export const POST=relay;
