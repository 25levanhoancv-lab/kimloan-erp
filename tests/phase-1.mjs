import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright';
import pg from 'pg';

const base = 'http://127.0.0.1:' + (process.env.KIMLOAN_WEB_PORT ?? '3104');
const sku = 'QA-' + randomBytes(4).toString('hex').toUpperCase();
const ownerPassword = process.env.KIMLOAN_OWNER_PASSWORD;
const managerPassword = process.env.KIMLOAN_MANAGER_PASSWORD;
assert.ok(ownerPassword && managerPassword, 'Chạy qua scripts/local.ps1 Verify');

const browser = await chromium.launch({ headless: true });
const ownerContext = await browser.newContext();
const page = await ownerContext.newPage();
page.setDefaultTimeout(12000);
const db = new pg.Client({ host: '127.0.0.1', port: Number(process.env.KIMLOAN_DB_PORT ?? '55435'), user: 'kimloan', database: process.env.KIMLOAN_DB_NAME ?? 'kimloan', password: process.env.KIMLOAN_DB_PASSWORD });

async function login(target, user, password) {
  await target.getByLabel('Tên đăng nhập').fill(user);
  await target.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await target.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
}
async function draft(target, code, purchase, retail) {
  await target.getByLabel('Mã sản phẩm').fill(code);
  await target.getByLabel('Tên sản phẩm').fill('Sản phẩm kiểm thử ' + code);
  await target.getByLabel('Đơn vị').fill('Cái');
  await target.getByLabel('Giá nhập (VNĐ)').fill(purchase);
  await target.getByLabel('Giá bán (VNĐ)').fill(retail);
}
async function find(target, query) {
  await target.getByRole('textbox', { name: 'Tìm mã hoặc tên sản phẩm' }).fill(query);
  await target.getByRole('button', { name: 'Tìm kiếm' }).click();
}
try {
  await db.connect();
  await page.goto(base + '/san-pham');
  assert.equal(new URL(page.url()).pathname, '/dang-nhap');
  await login(page, 'kiet-test', 'sai-khi-kiem-thu');
  await page.getByRole('alert').getByText('Tên đăng nhập hoặc mật khẩu chưa đúng.').waitFor();
  await login(page, 'kiet-test', ownerPassword);
  await page.getByRole('heading', { name: 'Tổng quan' }).waitFor();
  await page.getByText('Chủ dự án', { exact: true }).waitFor();
  await page.getByText('Môi trường kiểm thử cục bộ · Dữ liệu giả lập').waitFor();
  const productCount = (await db.query('SELECT count(*)::integer AS count FROM products')).rows[0].count;
  assert.equal(await page.getByRole('link', { name: /Mã trong danh mục kiểm thử/ }).locator('strong').textContent(), String(productCount));
  const session = (await ownerContext.cookies()).find(cookie => cookie.name === 'kimloan_session');
  assert.ok(session?.httpOnly);
  assert.equal(session.sameSite, 'Lax');
  const storedSessions = await db.query('SELECT token_hash FROM sessions WHERE expires_at > now()');
  assert.ok(storedSessions.rows.every(entry => entry.token_hash !== session.value));
  console.log('PASS Chuyển hướng khách, đăng nhập sai/đúng và bảo vệ phiên.');

  const desktopNav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  assert.equal(await desktopNav.getByRole('link').count(), 7);
  await desktopNav.getByRole('link', { name: 'Hàng tồn & đã bán', exact: true }).click();
  await page.getByRole('heading', { name: 'Hàng tồn & đã bán', exact: true }).waitFor();
  await page.getByRole('navigation', { name: 'Phân hệ kho' }).waitFor();
  for (const name of ['Quản lý chi phí', 'Tính lợi nhuận', 'Doanh thu hằng ngày']) {
    await desktopNav.getByRole('link', { name, exact: true }).click();
    await page.getByRole('heading', { name, exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Đang chờ triển khai' }).waitFor();
  }
  await desktopNav.getByRole('link', { name: 'Cài đặt hệ thống', exact: true }).click();
  await page.getByRole('heading', { name: 'Cài đặt hệ thống' }).waitFor();
  await desktopNav.getByRole('link', { name: 'Tổng quan', exact: true }).click();
  await page.getByRole('heading', { name: 'Tổng quan' }).waitFor();
  await desktopNav.getByRole('link', { name: 'Thông tin sản phẩm', exact: true }).click();
  await page.getByRole('heading', { name: 'Thông tin sản phẩm' }).waitFor();
  console.log('PASS Tổng quan khớp cơ sở dữ liệu và cả bảy mục điều hướng.');
  await find(page, 'khong-ton-tai-' + sku);
  await page.getByText('Không tìm thấy sản phẩm.').waitFor();
  await page.goto(base + '/san-pham/them');
  await draft(page, sku, '-1', '100000');
  await page.getByRole('button', { name: 'Lưu sản phẩm' }).click();
  await page.getByRole('alert').getByText('Giá phải là số nguyên VNĐ không âm hoặc để trống.').waitFor();
  assert.equal(await page.getByLabel('Mã sản phẩm').inputValue(), sku);
  await page.getByLabel('Giá nhập (VNĐ)').fill('12.5');
  await Promise.all([
    page.waitForResponse(response => response.request().method() === 'POST'),
    page.getByRole('button', { name: 'Lưu sản phẩm' }).click(),
  ]);
  assert.equal((await db.query('SELECT count(*)::integer AS count FROM products WHERE sku=$1', [sku])).rows[0].count, 0);
  await draft(page, sku, '', '0');
  await page.getByRole('button', { name: 'Lưu sản phẩm' }).click();
  await page.getByText('Đã lưu sản phẩm.').waitFor();
  const productPath = new URL(page.url()).pathname;
  await page.getByText('Chưa nhập', { exact: true }).first().waitFor();
  await page.getByText('0 ₫', { exact: true }).first().waitFor();
  console.log('PASS Tìm không thấy, từ chối giá âm, tạo sản phẩm và phân biệt giá thiếu với 0.');

  await page.goto(base + '/san-pham/them');
  await draft(page, sku, '100', '200');
  await page.getByRole('button', { name: 'Lưu sản phẩm' }).click();
  await page.getByRole('alert').getByText('Mã sản phẩm đã tồn tại.').waitFor();
  await page.goto(base + '/san-pham');
  await find(page, sku.toLowerCase());
  await page.getByRole('link', { name: sku, exact: true }).click();
  await page.getByRole('heading', { name: 'Sản phẩm kiểm thử ' + sku }).waitFor();
  console.log('PASS Mã trùng bị từ chối và tìm theo mã chữ thường.');

  const stale = await ownerContext.newPage();
  await stale.goto(base + productPath + '/sua');
  await page.getByRole('link', { name: 'Chỉnh sửa' }).click();
  await page.getByLabel('Giá nhập (VNĐ)').fill('60000');
  await page.getByLabel('Giá bán (VNĐ)').fill('125000');
  await page.getByLabel('Lý do chỉnh sửa').fill('Kiểm tra lịch sử giá');
  await page.getByRole('button', { name: 'Lưu sản phẩm' }).click();
  await page.getByText('Đã lưu sản phẩm.').waitFor();
  await page.getByRole('heading', { name: 'Lịch sử giá' }).waitFor();
  await page.getByText('Kiểm tra lịch sử giá', { exact: true }).waitFor();
  const storedProduct = await db.query('SELECT id,version FROM products WHERE sku=$1', [sku]);
  const id = storedProduct.rows[0].id;
  const prices = await db.query('SELECT purchase_price,retail_price FROM product_prices WHERE product_id=$1 ORDER BY id', [id]);
  assert.deepEqual(prices.rows, [
    { purchase_price: null, retail_price: '0' }, { purchase_price: '60000', retail_price: '125000' },
  ]);
  const audit = await db.query('SELECT event,before_data,after_data FROM audit_logs WHERE product_id=$1 ORDER BY id', [id]);
  assert.deepEqual(audit.rows.map(row => row.event), ['create', 'edit']);
  assert.equal(audit.rows[1].before_data.retail_price, '0');
  assert.equal(audit.rows[1].after_data.retail_price, '125000');
  await stale.getByLabel('Lý do chỉnh sửa').fill('Bản chỉnh sửa cũ');
  await stale.getByRole('button', { name: 'Lưu sản phẩm' }).click();
  await stale.getByRole('alert').getByText('Sản phẩm đã thay đổi.', { exact: false }).waitFor();
  console.log('PASS Chỉnh sửa, lưu lịch sử giá và nhật ký trước/sau, từ chối bản chỉnh sửa cũ.');

  const updatedName = 'Mẫu đã chỉnh sửa ' + sku;
  await page.goto(base + productPath + '/sua');
  await page.getByLabel('Tên sản phẩm').fill(updatedName);
  await page.getByLabel('Đơn vị').fill('Bộ');
  await page.getByLabel('Đang sử dụng').uncheck();
  await page.getByRole('button', { name: 'Lưu sản phẩm' }).click();
  assert.equal(await page.getByLabel('Lý do chỉnh sửa').evaluate(input => input.validity.valueMissing), true);
  await page.getByLabel('Lý do chỉnh sửa').fill('Chỉ sửa thông tin và trạng thái');
  await page.getByRole('button', { name: 'Lưu sản phẩm' }).click();
  await page.getByRole('heading', { name: updatedName }).waitFor();
  assert.equal((await db.query('SELECT count(*)::integer AS count FROM product_prices WHERE product_id=$1', [id])).rows[0].count, 2);
  await page.goto(base + '/san-pham');
  await find(page, updatedName);
  const row = page.getByRole('row').filter({ hasText: updatedName });
  await row.getByText('Ngừng sử dụng', { exact: true }).waitFor();
  await row.getByText('Bộ', { exact: true }).waitFor();
  console.log('PASS Sửa thông tin và trạng thái, yêu cầu lý do và tìm theo tên.');
  await page.goto(base + '/cai-dat');
  await page.getByRole('heading', { name: 'Cài đặt hệ thống' }).waitFor();

  const managerContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const manager = await managerContext.newPage();
  await manager.goto(base + '/dang-nhap');
  await login(manager, 'quan-ly-test', managerPassword);
  await manager.getByRole('heading', { name: 'Tổng quan' }).waitFor();
  await manager.getByLabel('Mở điều hướng').click();
  assert.equal(await manager.getByRole('navigation', { name: 'Điều hướng điện thoại' }).getByRole('link').count(), 7);
  await manager.getByRole('link', { name: 'Cài đặt hệ thống' }).first().click();
  await manager.getByRole('heading', { name: 'Cài đặt hệ thống' }).waitFor();
  assert.equal(await manager.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  for (const path of ['/san-pham', '/san-pham/them', productPath, productPath + '/sua']) {
    const response = await manager.goto(base + path);
    assert.equal(response.status(), 403);
    const html = await response.text();
    assert.equal(html.includes(sku), false);
  }
  console.log('PASS Trang khung, điều hướng điện thoại và chặn truy cập danh mục của quản lý.');

  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await page.getByRole('heading', { name: 'Đăng nhập' }).waitFor();
  await ownerContext.addCookies([session]);
  await page.goto(base + '/san-pham');
  assert.equal(new URL(page.url()).pathname, '/dang-nhap');
  console.log('PASS Đăng xuất và vô hiệu hóa phiên cũ.');
  console.log('Bản ghi kiểm thử được giữ lại: ' + sku);
} finally {
  await browser.close();
  await db.end();
}
