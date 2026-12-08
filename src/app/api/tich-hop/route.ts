import { createHash, timingSafeEqual } from 'node:crypto';
import { currentUser } from '../../../server/auth';
import { apply, batchView, listBatches, refresh, stage } from '../../../server/integration';
import { check, record, StockError } from '../../../server/stock-input';

export const runtime='nodejs';
export const dynamic='force-dynamic';

function response(value:unknown,status=200) {
  return Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
}
async function principal(request:Request) {
  const host=request.headers.get('host')??'';
  check(/^(127\.0\.0\.1|localhost):[0-9]{1,5}$/.test(host),'Điểm tiếp nhận chỉ phục vụ cục bộ.',403);
  const database=process.env.KIMLOAN_DB_NAME??'kimloan';
  check(/^kimloan_(qa_[0-9_]+|business_tuy_loan)$/.test(database),
    'Điểm chuyển dữ liệu chỉ mở trên cơ sở dữ liệu thử riêng hoặc đích kinh doanh đã chỉ định.',503);
  check(database!=='kimloan_business_tuy_loan','Tích hợp và chuyển lịch sử đang tạm dừng.',503);
  const auth=request.headers.get('authorization');
  if(auth){
    const key=process.env.KIMLOAN_SYNC_TOKEN_HASH??'';
    const match=/^Bearer ([a-zA-Z0-9_-]{40,128})$/.exec(auth);
    check(/^[0-9a-f]{64}$/.test(key)&&match,'Kết nối tích hợp chưa được cấp quyền.',401);
    const received=createHash('sha256').update(match[1]).digest();
    check(timingSafeEqual(received,Buffer.from(key,'hex')),'Kết nối tích hợp chưa được cấp quyền.',401);
    return null;
  }
  const user=await currentUser();
  check(user,'Cần đăng nhập.',401);
  check(user.role==='owner','Chỉ tài khoản chủ dự án được xem và xác nhận lô nhập.',403);
  if(request.method==='POST') check(request.headers.get('origin')==='http://'+host,'Nguồn yêu cầu không hợp lệ.',403);
  return user;
}
async function body(request:Request) {
  const max=512*1024;
  check(request.headers.get('content-type')?.split(';')[0]==='application/json','Chỉ nhận JSON.',415);
  check(Number(request.headers.get('content-length')??0)<=max,'Tệp JSON vượt 512 KB.',413);
  const reader=request.body?.getReader();
  check(reader,'Yêu cầu thiếu dữ liệu.');
  const parts:Uint8Array[]=[];
  let total=0;
  try {
    for(;;){
      const {value,done}=await reader.read();
      if(done) break;
      total+=value.byteLength;
      if(total>max){await reader.cancel();throw new StockError('Tệp JSON vượt 512 KB.',413);}
      parts.push(value);
    }
  } finally { reader.releaseLock(); }
  try { return record(JSON.parse(Buffer.concat(parts).toString('utf8'))); }
  catch { throw new StockError('JSON không hợp lệ.'); }
}
function failure(error:unknown){
  if(error instanceof StockError) return response({message:error.message},error.status);
  const code=(error as {code?:string}|null)?.code;
  if(code==='23505') return response({message:'Dữ liệu trùng hoặc thay đổi trong lúc ghi. Hãy xem trước lại.'},409);
  console.error('Tích hợp cục bộ:',code??(error instanceof Error?error.name:'unknown'));
  return response({message:'Không hoàn thành yêu cầu. Dữ liệu giao dịch chưa thay đổi.'},500);
}
export async function GET(request:Request){
  try {
    const actor=await principal(request);
    const id=new URL(request.url).searchParams.get('id');
    if(id) {
      const detail=await batchView(id,actor);
      return response(actor ? { ...detail, applyEnabled: businessApplyEnabled() } : detail);
    }
    check(actor,'Kết nối tích hợp chỉ được tra cứu lô theo mã.',403);
    return response({items:await listBatches()});
  } catch(error){return failure(error);}
}
function businessApplyEnabled(){
  return process.env.KIMLOAN_DB_NAME!=='kimloan_business_tuy_loan'||process.env.KIMLOAN_ALLOW_BUSINESS_APPLY==='1';
}
export async function POST(request:Request){
  try {
    const actor=await principal(request);
    const data=await body(request);
    if(data.op==='stage') return response(await stage(data.batch,actor,actor?'json':'mcp'));
    check(actor,'Kết nối tích hợp chỉ được gửi bản nháp.',403);
    if(data.op==='refresh') return response(await refresh(data.id,actor));
    if(data.op==='apply') {
      check(businessApplyEnabled(),'Đích kinh doanh đang ở chế độ xem trước.',403);
      return response(await apply(data.id,data.token,actor));
    }
    throw new StockError('Thao tác chưa được hỗ trợ.');
  } catch(error){return failure(error);}
}
