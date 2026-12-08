import 'server-only';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { readSheet } from 'read-excel-file/node';
import writeExcelFile from 'write-excel-file/node';
import { fromBuffer } from 'yauzl';
import type { Account } from './auth';
import { audit, checksum, need, type Access, type Movement } from './stock-ledger';
import { check, entryInput, integer, StockError, text, type Entry, type Kind } from './stock-input';
import { planEntry, postEntry } from './stock-write';

const headers = {
  products: ['Mã sản phẩm','Tên sản phẩm','Đơn vị','Giá nhập (VNĐ)','Giá bán (VNĐ)'],
  receipt: ['Mã đợt','Thời điểm nhập','Mã sản phẩm','Số lượng','Đơn giá (VNĐ)','Ghi chú'],
  sales: ['Mã ghi nhận','Kiểu ngày/kỳ','Ngày bán','Giờ bán','Bắt đầu kỳ','Kết thúc kỳ','Mã sản phẩm','Số lượng hoặc tổng kỳ','Giá bán (VNĐ)','Ghi chú'],
  count: ['Mã kiểm kê','Thời điểm kiểm kê','Mã sản phẩm','Tồn thực tế','Nguyên nhân','Ghi chú'],
} as const;

export type Category = keyof typeof headers;
type ProductRow = { row: number; sku: string; name: string; unit: string; purchase: string | null; retail: string | null };
type Group = { input: Entry; rows: number[] };
type FileImport = { category: Category; sha: string; name: string; issues: { row: number; message: string }[];
  groups: Group[]; products: ProductRow[]; rowCount: number };

export function category(value: unknown) {
  check(typeof value === 'string' && Object.hasOwn(headers, value), 'Loại tệp Excel không hợp lệ.');
  return value as Category;
}

export async function xlsx(header: readonly string[], rows: (string | number | null)[][], filename: string) {
  const data = [header.map(value => ({ value, fontWeight: 'bold' as const })),
    ...rows.map(row => row.map(value => value === null ? null : { value }))];
  const result = await writeExcelFile(data).toBuffer();
  return new Response(new Uint8Array(result), { headers: {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': 'attachment; filename="' + filename + '.xlsx"',
    'Cache-Control': 'no-store',
  } });
}

export function template(kind: Category) {
  return xlsx(headers[kind], [], 'KIMLOAN-mau-' + kind);
}

