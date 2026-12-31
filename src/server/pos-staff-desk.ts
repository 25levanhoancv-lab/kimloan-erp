import 'server-only';
import {isDeepStrictEqual} from 'node:util';

type Row=Record<string,unknown>;
type Item=Row & {code:string;price:number;qty:number;size:string};
type Bill=Row & {id:string;items:Item[]};
export type SharedPosState={rev:number;p:Item[];h:Bill[];ops?:Row};
const editableBillFields=['status','reason','reversedAt','exchangeTo','printRequests'];
const object=(value:unknown):value is Row=>!!value&&typeof value==='object'&&!Array.isArray(value);

function stripCost(value:unknown):unknown{
  if(Array.isArray(value))return value.map(stripCost);
  if(!object(value))return value;
  return Object.fromEntries(Object.entries(value).filter(([key])=>!['cost','staffAccount','checkoutKey'].includes(key))
    .map(([key,entry])=>[key,stripCost(entry)]));
}

function redact<T>(value:T){return stripCost(value) as T;}

export function staffView(state:SharedPosState){
  return {rev:state.rev,p:redact(state.p),h:redact(state.h),ops:{heldOrders:redact(state.ops?.heldOrders??[])}};
}

export function mergeStaffCheckout(before:SharedPosState,input:SharedPosState){
  if(!Number.isSafeInteger(input.rev)||input.rev>=before.rev||!Array.isArray(input.h)||!input.h.length)return null;
  const visible=staffView(before);
  const [head,...history]=input.h;
  if(!head?.id||head.status||head.exchangeFrom||before.h.some(bill=>bill.id===head.id)||
    !isDeepStrictEqual(input.p,visible.p)||!isDeepStrictEqual(input.ops?.heldOrders??[],visible.ops.heldOrders))return null;
  const existing=new Map(visible.h.map(bill=>[bill.id,bill]));
  if(new Set(history.map(bill=>bill?.id)).size!==history.length||
    !history.every(bill=>isDeepStrictEqual(existing.get(bill?.id),bill)))return null;
  if(history.length===visible.h.length)return null;
  return {...input,rev:before.rev,h:[head,...visible.h]};
}

export function mergeStaffPrint(before:SharedPosState,input:SharedPosState){
  if(!Number.isSafeInteger(input.rev)||input.rev>=before.rev||!Array.isArray(input.h))return null;
  const visible=staffView(before);
  if(!isDeepStrictEqual(input.p,visible.p)||!isDeepStrictEqual(input.ops?.heldOrders??[],visible.ops.heldOrders))return null;
  const current=new Map(visible.h.map(bill=>[bill.id,bill]));
  const seen=new Set<string>();
  let change:{id:string;requests:string[]}|undefined;
  for(const bill of input.h){
    if(!bill?.id||seen.has(bill.id))return null;
    seen.add(bill.id);
    const saved=current.get(bill.id);
    if(!saved)return null;
    if(isDeepStrictEqual(saved,bill))continue;
    const {printRequests:latest,staff:_savedStaff,...savedBill}=saved;
    const {printRequests:incoming,staff:_incomingStaff,...incomingBill}=bill;
    if(!isDeepStrictEqual(savedBill,incomingBill))return null;
    if(isDeepStrictEqual(latest,incoming))continue;
    if(change||!Array.isArray(incoming)||
      !incoming.length||!incoming.every(request=>typeof request==='string'))return null;
    if(latest!==undefined&&(!Array.isArray(latest)||!latest.every(request=>typeof request==='string')))return null;
    const known:string[]=Array.isArray(latest)?latest:[];
    const older=incoming.slice(0,-1);
    if(!older.every((request,index)=>request===known[index]))return null;
    const request=incoming.at(-1) as string;
    if(!Number.isFinite(Date.parse(request))||Math.abs(Date.now()-Date.parse(request))>600000)return null;
    change={id:bill.id,requests:known.includes(request)?known:[...known,request]};
  }
  if(!change)return null;
  return {...input,rev:before.rev,h:visible.h.map(bill=>bill.id===change.id
    ?{...bill,printRequests:change.requests}:bill)};
}

