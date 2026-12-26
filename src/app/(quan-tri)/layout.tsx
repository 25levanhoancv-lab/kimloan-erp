import Link from 'next/link';
import Image from 'next/image';
import { LogOut } from 'lucide-react';
import { requireUser } from '../../server/auth';
import { logoutAction } from '../actions';
import { Navigation } from '../ui';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser(true);
  return <div className="shell">
    <aside className="sidebar">
      <Link className="brand" href={user.role==='staff'?'/pos':'/'}><Image src="/kim-loan-logo.png" width={38} height={38} alt="" unoptimized/>
        <span>THỜI TRANG KIM LOAN<small>KIM LOAN ERP</small></span></Link>
      <Navigation reports={user.role==='owner'} staff={user.role==='staff'}/>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="top-title"><Navigation mobile reports={user.role==='owner'} staff={user.role==='staff'}/></div>
        <div className="account"><span className="avatar" aria-hidden="true">{user.display_name.charAt(0)}</span>
          <span><strong>{user.display_name}</strong><small>{user.role === 'owner' ? 'Chủ dự án' : user.role==='staff'?'Nhân viên bán hàng':'Người quản lý'}</small></span>
          <form action={logoutAction}><button className="icon-button" type="submit" aria-label="Đăng xuất" title="Đăng xuất"><LogOut size={19}/></button></form>
        </div>
      </header>
      <main className="main">{children}</main>
    </div>
  </div>;
}
