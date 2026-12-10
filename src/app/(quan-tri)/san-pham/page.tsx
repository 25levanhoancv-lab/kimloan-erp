import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import { forbidden } from 'next/navigation';
import { requireUser } from '../../../server/auth';
import { listProducts, productPageSize } from '../../../server/products';
import { money } from '../../format';

export default async function Products({ searchParams }: { searchParams: Promise<{ q?: string | string[]; trang?: string | string[] }> }) {
  if ((await requireUser()).role !== 'owner') forbidden();
  const params = await searchParams;
  const search = typeof params.q === 'string' ? params.q.trim().slice(0, 160) : '';
  const page = typeof params.trang === 'string' && /^[1-9][0-9]{0,7}$/.test(params.trang) ? Number(params.trang) : 1;
  const { items, total } = await listProducts(search, page);
  const offset = (page - 1) * productPageSize;
  const hasNext = offset + productPageSize < total;
  const query = (index: number) => '/san-pham?' + new URLSearchParams({ q: search, trang: String(index) });
  return <>
    <div className="page-title"><div><h1>Thông tin sản phẩm</h1><p className="muted">Quản lý mã hàng, giá nhập, giá bán và lịch sử thay đổi.</p></div>
      <Link className="button primary" href="/san-pham/them"><Plus size={18}/>Thêm sản phẩm</Link></div>
    <section className="panel table-panel">
      <div className="table-tools"><form action="/san-pham" className="search">
        <input name="q" defaultValue={search} placeholder="Tìm mã hoặc tên sản phẩm" aria-label="Tìm mã hoặc tên sản phẩm" maxLength={160}/>
        <button className="button secondary"><Search size={17}/>Tìm kiếm</button>
        {search && <Link href="/san-pham" className="text-link">Bỏ lọc</Link>}
      </form><span className="muted">{total} sản phẩm</span></div>
      <div className="table-scroll"><table><thead><tr><th scope="col" className="product-row-number">STT</th><th>Mã</th><th>Tên sản phẩm</th><th>Đơn vị</th><th>Giá nhập</th><th>Giá bán</th><th>Trạng thái</th></tr></thead>
      <tbody>{items.map((item, index) => <tr key={item.id}><td className="product-row-number">{offset + index + 1}</td><td><Link className="text-link" href={'/san-pham/' + item.id}>{item.sku}</Link></td>
        <td>{item.name}</td><td>{item.unit}</td><td>{money(item.purchase_price)}</td><td>{money(item.retail_price)}</td>
        <td><span className={item.active ? 'status active' : 'status'}>{item.active ? 'Đang sử dụng' : 'Ngừng sử dụng'}</span></td></tr>)}</tbody></table></div>
      {items.length === 0 && <p className="empty muted">Không tìm thấy sản phẩm.</p>}
      {(page > 1 || hasNext) && <div className="pagination">
        {page > 1 && <Link href={query(page - 1)} className="button secondary">Trang trước</Link>}
        <span>Trang {page}</span>
        {hasNext && <Link href={query(page + 1)} className="button secondary">Trang sau</Link>}
      </div>}
    </section>
  </>;
}
