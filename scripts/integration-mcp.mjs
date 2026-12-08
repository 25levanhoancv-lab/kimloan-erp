import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import * as z from 'zod/v4';

const address = new URL(process.env.KIMLOAN_SYNC_URL ?? 'http://127.0.0.1:3105');
if (address.protocol !== 'http:' || !['127.0.0.1','localhost'].includes(address.hostname) || address.username || address.password) {
  throw new Error('MCP chỉ kết nối ERP cục bộ.');
}
const token = process.env.KIMLOAN_SYNC_TOKEN;
if (!/^[a-zA-Z0-9_-]{40,128}$/.test(token ?? '')) throw new Error('MCP chưa có thông tin xác thực cục bộ.');

const server = new McpServer({ name:'kimloan-erp-tuy-loan',version:'1.0.0' });
const batchSchema=z.object({
  version:z.literal(1),branch:z.literal('tuy-loan'),batchId:z.string().min(1).max(120),
  kind:z.enum(['products','receipt','sale_day','sale_period','count','opening','stock_reference','price_history','expense','revenue','profit_reference']),
  records:z.array(z.object({externalId:z.string().min(1).max(120),sourceRef:z.string().min(1).max(300),data:z.record(z.string(),z.unknown())})).min(1).max(250),
});
async function call(id,body) {
  const url=new URL('/api/tich-hop',address);
  if(id) url.searchParams.set('id',id);
  const response=await fetch(url,{method:body?'POST':'GET',
    headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(30000)});
  const result=await response.json();
  // MCP receives only state and counts. The owner reads actual amounts and rows inside ERP.
  const content=response.ok ? { id:result.id,status:result.status,kind:result.kind,ready:result.ready,duplicates:result.duplicates,held:result.held,errors:result.errors }
    : { error:response.status,message:'ERP từ chối yêu cầu. Hãy kiểm tra ở máy cục bộ.' };
  return { isError:!response.ok,content:[{type:'text',text:JSON.stringify(content)}] };
}
server.registerTool('gui_lo_kimloan',{
  description:'Đưa một lô dữ liệu có nguồn của chi nhánh Túy Loan vào hàng chờ ERP. Dùng đúng mã tham chiếu và để thiếu khi chưa xác định. Kiệt duyệt trong ERP.',
  inputSchema:{batch:batchSchema}, annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:false},
},async ({batch})=>call(null,{op:'stage',batch}));
server.registerTool('xem_trang_thai_lo_kimloan',{
  description:'Đọc trạng thái và số dòng của một lô đã gửi qua MCP.',
  inputSchema:{id:z.string().regex(/^[1-9][0-9]{0,18}$/)},
  annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
},async ({id})=>call(id));
await server.connect(new StdioServerTransport());
