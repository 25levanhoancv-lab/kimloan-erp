import 'server-only';
import {createHash, randomBytes,randomUUID} from 'node:crypto';
import {after} from 'next/server';
import {currentUser,type Account} from './auth';
import {hasSameOrigin} from '../lib/request-origin';
import {addCheckoutSizes} from './pos-checkout-sizes';
import {addPosOverviewLayout} from './pos-overview-layout';
import {addPosSalesReport} from './pos-sales-dialog';
import {addPosExchangeLayout} from './pos-exchange-layout';
import {markPosCheckout,newPosOrderId,posTelegramConfig,posTelegramMessage,sendPosTelegram} from './pos-telegram';
import {mergeStaffCheckout,mergeStaffPrint,staffDesk,staffSave,staffView,type SharedPosState} from './pos-staff-desk';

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
type StaffProduct={code:string;name:string;price:number;cost?:number;unit?:string};
type StaffBill={id:string;short:string;date:string;staffAccount?:string;checkoutKey?:string;total:number;
  items:{code:string;name:string;price:number;size:string;qty:number}[]};
type PosState={p:StaffProduct[];h:StaffBill[];ops:unknown;rev:number};
export const staffPaymentMethods=['Tiền mặt','Chuyển khoản','Kết hợp'] as const;
type StaffCheckout={key:string;items:{code:string;size:string;qty:number;price:number}[];
  method:typeof staffPaymentMethods[number];discount:number;transfer:number;customer:string;phone:string};

async function staffState() {
  const state=await readPosState() as PosState;
  if(!Array.isArray(state.p)||!Array.isArray(state.h)||!Number.isSafeInteger(state.rev))throw Error('POS');
  return state;
}

export async function staffPosCatalog(){
  const {p}=await staffState();
  return p.filter(item=>item.code&&item.name&&Number.isSafeInteger(item.price)&&item.price>=0)
    .map(({code,name,price})=>({code,name,price}));
}

