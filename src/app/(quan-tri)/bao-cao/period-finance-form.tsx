'use client';

import {useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';

export function PeriodFinanceForm({period}:{period:string}){
  const router=useRouter();
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState('');

  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const values=Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setMessage('');
    try{
      const response=await fetch('/api/tai-chinh',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...values,op:'supplement-period-finance',ref:period}),
      });
      const result=await response.json();
      setMessage(result.message);
      if(response.ok)router.refresh();
    }catch{
      setMessage('Không thể xác minh kết quả. Hãy tải lại báo cáo trước khi thử lại.');
    }finally{
      setSaving(false);
    }
  }

  return <details>
    <summary>Bổ sung tài chính sau chốt kỳ</summary>
    <form className="stock-toolbar report-toolbar" onSubmit={save}>
      <label>Doanh thu thực tế (đ)<input name="revenue" inputMode="numeric" pattern="[0-9]+" required/></label>
      <label>Ngày cuối tính doanh thu<input name="through" type="date" required/></label>
      <label>Mã hàng còn thiếu giá vốn<input name="sku" maxLength={60} required/></label>
      <label>Đơn giá vốn (đ)<input name="unitCost" inputMode="numeric" pattern="[0-9]+" required/></label>
      <label>Căn cứ đối soát<input name="reason" maxLength={300} required/></label>
      <button className="button primary" disabled={saving}>Lưu tài chính của kỳ</button>
      {message&&<p role="status">{message}</p>}
    </form>
  </details>;
}
