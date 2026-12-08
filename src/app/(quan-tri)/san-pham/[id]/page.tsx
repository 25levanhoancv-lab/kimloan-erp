import Link from 'next/link';
import { forbidden, notFound } from 'next/navigation';
import { requireUser } from '../../../../server/auth';
import { parseId, productDetail } from '../../../../server/products';
import { dateTime, money } from '../../../format';

export default async function Detail({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ 'da-luu'?: string }>;
}) {
  if ((await requireUser()).role !== 'owner') forbidden();
  const { id } = await params;
  if (!parseId(id)) notFound();
  const { product, prices, audit } = await productDetail(id);
  if (!product) notFound();
  const saved = (await searchParams)['da-luu'] === '1';
  return <>
    <Link className="text-link" href="/san-pham">← Danh mục sản phẩm</Link>
    <div className="page-title"><div><h1>{product.name}</h1><p className="muted">{product.sku} · {product.unit} · {product.active ? 'Đang sử dụng' : 'Ngừng sử dụng'}</p></div>
      <Link className="button primary" href={'/san-pham/' + id + '/sua'}>Chỉnh sửa</Link></div>
    {saved && <p className="notice" role="status">Đã lưu sản phẩm.</p>}
    <div className="dashboard-grid price-grid">
      <div className="panel"><h2>Giá nhập hiện tại</h2><strong>{money(product.purchase_price)}</strong></div>
      <div className="panel"><h2>Giá bán hiện tại</h2><strong>{money(product.retail_price)}</strong></div>
    </div>
    <section className="panel history"><h2>Lịch sử giá</h2>
      {prices.length === 0 ? <p className="muted">Chưa có giá được ghi nhận.</p> :
        <div className="table-scroll"><table><thead><tr><th>Thời điểm</th><th>Giá nhập</th><th>Giá bán</th><th>Người ghi nhận</th></tr></thead>
          <tbody>{prices.map(row => <tr key={row.id}><td>{dateTime(row.effective_at)}</td><td>{money(row.purchase_price)}</td><td>{money(row.retail_price)}</td><td>{row.display_name ?? 'Dữ liệu giả lập'}</td></tr>)}</tbody>
        </table></div>}
    </section>
    <section className="panel history"><h2>Lịch sử thao tác</h2>
      {audit.length === 0 ? <p className="muted">Chưa có thao tác được ghi nhận.</p> :
        <ul className="audit">{audit.map(row => <li key={row.id}><strong>{row.event === 'create' ? 'Tạo sản phẩm' : 'Chỉnh sửa'} · {row.display_name}</strong>
          <small>{dateTime(row.occurred_at)}</small><p>{row.reason}</p>
          {row.before_data && <details><summary>Xem trước và sau khi sửa</summary>
            <p>Trước: {row.before_data.sku} · {row.before_data.name} · {row.before_data.unit} · {row.before_data.active ? 'Đang sử dụng' : 'Ngừng sử dụng'} · {money(row.before_data.purchase_price)} / {money(row.before_data.retail_price)}</p>
            <p>Sau: {row.after_data.sku} · {row.after_data.name} · {row.after_data.unit} · {row.after_data.active ? 'Đang sử dụng' : 'Ngừng sử dụng'} · {money(row.after_data.purchase_price)} / {money(row.after_data.retail_price)}</p>
          </details>}</li>)}</ul>}
    </section>
  </>;
}
