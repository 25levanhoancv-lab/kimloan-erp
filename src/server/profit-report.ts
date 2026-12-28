import 'server-only';
import type { PoolClient } from 'pg';
import { percent,profitFormula } from '../lib/profit-formula';
import { transaction,type Access } from './stock-ledger';
import { salesReport } from './sales-report';
import { check,moment } from './stock-input';
import { confirmedRevenue } from './revenue-report';
import { includesInventoryDay } from '../lib/business-performance';

type Scope={period?:string;from?:string;to?:string;latest?:boolean;allClosed?:boolean};
const date=(x:string)=>moment(x+'T00:00').slice(0,10);
const allAccess:Access=()=>true;
const initialExpensePeriod='count:KIEM-KE-DOT-1';
const sum=(values:(string|null)[])=>values.length&&values.every(v=>v!==null)
  ?String(values.reduce((a,v)=>a+BigInt(v!),0n)):null;

export async function computeProfit(client:PoolClient,scope:Scope) {
  let from=scope.from||null,to=scope.to||null;
  if(from)date(from);if(to)date(to);
  check(!from||!to||from<=to,'Khoảng ngày không hợp lệ.');
  const sales=await salesReport(client,allAccess,new URLSearchParams(),true);
  const valid=sales.items.filter(row=>!row.canceled&&(!scope.allClosed||row.source==='inventory'));
  const selected=scope.period?valid.find(row=>row.id==='count:'+scope.period):
    scope.latest?valid.find(row=>row.source==='inventory'):null;
  check(!scope.period||selected,'Không tìm thấy kỳ kiểm kê.',404);
  if(selected){
    from=selected.startsOn;to=selected.endsOn;
    if(from&&to){
      const earlier=valid.filter(row=>row.source==='inventory'&&row.id!==selected.id&&row.endsOn&&row.endsOn<to!)
        .map(row=>row.endsOn!).sort().at(-1);
      if(earlier){const next=new Date(Date.parse(earlier+'T00:00:00Z')+86400000).toISOString().slice(0,10);if(next>from)from=next;}
    }
  }
  const cumulative=!selected&&!from&&!to;
  const usable=Boolean(!selected||from&&to&&from<=to&&
    valid.filter(row=>row.source==='inventory'&&row.endsOn===to).length===1);
  const intersect=(a:string|null,b:string|null)=>!a||!b||(!from||b>=from)&&(!to||a<=to);
  const inside=(a:string|null,b:string|null)=>Boolean(a&&b&&(!from||a>=from)&&(!to||b<=to));
  const initialPeriod=valid.find(row=>row.id===initialExpensePeriod);
  const includeInitialExpenses=selected?.id===initialExpensePeriod||
    Boolean(!selected&&!cumulative&&initialPeriod&&inside(initialPeriod.startsOn,initialPeriod.endsOn));
  const partialSales=!cumulative&&!selected&&valid.some(row=>intersect(row.startsOn,row.endsOn)&&!inside(row.startsOn,row.endsOn));
  const lines=(selected?[selected]:cumulative?valid:valid.filter(row=>inside(row.startsOn,row.endsOn))).flatMap(row=>row.lines);
  const sale=partialSales?null:sum(lines.map(l=>l.revenue));
  const cost=partialSales?null:sum(lines.map(l=>l.cost));
  const spending=await client.query<{kind:string;total:string|null}>(`
    SELECT kind,sum(amount)::text AS total
    FROM finance_entries WHERE voided_at IS NULL AND kind IN ('investment','operating')
      AND ($1 OR CASE WHEN kind='investment' AND source_ref LIKE 'TL-DTBD-%' THEN $4
        ELSE entry_date IS NOT NULL AND ($2::date IS NULL OR entry_date >= $2)
          AND ($3::date IS NULL OR entry_date <= $3) END)
    GROUP BY kind`,[cumulative,from,to,includeInitialExpenses]);
  const [investment,operating]=['investment','operating'].map(kind=>usable?spending.rows.find(r=>r.kind===kind)?.total??null:null);
  const expenses=sum([investment,operating].filter(v=>v!==null));
  const confirmed=await confirmedRevenue(client);
  const exact=selected?confirmed.find(r=>'count:'+r.ref===selected.id):null;
  const periodSources=confirmed.filter(r=>r.resolution!=='daily');
  const matches=cumulative?periodSources:periodSources.filter(r=>inside(r.from,r.to));
  const conflictingRevenue=!exact&&confirmed.some(r=>intersect(r.from,r.to)&&r.daily!==null&&r.daily!==r.amount&&!r.resolution);
  const partialRevenue=!cumulative&&!exact&&periodSources.some(r=>intersect(r.from,r.to)&&!inside(r.from,r.to));
  const daily=(await client.query<{amount:string|null}>(`
    SELECT sum(coalesce(amount::numeric,cash::numeric+transfer))::text AS amount
    FROM finance_entries d WHERE kind='revenue' AND voided_at IS NULL AND ($1::date IS NULL OR entry_date >= $1)
      AND ($2::date IS NULL OR entry_date <= $2)
      AND NOT EXISTS (SELECT 1 FROM finance_period_revenue p WHERE p.period_ref=ANY($3)
        AND d.entry_date BETWEEN p.starts_on AND p.ends_on)`,[from,to,matches.map(r=>r.ref)])).rows[0].amount;
  const revenue=scope.allClosed?sum(valid.map(row=>{
    const entry=confirmed.find(value=>value.ref===row.code);
    if(!entry||(!entry.resolution&&entry.daily!==null&&entry.daily!==entry.amount))return null;
    return entry.resolution==='daily'?entry.daily:entry.amount;
  })):exact?(exact.resolution==='daily'?exact.daily:exact.amount)
    :usable&&!partialRevenue&&!conflictingRevenue?sum([daily,...matches.map(x=>x.amount)].filter(x=>x!==null)):null;
  // An empty set of recorded deductions leaves the gross result intact; it does not assert actual expenses were zero.
  const formula=profitFormula({sale,cost,revenue,expenses:usable?expenses??'0':null});
  const ratios={
    theoretical:percent(formula.gross,sale),actualOnTheoretical:percent(formula.actual,sale),gapOnTheoretical:percent(formula.gap,sale),
    netOnTheoretical:percent(formula.net,sale),actualMargin:percent(formula.actual,revenue),
    netMargin:percent(formula.net,revenue),grossLoss:percent(formula.gap,formula.gross),
  };
  return {...formula,expenses,investment,operating,ratios,includeInitialExpenses,
    containedPeriods:valid.filter(row=>row.source==='inventory'&&intersect(row.startsOn,row.endsOn)),
    period:selected?.id.slice(6),conflict:exact&&exact.daily!==null&&exact.daily!==exact.amount,
    partialSales,partialRevenue,conflictingRevenue,
    options:sales.periods,scopeLabel:selected?.period??(cumulative?'Lũy kế toàn bộ':(from??'…')+' – '+(to??'…'))};
}

