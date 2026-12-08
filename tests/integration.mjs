import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium } from 'playwright';
import pg from 'pg';

const address=process.env.KIMLOAN_SYNC_URL;
const token=process.env.KIMLOAN_SYNC_TOKEN;
const qa=process.env.KIMLOAN_DB_NAME;
assert.match(qa??'',/^kimloan_qa_[0-9_]+$/);
assert.ok(token&&address);
const prefix='SYNC-'+randomBytes(4).toString('hex');
const sku=prefix+'-SKU';
const browser=await chromium.launch({headless:true});
const owner=await browser.newContext();
const manager=await browser.newContext();
const db=new pg.Client({host:'127.0.0.1',port:Number(process.env.KIMLOAN_DB_PORT),user:'kimloan',database:qa,password:process.env.KIMLOAN_DB_PASSWORD});
const mcp=new Client({name:'kimloan-local-fixture',version:'1.0.0'});
const transport=new StdioClientTransport({command:process.execPath,args:['scripts/integration-mcp.mjs'],
  env:{KIMLOAN_SYNC_URL:address,KIMLOAN_SYNC_TOKEN:token},stderr:'pipe'});
transport.stderr?.resume();
const item=(externalId,data)=>({externalId:prefix+'-'+externalId,sourceRef:'Dữ liệu giả lập QA',data});
const batch=(label,kind,records)=>({version:1,branch:'tuy-loan',batchId:prefix+'-'+label,kind,records});
async function login(context,username,password){
  const page=await context.newPage();
  await page.goto(address+'/dang-nhap');
  await page.getByLabel('Tên đăng nhập').fill(username);
  await page.getByLabel('Mật khẩu',{exact:true}).fill(password);
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await page.getByRole('heading',{name:'Tổng quan',exact:true}).waitFor();
  return page;
}
async function request(context,data,status=200,id='',bearer=null,origin=address){
  const target=address+'/api/tich-hop'+(id?'?id='+id:'');
  const headers={...(data?{Origin:origin}:{}),...(bearer?{Authorization:'Bearer '+bearer}:{})};
  const raw=data?await context.request.post(target,{headers,data}):await context.request.get(target,{headers});
  const result=await raw.json();
  assert.equal(raw.status(),status,JSON.stringify(result));
  return result;
}
const stage=(payload)=>request(owner,{op:'stage',batch:payload});
const view=(id)=>request(owner,null,200,id);
const commit=async (id,code=200)=>request(owner,{op:'apply',id,token:(await view(id)).preview.token},code);
const catalog=async()=> (await db.query('SELECT id,version FROM products WHERE sku=$1',[sku])).rows[0];
try{
  await db.connect();
  const page=await login(owner,'kiet-test',process.env.KIMLOAN_OWNER_PASSWORD);
  await login(manager,'quan-ly-test',process.env.KIMLOAN_MANAGER_PASSWORD);
  const anon=await browser.newContext();
  await request(anon,null,401);
  await request(manager,null,403);
  await request(anon,{op:'apply',id:'1',token:'wrong'},403,'',token);
  await request(anon,null,401,'1','A'.repeat(43));
  console.log('PASS Xác thực, vai trò chủ dự án và tách quyền gửi MCP khỏi quyền xác nhận.');

  const payload=batch('catalog','products',[item('new-sku',{sku,name:'Sản phẩm giả lập',unit:'Cái',retailPrice:'0'})]);
  await request(owner,{op:'stage',batch:payload},403,'',null,'http://example.invalid');
  const staged=await stage(payload);
  assert.equal(staged.ready,1);
  assert.equal(await catalog(),undefined);
  assert.equal((await stage(payload)).id,staged.id);
  await request(owner,{op:'stage',batch:{...payload,records:[item('changed',{sku})]}},409);
  await request(anon,null,404,staged.id,token);
  const browserPath=address+'/cai-dat';
  await page.goto(browserPath);
  await page.getByRole('heading',{name:'Tiếp nhận dữ liệu từ ChatGPT'}).waitFor();
  await page.getByRole('button',{name:'Xem lô đã nhận'}).click();
  await page.getByRole('button',{name:payload.batchId,exact:true}).click();
  await page.getByText('Sẵn sàng xem xét.',{exact:true}).waitFor();
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Xác nhận lô',exact:true}).click();
  await page.getByText('Đã xử lý lô.',{exact:true}).waitFor();
  assert.ok(await catalog());
  const prices=(await db.query('SELECT purchase_price,retail_price FROM product_prices WHERE product_id=$1',[(await catalog()).id])).rows[0];
  assert.deepEqual(prices,{purchase_price:null,retail_price:'0'});
  const dup=await stage({...payload,batchId:prefix+'-copy'});
  assert.equal(dup.duplicates,1);
  const conflict=await stage({...payload,batchId:prefix+'-conflict',records:[item('new-sku',{sku,name:'Không tự ghi đè',unit:'Cái'})]});
  assert.equal(conflict.errors,1);
  await commit(conflict.id,409);
  const update=await stage(batch('price-update','products',[item('price-change',{sku,expectedVersion:'1',purchasePrice:'8000',retailPrice:'12000'})]));
  assert.equal(update.ready,1);
  await commit(update.id);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM product_prices WHERE product_id=$1',[(await catalog()).id])).rows[0].n,2);
  console.log('PASS Xem trước từ giao diện, chống lặp lô và bản ghi, giữ giá thiếu, lịch sử và khóa phiên bản.');

  async function stock(data,expected=200){
    const response=await owner.request.post(address+'/api/kho',{headers:{Origin:address},data});
    assert.equal(response.status(),expected,await response.text());
  }
  await stock({op:'opening',version:null,start:'2026-11-01T08:00',reason:'QA',lines:[{sku,quantity:'10'}]});
  const receipt=batch('receipt','receipt',[item('r1',{code:prefix+'-r',start:'2026-11-02T10:00',lines:[{sku,quantity:'3',price:'8000'}]})]);
  const rec=await stage(receipt);
  assert.equal(rec.totals.amount,'24000');
  await commit(rec.id);
  const day=await stage(batch('sale','sale_day',[item('s1',{code:prefix+'-s',day:'2026-11-03',time:'10:00',lines:[{sku,quantity:'4',price:'12000'}]})]));
  await commit(day.id);
  const period=await stage(batch('period','sale_period',[item('p1',{code:prefix+'-p',start:'2026-11-03T00:00',end:'2026-11-04T00:00',lines:[{sku,quantity:'6',price:'12000'}]})]));
  assert.equal(period.totals.quantity,'2');
  await commit(period.id);
  const results=await owner.request.get(address+'/api/kho?view=inventory&q='+sku);
  assert.equal((await results.json()).items[0].quantity,'7');
  const count=await stage(batch('count','count',[item('c1',{code:prefix+'-c',start:'2026-11-05T09:00',lines:[{sku,quantity:'7'}]})]));
  await commit(count.id);
  const bad=await stage(batch('invalid','receipt',[item('bad',{code:prefix+'-bad',start:'2026-11-06T10:00',lines:[{sku:'KHONG-CO',quantity:'1',price:'10'}]})]));
  assert.equal(bad.errors,1);
  await commit(bad.id,409);
  console.log('PASS Nhập hàng, bán theo ngày/kỳ, kiểm kê, số tồn và chặn mã không có.');

  for(const [kind,data] of [['expense',{type:'investment',amount:'80000'}],['revenue',{date:'2026-11-02',cash:'0'}],['stock_reference',{sku,sourceValue:'7'}]]){
    const hold=await stage(batch(kind,kind,[item(kind,data)]));
    assert.equal(hold.held,1);
    await commit(hold.id,409);
  }
  console.log('PASS Chi phí, doanh thu và số tồn nguồn giữ ở hàng chờ, phân biệt thiếu với 0.');

  await mcp.connect(transport);
  const tools=await mcp.listTools();
  assert.equal(tools.tools.length,2);
  const stagedTool=await mcp.callTool({name:'gui_lo_kimloan',arguments:{batch:batch('mcp','products',[item('mcp-product',{sku:prefix+'-MCP',name:'Mẫu MCP',unit:'Cái'})])}});
  assert.equal(stagedTool.isError,false);
  const sent=JSON.parse(stagedTool.content[0].text);
  assert.equal(sent.ready,1);
  assert.equal(Object.hasOwn(sent,'totals'),false);
  const status=await mcp.callTool({name:'xem_trang_thai_lo_kimloan',arguments:{id:sent.id}});
  assert.equal(JSON.parse(status.content[0].text).status,'draft');
  assert.equal((await view(sent.id)).audit[0].channel,'mcp');
  assert.equal((await db.query('SELECT 1 FROM products WHERE sku=$1',[prefix+'-MCP'])).rowCount,0);
  await commit(sent.id);
  console.log('PASS MCP stdio gửi bản nháp, tra cứu trạng thái và xác nhận riêng trong ERP.');
} finally {
  await mcp.close();
  await browser.close();
  await db.end();
}
