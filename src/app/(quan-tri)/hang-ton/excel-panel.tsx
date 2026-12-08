'use client';

import { useState } from 'react';
import { at, download, fmt, money, stockApi, type Access } from './stock-browser';

const categories = { products: 'Danh mục sản phẩm', receipt: 'Nhập hàng', sales: 'Ghi nhận hàng bán', count: 'Kiểm kê' } as const;
type Category = keyof typeof categories;
type Preview = { token: string | null; valid: number; invalid: number; totalQuantity: string; totalAmount: string | null;
  issues: { row: number; message: string }[];
  items: { row: number; sku: string; quantity: string; recorded?: string; entered?: string | null; amount?: string | null }[] };
type Item = { category: Category; file_name: string; row_count: number; imported_at: string; display_name: string };

export function ExcelPanel({ access, onSaved }: { access: Access; onSaved: (message: string) => void }) {
  const can = (right: Access['allowed'][number]) => access.allowed.includes(right);
  const available: Category[] = [];
  if (access.owner) available.push('products');
  if (can('receiptWrite')) available.push('receipt');
  if (can('saleWrite')) available.push('sales');
  if (can('count')) available.push('count');
  const [category, setCategory] = useState<Category | undefined>(available[0]);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [history, setHistory] = useState<Item[] | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(confirm: boolean) {
    if (!file || !category) return;
    setBusy(true);
    setMessage('');
    try {
      const data = new FormData();
      data.set('category', category);
      data.set('file', file);
      if (confirm && preview?.token) data.set('confirmed', preview.token);
      if (confirm) {
        const result = await stockApi<{ message: string }>({}, data);
        onSaved(result.message);
        setPreview(null);
        if (history) setHistory((await stockApi<{ items: Item[] }>({ op: 'excelHistory' })).items);
      } else setPreview(await stockApi<Preview>({}, data));
    } catch (issue) { setMessage((issue as Error).message); if (confirm) setPreview(null); }
    finally { setBusy(false); }
  }
  return <section className="panel form-stack">
    <h2>Nhập Excel</h2>
    {available.length > 0 && <><p className="muted">Dùng đúng tệp mẫu. Nhập ngày theo YYYY-MM-DD và thời điểm theo YYYY-MM-DDTHH:mm bằng ô văn bản. Giới hạn 2 MB và 250 dòng.</p>
      <div className="form-grid">
        <label>Loại mẫu<select value={category} onChange={event => { setCategory(event.target.value as Category); setPreview(null); setMessage(''); }}>
          {available.map(key => <option value={key} key={key}>{categories[key]}</option>)}</select></label>
        <label>Tệp Excel<input type="file" accept=".xlsx" onChange={event => { setFile(event.target.files?.[0] ?? null); setPreview(null); setMessage(''); }}/></label>
      </div>
      <div className="actions"><button className="button secondary" type="button" onClick={() => void download({ op: 'template', type: category! }).catch(error => setMessage(error.message))}>Tải tệp mẫu</button>
        <button className="button primary" type="button" disabled={!file || busy} onClick={() => void send(false)}>Xem trước</button>
        {preview?.token && <button className="button primary" type="button" disabled={busy} onClick={() => void send(true)}>Xác nhận nhập toàn bộ</button>}
      </div>
    </>}
    {preview && <section>
      <p role="status">{preview.valid} dòng hợp lệ · {preview.invalid} dòng lỗi
        {category !== 'products' && <> · Tổng số lượng {fmt(preview.totalQuantity)} · Tổng thành tiền {money(preview.totalAmount)}</>}</p>
      {preview.issues.length > 0 && <ul>{preview.issues.map((item, index) => <li key={index}>Dòng {item.row} · {item.message}</li>)}</ul>}
      <div className="table-scroll"><table><thead><tr><th>Dòng</th><th>Mã sản phẩm</th>{category !== 'products' && <><th>Số lượng ghi</th><th>Đã ghi trong kỳ</th><th>Tổng kỳ nhập</th><th>Thành tiền</th></>}</tr></thead>
        <tbody>{preview.items.map(item => <tr key={item.row}><td>{item.row}</td><td>{item.sku}</td>
          {category !== 'products' && <><td>{fmt(item.quantity)}</td><td>{item.entered != null ? fmt(item.recorded) : '—'}</td><td>{item.entered ?? '—'}</td><td>{money(item.amount)}</td></>}</tr>)}</tbody>
      </table></div>
    </section>}
    <button className="button secondary stock-fit" type="button" onClick={() => void stockApi<{ items: Item[] }>({ op: 'excelHistory' })
      .then(result => setHistory(result.items)).catch(error => setMessage(error.message))}>Xem lịch sử nhập tệp</button>
    {history && <div className="table-scroll"><table><thead><tr><th>Thời điểm</th><th>Tệp</th><th>Loại</th><th>Số dòng</th><th>Người nhập</th></tr></thead>
      <tbody>{history.map((item, index) => <tr key={index}><td>{at(item.imported_at)}</td><td>{item.file_name}</td><td>{categories[item.category]}</td><td>{item.row_count}</td><td>{item.display_name}</td></tr>)}</tbody>
    </table>{history.length === 0 && <p className="empty">Chưa có lần nhập Excel.</p>}</div>}
    {message && <p className="notice error" role="alert">{message}</p>}
  </section>;
}
