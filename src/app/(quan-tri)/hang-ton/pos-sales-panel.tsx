'use client';

import {useEffect,useState} from 'react';
import {stockApi,fmt} from './stock-browser';

type Row={day:string;sku:string;name:string;size:string;sold:number;returned:number};
type Report={sales:Row[];incomplete:string[]};
const displayDate=(day:string)=>day.split('-').reverse().join('/');

export function PosSalesPanel(){
  const [filter,setFilter]=useState({from:'2026-12-20',to:''});
  const [data,setData]=useState<Report>();
  const [issue,setIssue]=useState('');
  useEffect(()=>{
    let live=true;
    setData(undefined);setIssue('');
    stockApi<Report>({op:'pos-sales',...filter})
      .then(result=>{if(live)setData(result);})
      .catch(error=>{if(live)setIssue(error.message);});
    return ()=>{live=false;};
  },[filter]);
  const sold=data?.sales.reduce((sum,row)=>sum+row.sold-row.returned,0);
  return <section className="panel table-panel">
    <h2>Hàng đã bán thực tế qua POS</h2>
    <form className="stock-toolbar" onSubmit={event=>{
      event.preventDefault();
      const fields=new FormData(event.currentTarget);
      setFilter({from:String(fields.get('from')),to:String(fields.get('to'))});
    }}>
      <label>Từ ngày <input type="date" name="from" min="2026-12-20" defaultValue={filter.from} /></label>
      <label>Đến ngày <input type="date" name="to" min="2026-12-20" defaultValue={filter.to} /></label>
      <button className="button secondary">Xem số bán POS</button>
    </form>
    {issue&&<p className="notice error" role="alert">{issue}</p>}
    {!data&&!issue&&<p>Đang tải giao dịch POS.</p>}
    {!!data?.incomplete.length&&<p className="notice">Có hóa đơn thiếu chi tiết mã hoặc size ngày {data.incomplete.map(displayDate).join(', ')}. Số lượng chỉ gồm các dòng đủ dữ liệu.</p>}
    {data&&<><p><strong>{fmt(String(sold??0))}</strong> sản phẩm bán ròng theo dữ liệu POS đã phân loại.</p>
      {data.sales.length?<div className="table-scroll"><table>
        <thead><tr><th>Ngày</th><th>Mã hàng</th><th>Tên sản phẩm</th><th>Size</th><th>Bán và giao khi đổi</th><th>Nhận lại khi đổi</th><th>Bán ròng</th></tr></thead>
        <tbody>{data.sales.map(row=><tr key={JSON.stringify([row.day,row.sku,row.size])}>
          <td>{displayDate(row.day)}</td><td>{row.sku}</td><td>{row.name}</td><td>{row.size}</td>
          <td>{fmt(String(row.sold))}</td><td>{fmt(String(row.returned))}</td><td>{fmt(String(row.sold-row.returned))}</td>
        </tr>)}</tbody>
      </table></div>:<p>Chưa có hàng bán POS trong khoảng ngày này.</p>}
    </>}
  </section>;
}