export async function profitReport(from?:string,to?:string,period?:string,latest=false,allClosed=false) {
  return transaction(client=>computeProfit(client,{from,to,period,latest,allClosed}));
}

export function businessPerformance(scope:{from?:string;to:string;period?:string}) {
  return transaction(async client=>{
    const {items,periods}=await salesReport(client,allAccess,new URLSearchParams(),true);
    const inventory=items.filter(row=>row.source==='inventory'&&!row.canceled);
    const selected=scope.period?inventory.find(row=>row.id==='count:'+scope.period):undefined;
    check(!scope.period||selected,'Không tìm thấy kỳ kiểm kê.',404);
    const to=selected?selected.endsOn:scope.to;
    let from=selected?selected.startsOn:scope.from??null;
    if(selected&&from&&to){
      const previous=inventory.filter(row=>row.endsOn&&row.endsOn<to).map(row=>row.endsOn!).sort().at(-1);
      if(previous){
        const next=new Date(Date.parse(previous+'T00:00:00Z')+86400000).toISOString().slice(0,10);
        if(next>from)from=next;
      }
    }
    const dated=!selected||Boolean(from&&to&&from<=to);
    const cumulative=!scope.period&&!scope.from;
    const rows=selected?[selected]:inventory.filter(row=>includesInventoryDay(row.endsOn,from,scope.to));
    const confirmed=await confirmedRevenue(client);
    const revenues=rows.map(row=>{
      const entry=confirmed.find(value=>value.ref===row.id.slice(6));
      return entry?.resolution==='daily'?entry.daily:entry?.amount??null;
    });
    const revenue=sum(revenues);
    const cost=sum(rows.map(row=>row.cost));
    const expenses=(await client.query<{kind:string;total:string}>(`
      SELECT kind,sum(amount)::text AS total FROM finance_entries
      WHERE voided_at IS NULL AND kind IN ('investment','operating')
        AND CASE
          WHEN entry_date IS NULL THEN $3 OR ($4 AND kind='investment' AND source_ref LIKE 'TL-DTBD-%')
          ELSE $5 AND ($1::date IS NULL OR entry_date >= $1) AND entry_date <= $2::date
        END GROUP BY kind`,
      [from,to,cumulative,selected?.id===initialExpensePeriod,dated])).rows;
    const investment=expenses.find(row=>row.kind==='investment')?.total??null;
    const operating=expenses.find(row=>row.kind==='operating')?.total??null;
    const total=sum(expenses.map(row=>row.total));
    const formula=profitFormula({sale:null,revenue,cost,expenses:dated?total??'0':null});
    return {...formula,investment,operating,total,periods,count:rows.length,from,to,dated};
  });
}