function restoreLines(value:unknown,catalog:Item[]){
  if(!Array.isArray(value)||!value.length||value.length>100)throw Error('items');
  return value.map((line:Item)=>{
    const source=catalog.find(item=>item.code===line?.code&&item.price===line.price);
    if(!source||!Number.isSafeInteger(line.qty)||line.qty<1||line.qty>999||
      typeof line.size!=='string'||line.size.length>40)throw Error('catalog');
    return {...source,size:line.size,qty:line.qty};
  });
}

export function staffSave(before:SharedPosState,input:SharedPosState,staff:string){
  if(input.rev!==before.rev)throw Error('revision');
  const visible=staffView(before);
  if(!isDeepStrictEqual(input.p,visible.p)||!Array.isArray(input.h)||
    input.h.length<before.h.length||input.h.length>before.h.length+1)throw Error('state');
  const history=new Map(before.h.map((bill,index)=>[bill.id,{original:bill,visible:visible.h[index]}]));
  const seen=new Set<string>();
  const h=input.h.map((bill,index)=>{
    if(!object(bill)||typeof bill.id!=='string'||!bill.id||seen.has(bill.id))throw Error('bill');
    seen.add(bill.id);
    const stored=history.get(bill.id);
    if(stored){
      if(isDeepStrictEqual(bill,stored.visible))return stored.original;
      const changed=new Set([...Object.keys(bill),...Object.keys(stored.visible)]);
      const patch:Row={};
      for(const key of changed){
        // Tên do máy chủ xác định lúc tạo đơn; quầy có thể vẫn giữ tên đã chọn.
        if(key==='staff')continue;
        if(isDeepStrictEqual(bill[key],stored.visible[key]))continue;
        if(!editableBillFields.includes(key)){
          // Chỉ ghi tên trường, không ghi giá trị hóa đơn.
          const field=/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(key)?key:'unknown';
          console.warn('POS nhân viên: trường hóa đơn bị khóa (%s).',field);
          throw Error('locked');
        }
        patch[key]=bill[key];
      }
      if('status' in patch&&(stored.original.status||patch.status!=='exchanged'))throw Error('status');
      if(('reason' in patch||'reversedAt' in patch||'exchangeTo' in patch)&&patch.status!=='exchanged')throw Error('status');
      if(patch.printRequests!==undefined&&(!Array.isArray(patch.printRequests)||patch.printRequests.some(date=>typeof date!=='string')))throw Error('print');
      if(patch.status==='exchanged'&&!input.h.some(row=>row.short===patch.exchangeTo&&row.exchangeFrom===(stored.original.short||bill.id)))throw Error('missing exchange');
      return {...stored.original,...patch};
    }
    if(index!==0||!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(bill.id)||
      typeof bill.short!=='string'||!/^KL\d{8}-\d+$/.test(bill.short)||before.h.some(row=>row.short===bill.short))throw Error('identity');
    const when=typeof bill.date==='string'?Date.parse(bill.date):NaN;
    if(!Number.isFinite(when)||Math.abs(Date.now()-when)>600000)throw Error('date');
    const parent=bill.exchangeFrom?before.h.find(row=>row.short===bill.exchangeFrom||row.id===bill.exchangeFrom):undefined;
    if(bill.exchangeFrom&&(!parent||parent.status))throw Error('exchange');
    const items=restoreLines(bill.items,[...(parent?.items??[]),...before.p]);
    const subtotal=items.reduce((sum,item)=>sum+item.price*item.qty,0);
    if(typeof bill.discount!=='number'||!Number.isSafeInteger(bill.discount)||bill.discount<0||bill.discount>subtotal||
      bill.total!==subtotal-bill.discount||bill.subtotal!==subtotal||bill.status)throw Error('total');
    const saved:Bill={...redact(bill),items,staff};
    if(parent){
      if(bill.exchangeCredit!==parent.total||bill.exchangeDiff!==Number(bill.total)-Number(parent.total)||
        !input.h.some(row=>row.id===parent.id&&row.exchangeTo===bill.short&&row.status==='exchanged'))throw Error('exchange total');
      saved.exchangeNew=restoreLines(bill.exchangeNew,before.p);
      saved.exchangeReturned=restoreLines(bill.exchangeReturned,parent.items);
    }
    return saved;
  });
  for(const id of history.keys())if(!seen.has(id))throw Error('deleted bill');
  const held=input.ops?.heldOrders??[];
  if(!Array.isArray(held)||held.length>100)throw Error('held');
  const originalHeld=Array.isArray(before.ops?.heldOrders)?before.ops.heldOrders:[];
  const heldOrders=held.map(row=>{
    if(!object(row))throw Error('held');
    const original=originalHeld.find(old=>isDeepStrictEqual(redact(old),row));
    if(original)return original;
    return {...redact(row),items:restoreLines(row.items,before.p)};
  });
  return {rev:before.rev,p:before.p,h,ops:{...before.ops,heldOrders}};
}