export async function staffPosCheckout(actor:Account,input:StaffCheckout){
  const {p,h,ops,rev}=await staffState();
  const receipt=({short,date,total,items}:StaffBill)=>({short,date,total,items:items.map(({code,name,price,size,qty})=>({code,name,price,size,qty}))});
  const saved=h.find(bill=>bill.staffAccount===actor.id&&bill.checkoutKey===input.key);
  if(saved)return {receipt:receipt(saved)};
  const items=[];
  for(const line of input.items){
    const product=p.find(item=>item.code===line.code);
    if(!product||product.price!==line.price)return {error:'Giá hoặc danh mục đã thay đổi. Hãy tải lại quầy và chọn lại sản phẩm.',status:409};
    items.push({...product,qty:line.qty,size:line.size||'Không chọn'});
  }
  const subtotal=items.reduce((sum,item)=>sum+item.price*item.qty,0);
  const total=subtotal-input.discount;
  if(!Number.isSafeInteger(total)||total<0||input.method==='Kết hợp'&&(input.transfer<=0||input.transfer>=total))
    return {error:'Kiểm tra số tiền giảm giá hoặc chuyển khoản.',status:400};
  const now=new Date();
  const prefix='KL'+now.toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).split('-').reverse().join('')+'-';
  const last=h.reduce((max,bill)=>{
    const code=bill.short?.startsWith(prefix)?bill.short.slice(prefix.length):'';
    return /^\d+$/.test(code)?Math.max(max,Number(code)):max;
  },0);
  const bill={
    id:randomUUID(),short:prefix+String(last+1).padStart(3,'0'),date:now.toISOString(),staff:actor.display_name,
    staffAccount:actor.id,checkoutKey:input.key,items,subtotal,total,discount:input.discount,method:input.method,
    paid:total,phone:input.phone,customer:input.customer,
    ...(input.method==='Kết hợp'?{transfer:input.transfer,cash:total-input.transfer}:{}),
  };
  const body=JSON.stringify({p,h:[bill,...h],rev,ops});
  const response=await requestPos('/api/state','POST',Buffer.from(body));
  if(response.status===409)return {error:'Dữ liệu vừa đổi. Hãy bấm lưu lại để tiếp tục.',status:409};
  if(!response.ok)throw Error('POS');
  const confirmation=await response.json();
  if(!Number.isSafeInteger(confirmation.rev)||confirmation.rev<=rev)throw Error('POS');
  const config=posTelegramConfig();
  const message=config?posTelegramMessage(body,bill.id):null;
  if(config&&message)after(async()=>{await sendPosTelegram(config,message);});
  return {receipt:receipt(bill)};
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
        !['/api/state','/api/printer','/api/print-jobs','/api/record-print'].includes(path)) return fail(403);
  } else if(req.method!=='GET'||!/^\/$|^\/api\/(state|agent-status|printer|print-jobs\/[a-f0-9]{32})$/.test(path)) return fail(404);
  const actor=await currentUser();
  if(!actor||actor.role==='manager') return fail(403);
  if(Number(req.headers.get('content-length'))>20971520) return fail(413);
  let body=write?Buffer.from(await req.arrayBuffer()):undefined;
  if(body && body.length>20971520) return fail(413);
  try {
    if(path==='/api/record-print'){
      if(actor.role!=='staff'||!body||body.length>1024)return fail(403);
      const {id,requestedAt}=JSON.parse(body.toString('utf8'));
      if(typeof id!=='string'||!id||id.length>100||typeof requestedAt!=='string'||
        !Number.isFinite(Date.parse(requestedAt))||Math.abs(Date.now()-Date.parse(requestedAt))>120000)return fail(400);
      for(let attempt=0;attempt<3;attempt++){
        const state=await readPosState() as SharedPosState;
        if(!Array.isArray(state.h)||!Number.isSafeInteger(state.rev))return fail(502);
        const bill=state.h.find(row=>row.id===id);
        if(!bill)return fail(404);
        const prior=bill.printRequests??[];
        if(!Array.isArray(prior)||prior.some(value=>typeof value!=='string'))return fail(502);
        if(prior.includes(requestedAt))return Response.json(staffView(state),{headers});
        const requests=[...prior,requestedAt];
        const next={...state,h:state.h.map(row=>row.id===id?{...row,printRequests:requests}:row)};
        const response=await requestPos('/api/state','POST',Buffer.from(JSON.stringify(next)));
        if(response.status===409)continue;
        if(!response.ok)return fail(502);
        const saved=await response.json();
        if(!Number.isSafeInteger(saved.rev)||saved.rev<=state.rev)return fail(502);
        return Response.json(staffView({...next,rev:saved.rev}),{headers});
      }
      console.warn('POS nhân viên: xung đột khi ghi lệnh in riêng.');
      return fail(409);
    }
    const orderId=req.headers.get('x-pos-new-order');
    const notification=write&&path==='/api/state'&&body?posTelegramConfig():null;
    let previous:unknown;
    let staffSubmitted:SharedPosState|undefined;
    let staffCommitted:SharedPosState|undefined;
    let merged=false;
    if(actor.role==='staff'&&path==='/api/state'){
      const state=await readPosState() as SharedPosState;
      previous=state;
      if(!Array.isArray(state.h)||!Array.isArray(state.p)||!Number.isSafeInteger(state.rev))return fail(502);
      if(!write)return Response.json(staffView(state),{headers});
      try{
        if(!body)return fail(400);
        const submitted=JSON.parse(body.toString('utf8')) as SharedPosState|null;
        if(!submitted)return fail(400);
        staffSubmitted=submitted;
        const checked=submitted.rev===state.rev?submitted:mergeStaffCheckout(state,submitted)??mergeStaffPrint(state,submitted);
        if(!checked){console.warn('POS nhân viên: xung đột trước khi lưu.');return fail(409);}
        merged=checked!==submitted;
        staffCommitted=staffSave(state,checked,actor.display_name);
        body=Buffer.from(JSON.stringify(staffCommitted));
      }catch(error){
        const code=error instanceof Error?error.message:'';
        const reason=['revision','state','bill','locked','status','print','missing exchange','identity','date',
          'exchange','items','catalog','total','exchange total','deleted bill','held'].includes(code)?code:'invalid';
        console.warn('POS nhân viên: từ chối dữ liệu lưu (%s).',reason);
        return fail(403);
      }
    }
    if(notification&&!orderId&&previous===undefined){
      try{previous=await readPosState();}
      catch{console.warn('Telegram POS: chưa đối chiếu được đơn mới.');}
    }
    let upstream=await requestPos(path,req.method,body);
    if(upstream.status===409&&staffSubmitted){
      const latest=await readPosState() as SharedPosState;
      const checked=mergeStaffCheckout(latest,staffSubmitted)??mergeStaffPrint(latest,staffSubmitted);
      if(checked){
        previous=latest;
        staffCommitted=staffSave(latest,checked,actor.display_name);
        body=Buffer.from(JSON.stringify(staffCommitted));
        upstream=await requestPos(path,req.method,body);
        merged=true;
      }
      if(upstream.status===409)console.warn('POS nhân viên: quầy cập nhật trong lúc lưu.');
    }
    if(upstream.status===503) return fail(503);
    if(path==='/') {
      if(!upstream.ok) return fail(502);
      const html=(await upstream.text()).replaceAll("'/api/","'/api/quay?path=/api/")
        .replace('href="/logout"','target="_top" href="/"').replace('>Đăng xuất</a>','>Về ERP</a>');
      const base=addCheckoutSizes(markPosCheckout(html));
      const content=actor.role==='staff'?staffDesk(addPosExchangeLayout(base)):
        addPosExchangeLayout(addPosSalesReport(addPosOverviewLayout(base)));
      return new Response(content,{headers:{...headers,'Content-Type':'text/html; charset=utf-8',
        'Content-Security-Policy':"default-src 'none'; frame-ancestors 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob: 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'"}});
    }
    if(!upstream.headers.get('content-type')?.includes('application/json')) return fail(502);
    if(upstream.ok&&merged&&staffCommitted){
      const confirmation=await upstream.json();
      if(!Number.isSafeInteger(confirmation.rev)||confirmation.rev<=staffCommitted.rev)return fail(502);
      if(notification&&body){
        const payload=body.toString('utf8');
        const id=orderId||newPosOrderId(previous,payload);
        const message=id?posTelegramMessage(payload,id):null;
        if(message)after(async()=>{await sendPosTelegram(notification,message);});
      }
      return Response.json({...confirmation,erpStaffState:staffView({...staffCommitted,rev:confirmation.rev})},{headers});
    }
    if(upstream.status===200&&notification&&body){
      const payload=body.toString('utf8');
      const id=orderId||newPosOrderId(previous,payload);
      const message=id?posTelegramMessage(payload,id):null;
      if(message)after(async()=>{await sendPosTelegram(notification,message);});
    }
    return new Response(upstream.body,{status:upstream.status,headers:{...headers,'Content-Type':'application/json'}});
  } catch {return fail(502);}
}
export const GET=relay;
export const POST=relay;
