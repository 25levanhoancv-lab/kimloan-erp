'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useActionState, useState } from 'react';
import { LayoutDashboard, Boxes, Wallet, Tag, ChartNoAxesCombined, ReceiptText, Settings, Menu } from 'lucide-react';
import { loginAction, productAction } from './actions';

const menu = [
  { url: '/', label: 'Tổng quan', Icon: LayoutDashboard },
  { url: '/hang-ton', label: 'Hàng tồn & đã bán', Icon: Boxes },
  { url: '/chi-phi', label: 'Quản lý chi phí', Icon: Wallet },
  { url: '/san-pham', label: 'Thông tin sản phẩm', Icon: Tag },
  { url: '/loi-nhuan', label: 'Tính lợi nhuận', Icon: ChartNoAxesCombined },
  { url: '/doanh-thu', label: 'Doanh thu hằng ngày', Icon: ReceiptText },
  { url: '/cai-dat', label: 'Cài đặt hệ thống', Icon: Settings },
];

export function Navigation({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  const links = <nav aria-label={mobile ? 'Điều hướng điện thoại' : 'Điều hướng chính'}>
    {menu.map(({ url, label, Icon }) => {
      const current = url === '/' ? pathname === url : pathname.startsWith(url);
      return <Link key={url} href={url} aria-current={current ? 'page' : undefined}><Icon size={19} aria-hidden="true"/>{label}</Link>;
    })}
  </nav>;
  return mobile ? <details className="mobile-nav" key={pathname}><summary aria-label="Mở điều hướng"><Menu size={22}/></summary>{links}</details> : links;
}

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, {});
  return <form action={action} className="form-stack">
    <label>Tên đăng nhập<input name="username" autoComplete="username" required maxLength={64} placeholder="Nhập tên đăng nhập"/></label>
    <label>Mật khẩu<input name="password" type="password" autoComplete="current-password" required maxLength={128} placeholder="Nhập mật khẩu"/></label>
    {state.message && <p className="notice error" role="alert">{state.message}</p>}
    <button className="button primary" disabled={pending}>{pending ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
  </form>;
}

type Draft = { id: string; version: number; sku: string; name: string; unit: string; active: boolean; purchase_price: string | null; retail_price: string | null };
export function ProductForm({ product }: { product?: Draft }) {
  const [state, action, pending] = useActionState(productAction.bind(null, product?.id ?? null, product?.version ?? 0), {});
  const [draft, setDraft] = useState({
    sku: product?.sku ?? '',
    name: product?.name ?? '',
    unit: product?.unit ?? '',
    purchase_price: product?.purchase_price ?? '',
    retail_price: product?.retail_price ?? '',
    reason: '',
  });
  const [active, setActive] = useState(product?.active ?? true);
  function input(name: keyof typeof draft) {
    return {
      name,
      value: draft[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const value = event.currentTarget.value;
        setDraft(current => ({ ...current, [name]: value }));
      },
    };
  }
  return <form action={action} className="panel form-stack">
    <div className="form-grid">
      <label>Mã sản phẩm<input required {...input('sku')} maxLength={60}/></label>
      <label>Tên sản phẩm<input required {...input('name')} maxLength={160}/></label>
      <label>Đơn vị<input required {...input('unit')} maxLength={30}/></label>
      <label className="check"><input type="checkbox" name="active" checked={active} onChange={event => setActive(event.currentTarget.checked)}/> Đang sử dụng</label>
    </div>
    <h2>Bảng giá</h2>
    <p className="muted">Để trống giá chưa có. Nhập 0 nếu giá được xác nhận là 0 ₫.</p>
    <div className="form-grid">
      <label>Giá nhập (VNĐ)<input {...input('purchase_price')} inputMode="numeric" maxLength={19}/></label>
      <label>Giá bán (VNĐ)<input {...input('retail_price')} inputMode="numeric" maxLength={19}/></label>
    </div>
    {product && <label>Lý do chỉnh sửa<textarea required {...input('reason')} maxLength={300} rows={2}/></label>}
    {state.message && <p className="notice error" role="alert">{state.message}</p>}
    <div className="actions"><button className="button primary" disabled={pending}>{pending ? 'Đang lưu…' : 'Lưu sản phẩm'}</button>
      <Link className="button secondary" href={product ? '/san-pham/' + product.id : '/san-pham'}>Quay lại</Link></div>
  </form>;
}