function inspectZip(bytes: Buffer) {
  return new Promise<void>((resolve, reject) => {
    fromBuffer(bytes, { lazyEntries: true, validateEntrySizes: true }, (error, zip) => {
      if (error || !zip) { reject(new StockError('Tệp XLSX không hợp lệ.')); return; }
      let total = 0;
      let count = 0;
      let sheets = 0;
      const names = new Set<string>();
      const fail = (message: string) => {
        zip.close();
        reject(new StockError(message));
      };
      zip.on('error', () => fail('Tệp XLSX bị hỏng.'));
      zip.on('end', () => {
        if (sheets !== 1 || !names.has('xl/workbook.xml')) reject(new StockError('Tệp cần có đúng một bảng tính theo mẫu.'));
        else resolve();
      });
      zip.on('entry', entry => {
        const name = entry.fileName;
        count++;
        total += entry.uncompressedSize;
        if (count > 70 || total > 12 * 1024 * 1024 || entry.uncompressedSize > 4 * 1024 * 1024 ||
          names.has(name) || /\.\.|\\|vba|macrosheet|externallink|embeddings|activex|connections/i.test(name) ||
          (entry.generalPurposeBitFlag & 1)) {
          fail('Excel vượt giới hạn hoặc chứa thành phần không được hỗ trợ.');
          return;
        }
        names.add(name);
        const sheet = /^xl\/worksheets\/[^/]+\.xml$/i.test(name);
        if (sheet) sheets++;
        if (name.endsWith('/')) { zip.readEntry(); return; }
        zip.openReadStream(entry, (err, stream) => {
          if (err || !stream) { fail('Không đọc được bảng tính.'); return; }
          const parts: Buffer[] = [];
          stream.on('error', () => fail('Bảng tính bị hỏng.'));
          stream.on('data', chunk => parts.push(chunk));
          stream.on('end', () => {
            const content = Buffer.concat(parts).toString('utf8');
            if ((sheet && /<(?:[\w.-]+:)?f(?:\s|\/?\s*>)/i.test(content)) ||
              (/\.xml$|\.rels$/i.test(name) && /<!DOCTYPE|<!ENTITY/i.test(content))) {
              fail('Hãy dùng giá trị trực tiếp. Tệp có công thức hoặc cấu trúc XML không được hỗ trợ.');
              return;
            }
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
  });
}

function cell(value: unknown) {
  if (value == null) return '';
  if (typeof value === 'number') {
    check(Number.isSafeInteger(value) && Math.abs(value) < 1e15, 'Số thập phân hoặc số quá dài. Nhập số nguyên dài dưới dạng văn bản.');
    return String(value);
  }
  check(typeof value === 'string', 'Dùng văn bản hoặc số nguyên theo mẫu. Nhập ngày giờ dưới dạng văn bản ISO.');
  return value.trim();
}

export function periodTemplate() {
  return xlsx(['Mã sản phẩm','Tồn thực tế'],[],'KIMLOAN-mau-kiem-ke-ky');
}

export async function readPeriodExcel(file: File) {
  check(/\.xlsx$/i.test(file.name)&&file.size>0&&file.size<=2*1024*1024,'Chọn tệp XLSX tối đa 2 MB.');
  const bytes=Buffer.from(await file.arrayBuffer());
  await inspectZip(bytes);
  let data;
  try { data=await readSheet(bytes); } catch { throw new StockError('Không đọc được bảng tính XLSX.'); }
  const header=data[0];
  check(header?.length===2&&header[0]==='Mã sản phẩm'&&header[1]==='Tồn thực tế','Tệp không đúng hai cột của mẫu.');
  check(data.length>=2&&data.length<=251,'Tệp cần từ 1 đến 250 dòng.');
  return data.slice(1).filter(row=>row.some(value=>value!=null&&value!=='')).map((row,index)=>({
    sku:text(cell(row[0]),'Mã sản phẩm dòng '+(index+2),60,true),
    quantity:integer(cell(row[1]),'Tồn thực tế dòng '+(index+2)),
  }));
}

export async function parseExcel(kind: Category, file: File): Promise<FileImport> {
  check(/\.xlsx$/i.test(file.name) && file.size > 0 && file.size <= 2 * 1024 * 1024, 'Chọn tệp XLSX tối đa 2 MB.');
  const bytes = Buffer.from(await file.arrayBuffer());
  await inspectZip(bytes);
  let data;
  try { data = await readSheet(bytes); } catch { throw new StockError('Không đọc được bảng tính XLSX.'); }
  const header = data[0] ?? [];
  check(header.length === headers[kind].length && headers[kind].every((value, index) => header[index] === value),
    'Tiêu đề cột không khớp tệp mẫu.');
  check(data.length >= 2 && data.length <= 251, 'Tệp cần chứa từ 1 đến 250 dòng dữ liệu.');
  const issues: FileImport['issues'] = [];
  const products: ProductRow[] = [];
  const collected = new Map<string, { fields: Record<string, unknown>; lines: unknown[]; rows: number[] }>();
  const seen = new Set<string>();
  let rowCount = 0;
  for (let index = 1; index < data.length; index++) {
    const cells = data[index];
    if (!cells.some(value => value != null && value !== '')) continue;
    rowCount++;
    const row = index + 1;
    try {
      check(cells.slice(headers[kind].length).every(value => value == null), 'Có dữ liệu ngoài cột của mẫu.');
      const values = Array.from({ length: headers[kind].length }, (_, i) => cell(cells[i]));
      if (kind === 'products') {
        const [code, label, measure, buy, sell] = values;
        const sku = text(code, 'Mã sản phẩm', 60, true);
        check(!seen.has(sku), 'Mã sản phẩm bị lặp.');
        seen.add(sku);
        products.push({ row, sku, name: text(label, 'Tên sản phẩm', 160, true), unit: text(measure, 'Đơn vị', 30, true),
          purchase: buy ? integer(buy, 'Giá nhập') : null, retail: sell ? integer(sell, 'Giá bán') : null });
        continue;
      }
      let fields: Record<string, unknown>;
      let line: Record<string, unknown>;
      if (kind === 'sales') {
        const [code, mode, day, time, start, end, sku, quantity, price, note] = values;
        check(mode === 'ngày' || mode === 'kỳ', 'Kiểu ghi nhận phải là ngày hoặc kỳ.');
        check(mode === 'ngày' ? !start && !end : !day && !time, 'Điền đúng nhóm cột theo kiểu ghi nhận.');
        fields = { code, kind: mode === 'ngày' ? 'sale_day' : 'sale_period', day, time, start, end, note };
        line = { sku, quantity, price };
      } else {
        const [code, start, sku, quantity, value, note] = values;
        fields = { code, kind, start, note };
        line = { sku, quantity, ...(kind === 'receipt' ? { price: value } : { reason: value }) };
      }
      entryInput({ ...fields, lines: [line] });
      const key = String(fields.kind) + ':' + String(fields.code);
      const existing = collected.get(key);
      check(!existing || checksum(existing.fields) === checksum(fields), 'Các dòng cùng mã chứng từ phải có cùng mốc và ghi chú.');
      const skuKey = key + ':' + String(line.sku);
      check(!seen.has(skuKey), 'Mã sản phẩm bị lặp trong cùng chứng từ.');
      seen.add(skuKey);
      if (existing) { existing.lines.push(line); existing.rows.push(row); }
      else collected.set(key, { fields, lines: [line], rows: [row] });
    } catch (error) {
      issues.push({ row, message: error instanceof StockError ? error.message : 'Dòng có dữ liệu không hợp lệ.' });
    }
  }
  check(rowCount > 0, 'Tệp không có dòng dữ liệu.');
  const groups = Array.from(collected.values(), batch => ({ rows: batch.rows, input: entryInput({ ...batch.fields, lines: batch.lines }) }));
  return { category: kind, sha: createHash('sha256').update(bytes).digest('hex'), name: file.name.slice(0, 150), issues, groups, products, rowCount };
}

function sum(value: string | null, price: string | null) {
  return value != null && price != null ? BigInt(value) * BigInt(price) : null;
}

export async function processExcel(client: PoolClient, account: Account, access: Access, book: FileImport, confirmed?: string) {
  need(access, 'excelIn');
  if (book.category === 'products') check(account.role === 'owner', 'Chỉ chủ dự án được nhập danh mục.', 403);
  if (book.category === 'receipt') need(access, 'receiptWrite');
  if (book.category === 'sales') need(access, 'saleWrite');
  if (book.category === 'count') need(access, 'count');
  check(!(await client.query('SELECT 1 FROM stock_excel_imports WHERE category=$1 AND sha256=$2', [book.category, book.sha])).rowCount,
    'Tệp Excel này đã được nhập.', 409);
  const issues = [...book.issues];
  const preview: { row: number; sku: string; quantity: string; recorded?: string; entered?: string | null; amount?: string | null }[] = [];
  const tokens: string[] = [];
  const saleRanges: { sku: string; start: string; end: string }[] = [];
  const staged = new Map<string, Movement[]>();
  for (const batch of book.groups) {
    try {
      if (batch.input.kind.startsWith('sale_')) {
        for (const line of batch.input.lines) {
          const start = batch.input.start;
          const end = batch.input.end;
          const localDay = (new Date(Date.parse(start) + 25200000)).toISOString().slice(0, 10);
          const dayStart = new Date(localDay + 'T00:00:00+07:00').toISOString();
          const dayEnd = new Date(Date.parse(dayStart) + 86400000).toISOString();
          const lower = batch.input.kind === 'sale_day' ? dayStart : start;
          const upper = batch.input.kind === 'sale_day' ? dayEnd : end;
          check(upper && !saleRanges.some(range => range.sku === line.sku && lower < range.end && range.start < upper),
            'Hai chứng từ bán cùng mã có kỳ giao nhau trong tệp. Hãy đối soát từng kỳ.');
          saleRanges.push({ sku: line.sku, start: lower, end: upper });
        }
      }
      const result = await planEntry(client, access, batch.input, staged);
      if (batch.input.kind === 'sale_period') check(result.plan.some(line => line.quantity !== '0'), 'Số lượng kỳ đã được ghi đầy đủ.');
      tokens.push(result.token);
      for (const [index, line] of result.plan.entries()) {
        preview.push({ row: batch.rows[index], sku: line.sku, quantity: line.quantity, recorded: line.known, entered: line.entered,
          amount: sum(line.quantity, line.price)?.toString() ?? null });
        if (batch.input.kind !== 'count') {
          const movement = { id: 'file-' + batch.rows[0], version: 1, kind: batch.input.kind,
            start: batch.input.start, end: batch.input.end, quantity: line.quantity };
          staged.set(line.id, [...(staged.get(line.id) ?? []), movement]);
        }
      }
    } catch (error) {
      if (!(error instanceof StockError) || error.status === 403) throw error;
      for (const row of batch.rows) issues.push({ row, message: error.message });
    }
  }
  for (const product of book.products) {
    if ((await client.query('SELECT 1 FROM products WHERE sku=$1', [product.sku])).rowCount) {
      issues.push({ row: product.row, message: 'Mã sản phẩm đã có. Dùng màn hình chỉnh sửa để cập nhật.' });
    } else preview.push({ row: product.row, sku: product.sku, quantity: '0' });
  }
  const invalid = new Set(issues.map(issue => issue.row)).size;
  const valid = book.rowCount - invalid;
  const token = checksum({ sha: book.sha, category: book.category, tokens, preview });
  if (!confirmed) return {
    issues, items: preview, valid, invalid, totalQuantity: String(preview.reduce((n, row) => n + BigInt(row.quantity), 0n)),
    totalAmount: preview.length && preview.every(row => row.amount != null) ? String(preview.reduce((n, row) => n + BigInt(row.amount!), 0n)) : null,
    token: invalid === 0 ? token : null,
  };
  check(!invalid && valid > 0, 'Tệp có dòng lỗi. Chưa ghi dòng nào.', 409);
  check(token === confirmed, 'Kết quả đã thay đổi. Hãy tải lại bản xem trước.', 409);
  for (const batch of book.groups) await postEntry(client, account, access, batch.input, true);
  for (const product of book.products) {
    const result = await client.query<{ id: string }>('INSERT INTO products(sku,name,unit) VALUES($1,$2,$3) RETURNING id',
      [product.sku, product.name, product.unit]);
    const id = result.rows[0].id;
    if (product.purchase != null || product.retail != null) await client.query(
      'INSERT INTO product_prices(product_id,purchase_price,retail_price,changed_by) VALUES($1,$2,$3,$4)',
      [id, product.purchase, product.retail, account.id]);
    const data = { id, sku: product.sku, name: product.name, unit: product.unit, active: true, version: 1,
      purchase_price: product.purchase, retail_price: product.retail };
    await client.query("INSERT INTO audit_logs(actor_id,product_id,event,after_data,reason) VALUES($1,$2,'create',$3,'Tạo từ Excel')",
      [account.id, id, JSON.stringify(data)]);
  }
  const uploaded = (await client.query<{ id: string }>(`
    INSERT INTO stock_excel_imports(category,sha256,file_name,row_count,actor_id) VALUES($1,$2,$3,$4,$5) RETURNING id
  `, [book.category, book.sha, book.name, book.rowCount, account.id])).rows[0].id;
  await audit(client, account, 'excel', uploaded, 'confirm', null, { category: book.category, count: book.rowCount });
  return { message: 'Đã nhập ' + book.rowCount + ' dòng trong một giao dịch.' };
}
