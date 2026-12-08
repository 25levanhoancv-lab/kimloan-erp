import Link from 'next/link';

export default function NotFound() {
  return <main className="standalone"><section className="panel"><h1>Không tìm thấy trang</h1><p className="muted">Đường dẫn hoặc bản ghi không tồn tại.</p><Link className="button primary" href="/">Về Tổng quan</Link></section></main>;
}
