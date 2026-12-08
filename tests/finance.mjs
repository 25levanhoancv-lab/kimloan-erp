import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import pg from 'pg';
import {randomBytes} from 'node:crypto';
const dbname=process.env.KIMLOAN_DB_NAME;
assert.match(dbname,/^kimloan_qa_/);
const db=new pg.Client({host:'127.0.0.1',port:55435,user:'kimloan',database:dbname,password:process.env.KIMLOAN_DB_PASSWORD});
const url=process.env.KIMLOAN_TEST_URL??'http://127.0.0.1:3114';
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
const token=randomBytes(4).toString('hex');
const date=process.env.KIMLOAN_FINANCE_TEST_DATE??'2026-12-05';
const at=(hours)=>date+' '+hours+':00+07';
const browser=await chromium.launch({headless:true});
async function login(user,password){
  const page=await browser.newPage();
  await page.goto(url+'/dang-nhap');
  await page.getByLabel('Tên đăng nhập').fill(user);
  await page.getByLabel('Mật khẩu',{exact:true}).fill(password);
  await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await page.getByRole('heading',{name:'Tổng quan',exact:true}).waitFor();
  return page;
}
try {
  await db.connect();
  const owner=await login('kiet-test',process.env.KIMLOAN_OWNER_PASSWORD);
  const manager=await login('quan-ly-test',process.env.KIMLOAN_MANAGER_PASSWORD);
  const endpoint=url+'/api/tai-chinh';
  assert.equal((await manager.request.get(endpoint)).status(),403);
  const settings=await (await owner.request.get(url+'/api/kho?op=settings')).json();
  const managerId=settings.managers[0].id;
  const permission=(name,enabled)=>owner.request.post(url+'/api/kho',{headers:{Origin:url},data:{op:'grant',user:managerId,permission:name,enabled}});
  assert.equal((await permission('expenseRead',true)).status(),200);
  assert.equal((await manager.request.get(endpoint)).status(),200);
  assert.equal((await manager.request.get(endpoint+'?so=doanh-thu')).status(),403);
  assert.equal((await manager.request.get(endpoint+'?xuat=1')).status(),403);
  assert.equal((await manager.request.post(endpoint,{headers:{Origin:url},data:{kind:'investment',date,amount:'1',description:'Mẫu',category:'Mẫu',payer:'Mẫu'}})).status(),403);
  assert.equal((await permission('expenseRead',false)).status(),200);
  assert.equal((await manager.request.get(endpoint)).status(),403);
  const post=(data,origin=url)=>owner.request.post(endpoint,{headers:{Origin:origin},data});
  assert.equal((await post({kind:'revenue',date,cash:'150000',transfer:'230000'},'http://example.invalid')).status(),403);
  assert.equal((await post({kind:'revenue',date,cash:'150000'})).status(),400);
  const revenues=await Promise.all([post({kind:'revenue',date,cash:'150000',transfer:'230000'}),post({kind:'revenue',date,cash:'150000',transfer:'230000'})]);
  assert.deepEqual(revenues.map(r=>r.status()).sort(),[200,409]);
  await owner.goto(url+'/chi-phi');
  await owner.getByRole('button',{name:'+ Thêm khoản chi',exact:true}).click();
  await owner.getByLabel('Ngày phát sinh',{exact:true}).fill(date);
  await owner.getByLabel('Hạng mục',{exact:true}).fill('TSCĐ QA '+token);
  await owner.getByLabel('Nội dung',{exact:true}).fill('Dữ liệu giả lập '+token);
  await owner.getByLabel('Người chi',{exact:true}).fill('Kiểm thử');
  await owner.getByLabel('Số tiền (VNĐ)',{exact:true}).fill('19000');
  await owner.getByRole('button',{name:'Lưu bản ghi'}).click();
  await owner.getByText('Đã lưu bản ghi.',{exact:true}).waitFor();
  const response=await owner.request.get(endpoint+'?q='+token);
  const [investment]=await response.json();
  assert.equal(investment.amount,'19000');
  assert.equal((await post({id:investment.id,version:investment.version,kind:'investment',date,amount:'20000',description:investment.description,category:investment.category,payer:investment.payer})).status(),200);
  assert.equal((await post({id:investment.id,version:investment.version,kind:'investment',date,amount:'21000',description:investment.description,category:investment.category,payer:investment.payer})).status(),409);
  const history=await (await owner.request.get(endpoint+'?lich-su='+investment.id)).json();
  assert.equal(history.length,2);
  assert.equal(history[0].before_data.amount,'19000');
  assert.equal((await post({kind:'operating',date,amount:'10000',description:'Chi hoạt động giả lập',category:'Chi phí QA',payer:'Kiểm thử'})).status(),200);
  for(const group of ['payer','category','kind']) {
    const response=await owner.request.get(endpoint+'?tong-hop='+group+'&tu='+date+'&den='+date);
    assert.equal(response.status(),200);
    const entries=await response.json();
    assert.equal(entries.reduce((sum,row)=>sum+BigInt(row.total),0n),30000n);
  }
  const workbook=await owner.request.get(endpoint+'?so=doanh-thu&xuat=1&tu='+date+'&den='+date);
  assert.equal(workbook.status(),200);
  assert.equal((await workbook.body()).subarray(0,2).toString(),'PK');
  const [[user],[product]]=await Promise.all([
    db.query("SELECT id FROM users WHERE username='kiet-test'").then(r=>r.rows),
    db.query("INSERT INTO products(sku,name,unit) VALUES($1,'Sản phẩm QA tài chính','Cái') RETURNING id",['QA-FIN-'+token]).then(r=>r.rows)
  ]);
  await db.query("INSERT INTO warehouse_clock(opened_at) VALUES('2026-01-01 00:00+07') ON CONFLICT DO NOTHING");
  await db.query('INSERT INTO opening_stock(product_id,quantity) VALUES($1,0)',[product.id]);
  for (const [kind,hour,quantity,price] of [['receipt','08','10','60000'],['sale_day','09','4','100000']]) {
    const {rows:[doc]}=await db.query('INSERT INTO stock_documents(kind,code,starts_at,actor_id) VALUES($1,$2,$3,$4) RETURNING id',[kind,token+'-'+kind,at(hour),user.id]);
    await db.query('INSERT INTO stock_document_lines(document_id,version,product_id,quantity,unit_price) VALUES($1,1,$2,$3,$4)',[doc.id,product.id,quantity,price]);
  }
  await owner.goto(url+'/loi-nhuan?tu='+date+'&den='+date);
  const metrics=await owner.locator('dl').innerText();
  for(const value of ['400.000','240.000','160.000','380.000','140.000','20.000','110.000']) assert.ok(metrics.includes(value),value);
  const extra=(await db.query("INSERT INTO stock_documents(kind,code,starts_at,actor_id) VALUES('receipt',$1,$2,$3) RETURNING id",[token+'-receipt-price-change',date+' 08:30:00+07',user.id])).rows[0];
  await db.query('INSERT INTO stock_document_lines(document_id,version,product_id,quantity,unit_price) VALUES($1,1,$2,5,65000)',[extra.id,product.id]);
  await owner.reload();
  const costRow=owner.locator('dl > div').filter({has:owner.getByText('Giá vốn hàng đã bán',{exact:true})});
  assert.ok((await costRow.innerText()).includes('Chưa xác định'));
  await owner.goto(url+'/cai-dat/nhat-ky');
  await owner.getByRole('heading',{name:'Nhật ký hoạt động'}).waitFor();
  assert.match(await owner.locator('table').innerText(),/Tài chính/);
  assert.equal((await manager.request.get(url+'/cai-dat/nhat-ky')).status(),403);
  await owner.setViewportSize({width:390,height:844});
  await owner.goto(url+'/doanh-thu');
  await owner.getByRole('heading',{name:'Doanh thu hằng ngày'}).waitFor();
  assert.ok(await owner.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  const nextPassword=randomBytes(24).toString('base64url');
  const passwd=url+'/api/mat-khau';
  const change=(current,next)=>manager.request.post(passwd,{headers:{Origin:url},data:{oldPassword:current,newPassword:next}});
  assert.equal((await change('mat-khau-sai',nextPassword)).status(),403);
  assert.equal((await change(process.env.KIMLOAN_MANAGER_PASSWORD,nextPassword)).status(),200);
  assert.equal((await manager.request.get(endpoint)).status(),403);
  const managerAgain=await login('quan-ly-test',nextPassword);
  assert.equal((await managerAgain.request.post(passwd,{headers:{Origin:url},data:{oldPassword:nextPassword,newPassword:process.env.KIMLOAN_MANAGER_PASSWORD}})).status(),200);
  console.log('PASS bao mat, tai chinh, T01/T02, Excel va di dong');
} finally {await Promise.all([db.end(),browser.close()]);}
