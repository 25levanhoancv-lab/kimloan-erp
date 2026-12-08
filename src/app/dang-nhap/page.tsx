import { redirect } from 'next/navigation';
import Image from 'next/image';
import { currentUser } from '../../server/auth';
import { LoginForm } from '../ui';

export default async function Login() {
  if (await currentUser()) redirect('/');
  return <main className="login">
    <section className="login-brand">
      <div className="brand"><Image src="/kim-loan-logo.png" width={54} height={54} alt="" unoptimized/>
        <div>THỜI TRANG KIM LOAN<small>KIM LOAN ERP</small></div></div>
      <div><p className="eyebrow">CHI NHÁNH TÚY LOAN</p><h1>Quản trị kinh doanh</h1></div>
    </section>
    <section className="login-content"><div><h2>Đăng nhập</h2><LoginForm/></div></section>
  </main>;
}
