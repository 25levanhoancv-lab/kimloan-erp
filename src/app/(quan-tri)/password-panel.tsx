'use client';

import {useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';

export function PasswordPanel() {
  const router=useRouter();
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy) return;
    const data=new FormData(event.currentTarget);
    if(data.get('newPassword')!==data.get('confirm')) {setStatus('Hai mật khẩu mới chưa khớp.');return;}
    setBusy(true);
    setStatus('');
    try {
      const result=await fetch('/api/mat-khau',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({oldPassword:data.get('oldPassword'),newPassword:data.get('newPassword')})});
      if(!result.ok) throw new Error((await result.json()).message);
      router.replace('/dang-nhap');
      router.refresh();
    } catch(error) {setStatus(error instanceof Error?error.message:'Không thể đổi mật khẩu.');}
    finally {setBusy(false);}
  }
  return <section className="panel history"><h2>Đổi mật khẩu</h2>
    <form className="stack" onSubmit={submit}>
      <label>Mật khẩu hiện tại <input name="oldPassword" type="password" autoComplete="current-password" required maxLength={128}/></label>
      <label>Mật khẩu mới <input name="newPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128}/></label>
      <label>Nhập lại mật khẩu mới <input name="confirm" type="password" autoComplete="new-password" required minLength={12} maxLength={128}/></label>
      <button className="button primary" disabled={busy}>Đổi mật khẩu</button>
    </form>
    {status && <p role="status">{status}</p>}
  </section>;
}
