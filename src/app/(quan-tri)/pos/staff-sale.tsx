'use client';

import {useEffect,useRef,useState,type FormEvent} from 'react';

type Product={code:string;name:string;price:number};
type Line=Product & {size:string;qty:number};
type Receipt={short:string;total:number;items:Line[]};
const money=(value:number)=>value.toLocaleString('vi-VN')+' ₫';
const normalize=(text:string)=>text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d');

export function StaffSale(){
 const [products,setProducts]=useState<Product[]>([]);
 const [query,setQuery]=useState('');
 const [items,setItems]=useState<Line[]>([]);
 const [receipt,setReceipt]=useState<Receipt>();
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [ready,setReady]=useState(false);
 const [method,setMethod]=useState('Tiền mặt');
 const [discount,setDiscount]=useState(0);
 const pending=useRef<{key:string;data:string}|null>(null);
 const posting=useRef(false);
 useEffect(()=>{
   const controller=new AbortController();
   fetch('/api/pos-staff',{signal:controller.signal})
     .then(async response=>{if(!response.ok)throw Error();return response.json();})
     .then(data=>{setProducts(data.products);setReady(true);})
     .catch(()=>{if(!controller.signal.aborted)setMessage('Chưa tải được danh mục bán hàng. Hãy tải lại trang.');});
   return ()=>controller.abort();
 },[]);
 const productsShown=products.filter(product=>normalize(product.code+' '+product.name).includes(normalize(query.trim())));
 const subtotal=items.reduce((sum,item)=>sum+item.price*item.qty,0);

 async function save(event:FormEvent<HTMLFormElement>){
   event.preventDefault();
   if(posting.current||!items.length)return;
   const form=event.currentTarget;
   const fields=new FormData(form);
   const data=JSON.stringify({items:items.map(({code,size,qty,price})=>({code,size,qty,price})),method,
     discount,transfer:Number(fields.get('transfer')??0),customer:String(fields.get('customer')??''),phone:String(fields.get('phone')??'')});
   const previous=pending.current;
   if(previous&&previous.data!==data){setMessage('Đơn trước chưa xác minh được. Hãy giữ nguyên nội dung rồi thử lưu lại.');return;}
   const key=previous?.key??crypto.randomUUID();
   pending.current={key,data};
   posting.current=true;setBusy(true);setMessage('');
   try{
     const response=await fetch('/api/pos-staff',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,...JSON.parse(data)})});
     const result=await response.json();
     if(!response.ok){
       if(response.status===400||response.status===409)pending.current=null;
       throw Error(result.error||'Chưa xác nhận được kết quả lưu.');
     }
     pending.current=null;
     setReceipt(result.receipt);setItems([]);setDiscount(0);setMethod('Tiền mặt');form.reset();
   }catch(error){setMessage(error instanceof Error?error.message:'Chưa xác nhận được kết quả lưu.');}
   finally{posting.current=false;setBusy(false);}
 }
 return <>
   <div className="page-title"><h1>Bán hàng POS</h1></div>
   {receipt&&<section className="panel staff-pos-receipt" aria-label="Hóa đơn vừa lưu">
     <p role="status">Đã lưu đơn <strong>{receipt.short}</strong></p>
     <ul>{receipt.items.map((item,index)=><li key={index}>{item.code} · {item.name} · {item.size} × {item.qty}</li>)}</ul>
     <p>Tổng thanh toán <strong>{money(receipt.total)}</strong></p>
     <button type="button" className="button secondary" onClick={()=>window.print()}>In hóa đơn</button>
   </section>}
   {message&&<p className="notice error" role="alert">{message}</p>}
   <div className="staff-pos">
     <section className="panel">
       <h2>Chọn sản phẩm</h2>
       <label>Tìm mã hoặc tên<input type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label>
       {!ready&&!message&&<p role="status">Đang tải quầy bán hàng…</p>}
       <div className="staff-pos-products">{productsShown.map(item=><button type="button" className="button secondary" key={item.code}
         disabled={busy||!!pending.current} onClick={()=>{setReceipt(undefined);setItems(values=>[...values,{...item,qty:1,size:''}]);}}>
         <strong>{item.code}</strong><span>{item.name}</span><span>{money(item.price)}</span>
       </button>)}</div>
     </section>
     <form className="panel form-stack" onSubmit={save}>
       <h2>Đơn hàng</h2>
       {items.map((item,index)=><div className="staff-pos-line" key={index}>
         <strong>{item.code} · {item.name}</strong>
         <label>Size<input list="staff-pos-sizes" value={item.size} maxLength={20} disabled={busy||!!pending.current}
           onChange={event=>setItems(values=>values.map((line,i)=>i===index?{...line,size:event.target.value}:line))}/></label>
         <label>Số lượng<input type="number" min={1} max={999} required value={item.qty||''} disabled={busy||!!pending.current}
           onChange={event=>setItems(values=>values.map((line,i)=>i===index?{...line,qty:Number(event.target.value)}:line))}/></label>
         <button type="button" className="button secondary" disabled={busy||!!pending.current} onClick={()=>setItems(values=>values.filter((_,i)=>i!==index))}>Bỏ món</button>
       </div>)}
       <datalist id="staff-pos-sizes">{['S','M','L','XL','2XL','3XL','4','6','8','10','12'].map(size=><option key={size} value={size}/>)}</datalist>
       <label>Tên khách<input name="customer" maxLength={120} readOnly={busy||!!pending.current}/></label>
       <label>Số điện thoại<input name="phone" type="tel" maxLength={24} readOnly={busy||!!pending.current}/></label>
       <label>Giảm giá<input type="number" min={0} max={subtotal} value={discount} disabled={busy||!!pending.current}
         onChange={event=>setDiscount(Number(event.target.value))}/></label>
       <label>Thanh toán<select value={method} disabled={busy||!!pending.current} onChange={event=>setMethod(event.target.value)}>
         {['Tiền mặt','Chuyển khoản','Kết hợp'].map(value=><option key={value}>{value}</option>)}
       </select></label>
       {method==='Kết hợp'&&<label>Tiền chuyển khoản<input type="number" name="transfer" min={1} max={Math.max(1,subtotal-discount-1)} required readOnly={busy||!!pending.current}/></label>}
       <p>Tổng thanh toán <strong>{money(subtotal-discount)}</strong></p>
       <button className="button primary" disabled={busy||!items.length}>{busy?'Đang lưu…':pending.current?'Xác minh lại đơn':'Lưu đơn bán hàng'}</button>
     </form>
   </div>
 </>;
}
