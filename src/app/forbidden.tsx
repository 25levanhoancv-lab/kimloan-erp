import Link from 'next/link';

export default function Forbidden() {
  return <main className="standalone"><section className="panel"><h1>Chưa được cấp quyền</h1><p className="muted">Hãy liên hệ Kiệt nếu bạn cần quyền truy cập khu vực này.</p><Link className="button primary" href="/">Về Tổng quan</Link></section></main>;
}
