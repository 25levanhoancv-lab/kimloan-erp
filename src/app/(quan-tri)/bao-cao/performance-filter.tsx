'use client';

import {useState} from 'react';
import {performanceModes} from '../../../lib/business-performance';
import type {performanceScope} from '../../../lib/business-performance';

export function PerformanceFilter({scope,periods,preserve}:{
  scope:ReturnType<typeof performanceScope>;
  periods:{id:string;title:string}[];
  preserve:Record<string,string|undefined>;
}){
  const [mode,setMode]=useState(scope.mode);
  return <form className="stock-toolbar report-toolbar" action="/bao-cao#hieu-qua" method="get">
    {Object.entries(preserve).map(([key,value])=>value&&<input key={key} type="hidden" name={key} value={value}/>)}
    <label>Phạm vi hiệu quả kinh doanh<select name="hq" value={mode} onChange={event=>setMode(event.target.value as typeof mode)}>
      {Object.entries(performanceModes).map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select></label>
    {mode==='inventory'&&<label>Đợt kiểm kê<select name="hqKy" defaultValue={scope.period} required>
      <option value="">Chọn đợt</option>
      {periods.map(option=><option key={option.id} value={option.id.slice(6)}>{option.title}</option>)}
    </select></label>}
    {mode==='month'&&<label>Tháng<input key={mode} name="hqMoc" type="month" defaultValue={mode===scope.mode?scope.key:undefined} required/></label>}
    {mode==='year'&&<label>Năm<input key={mode} name="hqMoc" type="number" min={1000} max={9999} defaultValue={mode===scope.mode?scope.key:undefined} required/></label>}
    {mode==='quarter'&&<label>Quý<input key={mode} name="hqMoc" placeholder="Ví dụ 2026-Q4" pattern="[1-9][0-9]{3}-Q[1-4]" defaultValue={mode===scope.mode?scope.key:undefined} required/></label>}
    {mode==='custom'&&<>
      <label>Từ ngày<input name="hqTu" type="date" defaultValue={scope.mode===mode?scope.from:undefined} required/></label>
      <label>Đến ngày<input name="hqDen" type="date" defaultValue={scope.mode===mode?scope.to:undefined} required/></label>
    </>}
    <button className="button primary">Xem hiệu quả kinh doanh</button>
  </form>;
}
