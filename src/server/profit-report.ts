import 'server-only';
import type { PoolClient } from 'pg';
import { percent,profitFormula } from '../lib/profit-formula';
import { transaction,type Access } from './stock-ledger';
import { salesReport } from './sales-report';
import { check,moment } from './stock-input';
import { confirmedRevenue } from './revenue-report';

type Scope={period?:string;from?:string;to?:string;latest?:boolean};
const date=(x:string)=>moment(x+'T00:00').slice(0,10);
const allAccess:Access=()=>true;
const sum=(values:(string|null)[])=>values.length&&values.every(v=>v!==null)
  ?String(values.reduce((a,v)=>a+BigInt(v!),0n)):null;

export async function computeProfit(client:PoolClient,scope:Scope) {
  let from=scope.from||null,to=scope.to||null;
  if(from)date(from);if(to)date(to);
  check(!from||!to||from<=to,'Khoảng ngày không hợp lệ.');
  const sales=await salesReport(client,allAccess,new URLSearchParams(),true);
  const valid=sales.items.filter(row=>!row.canceled);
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
  const partialSales=!cumulative&&!selected&&valid.some(row=>intersect(row.startsOn,row.endsOn)&&!inside(row.startsOn,row.endsOn));
  const lines=(selected?[selected]:cumulative?valid:valid.filter(row=>inside(row.startsOn,row.endsOn))).flatMap(row=>row.lines);
  const sale=partialSales?null:sum(lines.map(l=>l.revenue));
  const cost=partialSales?null:sum(lines.map(l=>l.cost));
  const spending=await client.query<{kind:string;total:string|null;undated:string|null;through:string|null}>(`
    SELECT kind,sum(amount) FILTER (WHERE $1 OR entry_date IS NOT NULL AND ($2::date IS NULL OR entry_date >= $2)
        AND ($3::date IS NULL OR entry_date <= $3))::text AS total,
      sum(amount) FILTER(WHERE entry_date IS NULL)::text AS undated,
      sum(amount) FILTER(WHERE entry_date IS NULL OR entry_date <= $3::date)::text AS through
    FROM finance_entries WHERE voided_at IS NULL AND kind IN ('investment','operating') GROUP BY kind`,[cumulative,from,to]);
  const [investment,operating]=['investment','operating'].map(kind=>usable?spending.rows.find(r=>r.kind===kind)?.total??null:null);
  const expenses=sum([investment,operating].filter(v=>v!==null));
  const undated=sum(spending.rows.map(r=>r.undated).filter(v=>v!==null));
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
  const revenue=exact?(exact.resolution==='daily'?exact.daily:exact.amount)
    :usable&&!partialRevenue&&!conflictingRevenue?sum([daily,...matches.map(x=>x.amount)].filter(x=>x!==null)):null;
  const formula=profitFormula({sale,cost,revenue,expenses:sum([investment,operating])});
  const knownInvestment=selected&&usable?spending.rows.find(r=>r.kind==='investment')?.through??null:investment;
  const comparisonExpenses=sum([knownInvestment,operating].filter(x=>x!==null));
  const remaining=formula.actual===null||comparisonExpenses===null?null:String(BigInt(formula.actual)-BigInt(comparisonExpenses));
  const ratios=[
    percent(formula.gross,sale),percent(formula.actual,sale),percent(formula.gap,sale),percent(formula.gap,formula.gross),
    percent(formula.actual,revenue),percent(formula.net,revenue),percent(remaining,sale),
  ];
  return {...formula,expenses,investment,operating,knownInvestment,comparisonExpenses,remaining,ratios,
    remainingMargin:percent(remaining,revenue),period:selected?.id.slice(6),conflict:exact&&exact.daily!==null&&exact.daily!==exact.amount,
    undated,partialSales,partialRevenue,conflictingRevenue,
    options:sales.periods,scopeLabel:selected?.period??(cumulative?'Lũy kế toàn bộ':(from??'…')+' – '+(to??'…'))};
}

export async function profitReport(from?:string,to?:string,period?:string,latest=false) {
  return transaction(client=>computeProfit(client,{from,to,period,latest}));
}
