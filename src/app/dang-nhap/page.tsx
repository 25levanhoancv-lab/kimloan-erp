import { ShoppingBag } from 'lucide-react';
import { redirect } from 'next/navigation';
import { currentUser } from '../../server/auth';
import { LoginForm } from '../ui';

export default async function Login() {
  if (await currentUser()) redirect('/');
  return <main className="login">
    <section className="login-brand">
      <div className="brand"><span className="brand-mark"><ShoppingBag size={21}/></span><div>KIM LOAN ERP<small>Chi nhánh Túy Loan</small></div></div>
      <div><p className="eyebrow">THỜI TRANG KIM LOAN</p><h1>Quản trị kinh doanh</h1><p>Chi nhánh Túy Loan</p></div>
    </section>
    <section className="login-content"><div><h2>Đăng nhập</h2><LoginForm/></div></section>
  </main>;
}