export function staffDesk(html:string){
  const locks=String.raw`<style>
body>nav button:disabled { opacity:.45; cursor:not-allowed; }
#catalog,#overview { display:none !important }
button[onclick^="reverseBill("] { display:none !important }
</style><script>
(() => {
  const original=tab;
  tab=function(id){
    if(id==='catalog'||id==='overview')return;
    return original.call(this,id);
  };
  for(const name of ['catalog','overview']){
    const button=document.querySelector('nav button[data-tab="'+name+'"]');
    if(button){
      button.disabled=true;
      button.title='Chỉ chủ dự án có quyền truy cập';
    }
  }
})();
</script>`;
  const withoutDefaults=html.replace(/let defaults=\[[\s\S]*?\];function api\(/,'let defaults=[];function api(');
  if(withoutDefaults===html)throw Error('Mẫu quầy nhân viên chưa tương thích.');
  const withSync=withoutDefaults.replace(
    /rev=api\('POST',\{rev,p,h,ops\}(,newOrderId)?\)\.rev/,
    (_match,orderArg:string|undefined)=>`const committed=api('POST',{rev,p,h,ops}${orderArg??''});rev=committed.rev;if(committed.erpStaffState){h=committed.erpStaffState.h;p=committed.erpStaffState.p;ops=committed.erpStaffState.ops}`,
  );
  const printSave="if(currentBill.id!=='TEST'){let b=h.find(x=>x.id===currentBill.id);if(b){let old=b.printRequests||[];b.printRequests=[...old,new Date().toISOString()];try{persist()}catch(e){b.printRequests=old;return}}}";
  const withPrint=withSync.replace('function printBill(){if(!currentBill)return;'+printSave,()=>`async function printBill(){
    if(!currentBill||printBill.pending)return;
    const selected=currentBill;
    if(selected.id!=='TEST'){
      printBill.pending=true;
      try{
        const requestedAt=new Date().toISOString();
        const result=await fetch('/api/quay?path=/api/record-print',{
          method:'POST',headers:{'Content-Type':'application/json','X-POS':'1'},
          body:JSON.stringify({id:selected.id,requestedAt})
        });
        if(!result.ok)throw Error('print');
        const saved=await result.json();
        if(currentBill!==selected||!$('modal').open)return;
        if(saved.rev>=rev){
          rev=saved.rev;
          h=saved.h;
          p=saved.p;
          ops=saved.ops;
        }
      }catch{alert('Chưa ghi nhận được lệnh in. Hãy bấm In lại.');return;}
      finally{printBill.pending=false;}
    }`);
  return /<\/body\s*>/i.test(withPrint)
    ?withPrint.replace(/<\/body\s*>/i,()=>locks+'</body>')
    :withPrint+locks;
}
