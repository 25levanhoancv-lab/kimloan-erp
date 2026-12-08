import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {chromium} from 'playwright';

const destination=(await readFile('work/ngrok-qa-path.txt','utf8')).trim();
assert.match(destination,/[\\/]work[\\/]ngrok-setup-qa-[a-f0-9]+[\\/]auth\.dpapi$/);
const url='http://127.0.0.1:3114';
const failUrl='http://127.0.0.1:3115';
const fake='qa_'+randomBytes(32).toString('hex');
let browser;
try{
  const form=await (await fetch(url)).text();
  const nonce=form.match(/name="nonce" value="([a-f0-9]+)"/)[1];
  const post=(endpoint,origin,fields)=>fetch(endpoint,{method:'POST',headers:{Origin:origin},body:new URLSearchParams(fields)});
  assert.equal((await post(url,'https://example.test',{nonce,token:fake})).status,403);
  assert.equal((await post(url,url,{nonce:'wrong',token:fake})).status,403);
  assert.equal((await post(url,url,{nonce,token:'bad'})).status,400);
  const failForm=await (await fetch(failUrl)).text();
  const failNonce=failForm.match(/name="nonce" value="([a-f0-9]+)"/)[1];
  const failure=await post(failUrl,failUrl,{nonce:failNonce,token:fake});
  assert.equal(failure.status,500);
  assert.match(await failure.text(),/ghi tệp tạm/);

  browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage();
  await page.goto(url);
  await page.getByLabel('Authtoken',{exact:true}).fill(fake);
  const [savedResponse]=await Promise.all([
    page.waitForResponse(r=>r.url()===url+'/'&&r.request().method()==='POST',{timeout:8000}),
    page.getByRole('button',{name:'Lưu cấu hình'}).click(),
  ]);
  if(!savedResponse.ok())throw new Error('Lưu thất bại '+savedResponse.status()+' '+await page.getByRole('alert').innerText({timeout:5000}));
  await page.getByRole('heading',{name:'Đã lưu cấu hình'}).waitFor();
  const protectedText=await readFile(destination,'utf8');
  assert.ok(protectedText.length>100&&!protectedText.includes(fake));
  console.log('PASS biểu mẫu trình duyệt, API, lỗi quyền/đường dẫn, mã hóa DPAPI và xác minh đọc lại bằng Windows.');
}finally{await browser?.close();}
