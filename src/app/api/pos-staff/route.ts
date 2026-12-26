import {z} from 'zod';
import {currentUser} from '../../../server/auth';
import {hasSameOrigin} from '../../../lib/request-origin';
import {staffPaymentMethods,staffPosCatalog,staffPosCheckout} from '../../../server/pos-proxy';

const checkout=z.object({
 key:z.uuid(),
 items:z.array(z.object({code:z.string().min(1).max(60),size:z.string().trim().max(20),qty:z.number().int().min(1).max(999),price:z.number().int().nonnegative()})).min(1).max(100),
 discount:z.number().int().nonnegative(),transfer:z.number().int().nonnegative(),
 method:z.enum(staffPaymentMethods),
 customer:z.string().trim().max(120),phone:z.string().trim().max(24),
}).strict();

export async function GET(){
 if((await currentUser())?.role!=='staff')return new Response(null,{status:403});
 try{return Response.json({products:await staffPosCatalog()},{headers:{'Cache-Control':'private, no-store'}});}
 catch{return Response.json({error:'Chưa kết nối được POS.'},{status:502});}
}

export async function POST(request:Request){
 const actor=await currentUser();
 if(actor?.role!=='staff'||!hasSameOrigin(request.headers))return new Response(null,{status:403});
 if(Number(request.headers.get('content-length'))>65536)return new Response(null,{status:413});
 const raw=await request.text();
 if(raw.length>65536)return new Response(null,{status:413});
 const data=checkout.safeParse(await Promise.resolve(raw).then(JSON.parse).catch(()=>null));
 if(!data.success)return Response.json({error:'Thông tin đơn hàng không hợp lệ.'},{status:400});
 try{
   const result=await staffPosCheckout(actor,data.data);
   return 'receipt' in result?Response.json(result):Response.json({error:result.error},{status:result.status});
 }catch{
   return Response.json({error:'Chưa xác nhận được kết quả lưu. Hãy bấm lưu lại trên cùng đơn này.'},{status:502});
 }
}
