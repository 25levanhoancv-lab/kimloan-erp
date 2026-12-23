'use client';

import {useState} from 'react';
import {posPeriods} from '../../../lib/pos-date-scope';

export function PosReportFilter({period,from,to,inventory}:{
  period:keyof typeof posPeriods;from?:string;to:string;inventory?:string;
}){
  const [mode,setMode]=useState(period);
  return <form className="stock-toolbar report-toolbar" action="/bao-cao" method="get">
    {inventory&&<input type="hidden" name="ky" value={inventory}/>}
    <label>Khoảng thời gian POS
      <select name="period" value={mode} onChange={event=>setMode(event.target.value as typeof mode)}>
        {Object.entries(posPeriods).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    {mode==='custom'&&<>
      <label>Từ ngày<input name="tu" type="date" defaultValue={from} required/></label>
      <label>Đến ngày<input name="den" type="date" defaultValue={to} required/></label>
    </>}
    <button type="submit" className="button primary">Áp dụng</button>
  </form>;
}
