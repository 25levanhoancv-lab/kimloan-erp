import {mondayOfWeek} from './week-start';

export const performanceModes={
  all:'Lũy kế đến hôm nay',week:'Tuần này',month:'Theo tháng',quarter:'Theo quý',year:'Theo năm',
  inventory:'Theo đợt kiểm kê',custom:'Khoảng ngày tùy chọn',
};
const vnDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});
const validDate=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&new Date(value+'T00:00Z').toJSON()?.slice(0,10)===value;

export function includesInventoryDay(day:string|null,from:string|null,to:string) {
  return day===null?!from:day<=to&&(!from||day>=from);
}

export function performanceScope(query:{hq?:string;hqKy?:string;hqMoc?:string;hqTu?:string;hqDen?:string},now=new Date()){
  const mode=query.hq&&Object.hasOwn(performanceModes,query.hq)?query.hq as keyof typeof performanceModes:'all';
  const today=vnDay.format(now);
  const [year,month]=today.split('-').map(Number);
  const quarter=Math.ceil(month/3);
  const key=query.hqMoc||({month:today.slice(0,7),year:String(year),quarter:year+'-Q'+quarter} as Partial<Record<typeof mode,string>>)[mode]||'';
  const date=(year:number,month:number,day:number)=>new Date(Date.UTC(year,month-1,day)).toISOString().slice(0,10);
  let from:string|undefined;
  let to=today;
  if(mode==='week'){
    from=mondayOfWeek(today);
  }else if(mode==='month'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(key)){
    const [y,m]=key.split('-').map(Number);
    from=key+'-01';to=date(y,m+1,0);
  }else if(mode==='year'&&/^[1-9]\d{3}$/.test(key)){
    from=key+'-01-01';to=key+'-12-31';
  }else if(mode==='quarter'&&/^[1-9]\d{3}-Q[1-4]$/.test(key)){
    const [y,q]=key.split('-Q').map(Number);
    const m=q*3-2;
    from=date(y,m,1);to=date(y,m+3,0);
  }else if(mode==='custom'&&query.hqTu&&query.hqDen&&validDate(query.hqTu)&&validDate(query.hqDen)){
    from=query.hqTu;to=query.hqDen;
  }
  if(to>today)to=today;
  return {mode,key,from,to,period:mode==='inventory'?query.hqKy:undefined,
    invalid:mode==='inventory'?!query.hqKy:mode!=='all'&&(!from||from>to)};
}
