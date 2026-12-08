import Link from 'next/link';
import { ArrowUpRight, Boxes, ListChecks, Tag } from 'lucide-react';
import { requireUser } from '../../server/auth';
import { listProducts } from '../../server/products';

export default async function Dashboard() {
  const account = await requireUser();
  const result = account.role === 'owner' ? await listProducts('', 1) : null;
  return <>
    <div className="page-title"><div><p className="eyebrow">CHI NHÁNH TÚY LOAN</p><h1>Tổng quan</h1><p className="muted">Theo dõi tình trạng các phân hệ của KIM LOAN ERP.</p></div>
      {result && <Link className="button primary" href="/san-pham">Mở danh mục <ArrowUpRight size={17}/></Link>}</div>
    <p className="notice">Môi trường kiểm thử cục bộ · Dữ liệu giả lập</p>
    <div className="dashboard-grid">
      {result && <Link className="panel dashboard-card" href="/san-pham"><span className="feature-icon"><Tag size={21}/></span><h2>Sản phẩm</h2><strong>{new Intl.NumberFormat('vi-VN').format(result.total)}</strong><span className="muted">Mã trong danh mục kiểm thử</span></Link>}
      <Link className="panel dashboard-card" href="/hang-ton"><span className="feature-icon"><Boxes size={21}/></span><h2>Hàng tồn & đã bán</h2><span className="muted">Tồn kho, nhập hàng, ghi bán và kiểm kê</span></Link>
      <Link className="panel dashboard-card" href="/cai-dat"><span className="feature-icon"><ListChecks size={21}/></span><h2>Quyền truy cập</h2><span className="muted">Xem vai trò hiện tại</span></Link>
    </div>
  </>;
}
