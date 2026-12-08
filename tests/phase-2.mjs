import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright';
import pg from 'pg';
import { readSheet } from 'read-excel-file/node';
import writeExcelFile from 'write-excel-file/node';

const url = 'http://127.0.0.1:' + (process.env.KIMLOAN_WEB_PORT || '3114');
const name = process.env.KIMLOAN_DB_NAME;
assert.match(name ?? '', /^kimloan_(restore|qa)_/);
const password = process.env.KIMLOAN_DB_PASSWORD;
const port = Number(process.env.KIMLOAN_DB_PORT ?? '55435');
assert.ok(password && process.env.KIMLOAN_OWNER_PASSWORD && process.env.KIMLOAN_MANAGER_PASSWORD);
const db = new pg.Client({ host: '127.0.0.1', port, user: 'kimloan', database: name, password });
const browser = await chromium.launch({ headless: true });
const suffix = randomBytes(4).toString('hex');
const owner = await browser.newContext({ acceptDownloads: true });
const manager = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await owner.newPage();
page.setDefaultTimeout(12000);
const small = await manager.newPage();
small.setDefaultTimeout(12000);
const report = label => console.log('PASS ' + label);

async function login(page, username, password) {
  await page.goto(url + '/dang-nhap');
  await page.getByLabel('Tên đăng nhập').fill(username);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.getByRole('heading', { name: 'Tổng quan', exact: true }).waitFor();
}
async function request(context, body, success = 200, query = {}) {
  const target = url + '/api/kho?' + new URLSearchParams(query);
  const response = body ? await context.request.post(target, {
    headers: { Origin: url }, ...(body.multipart ? { multipart: body.multipart } : { data: body }),
  }) : await context.request.get(target);
  const result = await response.json();
  assert.equal(response.status(), success, JSON.stringify(result));
  return result;
}
const get = (view, q = '') => request(owner, null, 200, { view, q });
const inventory = async sku => (await get('inventory', sku)).items.find(item => item.sku === sku);
const doc = id => request(owner, null, 200, { op: 'document', id });
const line = (sku, quantity, price = '', reason = '') => ({ sku, quantity, price, reason });
const entry = (kind, label, fields, lines) => ({ op: 'save', kind, code: suffix + '-' + label, ...fields, lines });
const receipt = (code, start, lines) => entry('receipt', code, { start }, lines);
const sale = (code, day, lines, time = '15:00') => entry('sale_day', code, { day, time }, lines);
const period = (code, start, end, lines) => entry('sale_period', code, { start, end }, lines);
const count = (code, start, lines) => entry('count', code, { start }, lines);
async function sheet(category, data) {
  const response = await owner.request.get(url + '/api/kho?' + new URLSearchParams({ op:'template',type:category }));
  assert.equal(response.status(), 200);
  const [headers] = await readSheet(await response.body());
  return writeExcelFile([headers, ...data].map(row => row.map(value => value == null ? null : { value }))).toBuffer();
}
function upload(category, buffer, confirmed) {
  return { multipart: { category, file: { name: 'qa.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer }, ...(confirmed ? { confirmed } : {}) } };
}
async function grant(user, permission, enabled = true) {
  return request(owner, { op: 'grant', user, permission, enabled });
}
async function assertNoDocument(code) {
  assert.equal((await db.query('SELECT count(*)::int AS n FROM stock_documents WHERE code=$1', [code])).rows[0].n, 0);
}

try {
  await db.connect();
  await login(page, 'kiet-test', process.env.KIMLOAN_OWNER_PASSWORD);
  await login(small, 'quan-ly-test', process.env.KIMLOAN_MANAGER_PASSWORD);
  const settings = await request(owner, null, 200, { op: 'settings' });
  const user = settings.managers[0].id;
  await request(manager, null, 403, { view: 'inventory' });
  await request(manager, { op: 'grant', user, permission: 'approve', enabled: true }, 403);
  const invalidOrigin = await owner.request.post(url + '/api/kho', {
    headers: { Origin: 'http://example.invalid' }, data: { op: 'grant', user, permission: 'approve', enabled: true },
  });
  assert.equal(invalidOrigin.status(), 403);
  const initial = await inventory('DEMO-001');
  assert.equal(initial.quantity, null);
  await request(owner, sale('without-opening', '2026-11-04', [line('DEMO-001','1','1000')]), 400);
  const setOpening = { op:'opening', start:'2026-11-01T08:00', reason:'Dữ liệu giả lập', version:null,
    lines:[line('DEMO-001','60'),line('DEMO-002','5'),line('DEMO-003','10')] };
  await request(manager, setOpening, 403);
  await request(owner, setOpening);
  await request(owner, setOpening, 409);
  const openingHistory = await request(owner, null, 200, { op:'openingHistory' });
  assert.equal(openingHistory.items.length, 1);
  assert.equal((await inventory('DEMO-001')).quantity, '60');
  report('Tồn đầu xác nhận, dữ liệu chưa biết, khóa phiên bản và chặn cấp quyền trái phép.');

  const r1 = await request(owner, receipt('r1','2026-11-03T10:00',[line('DEMO-001','25','40000'),line('DEMO-002','5','30000')]));
  const r2 = await request(owner, receipt('r2','2026-11-05T10:00',[line('DEMO-001','10','55000')]));
  await request(owner, receipt('r2','2026-11-05T10:00',[line('DEMO-001','1','1')]), 409);
  assert.equal((await doc(r1.id)).lines[0].amount, '1000000');
  assert.equal((await doc(r2.id)).lines[0].unit_price, '55000');
  assert.equal((await inventory('DEMO-001')).quantity, '95');
  const edited = { ...receipt('r2','2026-11-05T10:00',[line('DEMO-001','11','56000')]), id:r2.id,version:'1',reason:'Sửa thử' };
  await request(owner, edited);
  await request(owner, edited, 409);
  assert.equal((await inventory('DEMO-001')).quantity, '96');
  assert.equal((await doc(r2.id)).history.length, 2);
  assert.equal((await db.query('SELECT unit_price FROM stock_document_lines WHERE document_id=$1 AND version=1',[r2.id])).rows[0].unit_price,'55000');
  const canCancel = await request(owner, receipt('r-cancel','2026-11-06T10:00',[line('DEMO-003','1','10')]));
  await request(owner, { op:'cancel',id:canCancel.id,version:'1',reason:'Hủy thử' });
  assert.equal((await doc(canCancel.id)).document.canceled, true);
  assert.equal((await inventory('DEMO-003')).quantity, '10');
  report('Đợt nhập nhiều dòng, giá chụp theo giao dịch, sửa phiên bản và hủy có lịch sử.');

  await request(owner, sale('day','2026-11-09',[line('DEMO-001','30','100000')]));
  await request(owner, sale('day-dup','2026-11-09',[line('DEMO-001','2','100000')],'19:00'),409);
  const p = period('p1','2026-11-08T00:00','2026-11-15T00:00',[line('DEMO-001','50','100000')]);
  await request(owner,p,409);
  const pv = await request(owner,{ ...p,op:'preview' });
  assert.deepEqual(pv.items,[{ sku:'DEMO-001',recorded:'30',entered:'50',quantity:'20' }]);
  const firstPeriod = await request(owner,{ ...p,preview:pv.token });
  assert.equal((await inventory('DEMO-001')).sold,'50');
  assert.equal((await inventory('DEMO-001')).quantity,'46');
  assert.equal((await doc(firstPeriod.id)).lines[0].amount,'2000000');
  const p2 = { ...p,code:suffix + '-p2',lines:[line('DEMO-001','52','100000')] };
  const p3 = { ...p,code:suffix + '-p3',lines:[line('DEMO-001','53','100000')] };
  const [p2v,p3v] = await Promise.all([request(owner,{ ...p2,op:'preview' }),request(owner,{ ...p3,op:'preview' })]);
  assert.equal(p2v.items[0].recorded,'50');
  await request(owner,{ ...p2,preview:p2v.token });
  await request(owner,{ ...p3,preview:p3v.token },409);
  await request(owner,{ ...p,op:'preview',code:suffix+'-low',lines:[line('DEMO-001','40')] },409);
  await request(owner,{ ...p,op:'preview',code:suffix+'-overlap',start:'2026-11-10T00:00' },409);
  const cut = await request(owner,null,200,{ op:'movements',id:initial.id,at:'2026-11-10T11:00' });
  assert.equal(cut.snapshot.quantity,null);
  await request(owner,count('invalid-cut','2026-11-10T11:00',[line('DEMO-001','44')]),409);
  assert.equal((await inventory('DEMO-001')).quantity,'44');
  report('Bán ngày/kỳ, đối chiếu 30 + 20 = 50, kỳ chồng lấn, tổng thấp và xem trước lỗi thời.');

  const two = await Promise.all(['10','11'].map(day => owner.request.post(url+'/api/kho',{
    headers:{ Origin:url }, data:sale('race-'+day,'2026-11-'+day,[line('DEMO-002','7','1000')]),
  })));
  assert.deepEqual(two.map(response => response.status()).sort(),[200,409]);
  assert.equal((await inventory('DEMO-002')).quantity,'3');
  await request(owner,{ op:'cancel',id:r1.id,version:'1',reason:'Không đủ tồn sau hủy' },409);
  const editableSale = await request(owner,sale('editable','2026-11-19',[line('DEMO-003','1','1000')]));
  await request(owner,{ ...sale('editable','2026-11-19',[line('DEMO-003','2','1000')]),id:editableSale.id,version:'1',reason:'Sửa số lượng' });
  assert.equal((await inventory('DEMO-003')).quantity,'8');
  report('Ghi đồng thời không âm tồn, chặn hủy đợt và đối soát sửa hàng bán.');

  const checked = await request(owner,count('count-minus','2026-11-20T11:00',[line('DEMO-001','42','','Thiếu')]));
  assert.equal((await doc(checked.id)).lines[0].system_quantity,'44');
  await grant(user,'count');
  await grant(user,'propose');
  await request(manager,{ op:'propose',id:checked.id,product:initial.id,reason:'Thiếu hàng mẫu' });
  const proposed = (await doc(checked.id)).lines[0].adjustment;
  await request(manager,{ op:'approve',id:proposed },403);
  assert.equal((await inventory('DEMO-001')).quantity,'44');
  await request(owner,receipt('after-count','2026-11-21T09:00',[line('DEMO-001','1','1000')]));
  await grant(user,'approve');
  const approvals = await Promise.all([owner,manager].map(context => context.request.post(url+'/api/kho',{
    headers:{ Origin:url },data:{ op:'approve',id:proposed },
  })));
  assert.deepEqual(approvals.map(result => result.status()).sort(),[200,409]);
  assert.equal((await inventory('DEMO-001')).quantity,'43');
  const more = await request(owner,count('count-plus','2026-11-24T11:00',[line('DEMO-001','47','','Thừa')]));
  await request(manager,{ op:'propose',id:more.id,product:initial.id,reason:'Thừa hàng mẫu' });
  await request(manager,{ op:'approve',id:(await doc(more.id)).lines[0].adjustment });
  assert.equal((await doc(more.id)).lines[0].self_approved,true);
  assert.equal((await inventory('DEMO-001')).quantity,'47');
  const stale = await request(owner,count('count-stale','2026-11-28T11:00',[line('DEMO-002','2','','Khác')]));
  const item2 = await inventory('DEMO-002');
  await request(owner,{ op:'propose',id:stale.id,product:item2.id,reason:'Đối soát' });
  await request(owner,receipt('late','2026-11-27T09:00',[line('DEMO-002','1','1000')]));
  await request(owner,{ op:'approve',id:(await doc(stale.id)).lines[0].adjustment },409);
  report('Kiểm kê chính xác, điều chỉnh tăng/giảm, quyền tách biệt, tự duyệt, chống duyệt trùng và mốc lỗi thời.');

  const goods = await sheet('products',[[suffix+'-EX','Mẫu Excel','Cái','0','']]);
  const goodsPv = await request(owner,upload('products',goods));
  assert.equal(goodsPv.valid,1);
  await request(owner,upload('products',goods,goodsPv.token));
  await request(owner,upload('products',goods),409);
  const mixed = await sheet('receipt',[[suffix+'-x-invalid','2026-11-29T10:00','DEMO-002','2','1000',''],
    [suffix+'-x-invalid','2026-11-29T10:00','KHONG-CO','1','5000','']]);
  const bad = await request(owner,upload('receipt',mixed));
  assert.equal(bad.invalid,2);
  assert.equal(bad.token,null);
  await request(owner,upload('receipt',mixed,'forged'),409);
  await assertNoDocument(suffix+'-x-invalid');
  await request(owner,upload('receipt',Buffer.from('khong phai xlsx')),400);
  const multi = await sheet('receipt',[[suffix+'-ex-r','2026-12-01T10:00','DEMO-001','2','1000',''],
    [suffix+'-ex-r','2026-12-01T10:00','DEMO-002','3','2500','']]);
  const ready = await request(owner,upload('receipt',multi));
  assert.equal(ready.totalAmount,'9500');
  await assertNoDocument(suffix+'-ex-r');
  await request(owner,upload('receipt',multi,ready.token));
  await request(owner,upload('receipt',multi),409);
  const sales = await sheet('sales',[[suffix+'-ex-s','ngày','2026-12-02','16:00','','','DEMO-001','1','40000','']]);
  const saleReady = await request(owner,upload('sales',sales));
  await request(owner,upload('sales',sales,saleReady.token));
  const counts = await sheet('count',[[suffix+'-ex-c','2026-12-03T11:00','DEMO-001','48','','']]);
  const countReady = await request(owner,upload('count',counts));
  await request(owner,upload('count',counts,countReady.token));
  const impossible = await sheet('sales',[[suffix+'-oversell-1','ngày','2026-12-06','10:00','','','DEMO-003','6','1000',''],
    [suffix+'-oversell-2','ngày','2026-12-07','10:00','','','DEMO-003','6','1000','']]);
  const impossiblePv = await request(owner,upload('sales',impossible));
  assert.equal(impossiblePv.invalid,1);
  await request(owner,upload('sales',impossible,'forged'),409);
  await assertNoDocument(suffix+'-oversell-1');
  await assertNoDocument(suffix+'-oversell-2');
  const history = await request(owner,null,200,{ op:'excelHistory' });
  assert.equal(history.items.length,4);
  report('Excel bốn mẫu, xem trước không ghi, dòng lỗi, không ghi một phần, chống nhập trùng và lưu lịch sử.');

  await grant(user,'receipts');
  await grant(user,'excelOut');
  const restricted = await request(manager,null,200,{ view:'receipts',q:suffix });
  assert.equal(restricted.showPrice,false);
  assert.ok(restricted.items.every(item => item.amount == null));
  const restrictedExport = await manager.request.get(url+'/api/kho?op=export&view=receipts&q='+suffix);
  assert.equal(restrictedExport.status(),200);
  const [publicHead] = await readSheet(await restrictedExport.body());
  assert.ok(!publicHead.includes('Đơn giá (VNĐ)'));
  await request(manager,receipt('unauthorized','2026-12-04T10:00',[line('DEMO-001','1','1000')]),403);
  const excelReceipt = restricted.items.find(row => row.code === suffix+'-ex-r');
  assert.ok(excelReceipt);
  await grant(user,'receiptWrite');
  await request(manager,{ ...receipt('ex-r','2026-12-01T10:00',[line('DEMO-001','2'),line('DEMO-002','3')]),
    id:excelReceipt.id,version:'1',reason:'Giữ nguyên giá đã lưu' });
  const hidden = await request(manager,null,200,{ op:'document',id:excelReceipt.id });
  assert.ok(hidden.lines.every(line => line.unit_price == null && line.amount == null));
  assert.deepEqual((await doc(excelReceipt.id)).lines.map(line => line.unit_price),['1000','2500']);
  for (const view of ['inventory','receipts','sales','counts']) {
    const q = view === 'inventory' ? 'DEMO-001' : suffix;
    const output = await owner.request.get(url+'/api/kho?'+new URLSearchParams({ op:'export',view,q }));
    assert.equal(output.status(),200);
    const rows = await readSheet(await output.body());
    assert.ok(rows.length > 1);
    if (view === 'inventory') assert.equal(rows[1][0],'DEMO-001');
    if (view === 'sales') {
      const index = rows[0].indexOf('Giá vốn');
      assert.ok(index >= 0);
      assert.ok(rows.slice(1).every(row => row[index] === 'Chưa xác định'));
    }
  }
  assert.equal((await inventory('DEMO-001')).quantity,'48');
  assert.equal((await inventory(suffix+'-EX')).quantity,null);
  report('Xuất bốn phân hệ, lọc và áp quyền giá nhập nhất quán ở JSON và Excel.');

  await page.getByRole('navigation',{name:'Điều hướng chính'}).getByRole('link',{name:'Hàng tồn & đã bán',exact:true}).click();
  const nav = page.getByRole('navigation',{name:'Phân hệ kho'});
  await nav.getByRole('button',{name:'Nhập hàng',exact:true}).click();
  await page.getByRole('button',{name:'Tạo đợt nhập'}).click();
  const uiCode = suffix+'-ui';
  await page.getByLabel('Mã chứng từ').fill(uiCode);
  await page.getByLabel('Thời điểm nghiệp vụ').fill('2026-12-05T10:00');
  await page.getByLabel('Mã hàng · dòng 1').fill('DEMO-003');
  await page.getByLabel('Số lượng',{exact:true}).fill('2');
  await page.getByLabel('Đơn giá nhập (VNĐ)').fill('22000');
  await page.getByRole('button',{name:'Lưu',exact:true}).click();
  await page.getByText('Đã lưu '+uiCode+'.',{exact:true}).waitFor();
  await page.getByRole('button',{name:uiCode,exact:true}).click();
  await page.getByRole('heading',{name:'Nhập hàng · '+uiCode}).waitFor();
  await page.goto(url+'/cai-dat');
  const manage = page.getByRole('group',{name:'Quản lý (kiểm thử)'});
  const showStock = manage.getByLabel('Xem tồn kho',{exact:true});
  await showStock.click();
  await page.getByText('Đã lưu quyền quản lý.',{exact:true}).waitFor();
  assert.equal(await showStock.isChecked(),true);
  await small.goto(url+'/hang-ton');
  await small.getByRole('button',{name:'Kiểm kê',exact:true}).waitFor();
  await small.getByRole('button',{name:'DEMO-001',exact:true}).waitFor();
  assert.equal(await small.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
  await showStock.click();
  await page.getByText('Đã lưu quyền quản lý.',{exact:true}).waitFor();
  assert.equal(await showStock.isChecked(),false);
  await request(manager,null,403,{ view:'inventory' });
  report('Giao diện máy tính/điện thoại, nhập trực tiếp, chi tiết, cấp và thu hồi quyền ngay trên máy chủ.');
} finally {
  await browser.close();
  await db.end();
}
