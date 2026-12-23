export function profitFormula(input:{sale:string|null;cost:string|null;revenue:string|null;expenses:string|null}) {
  const minus=(a:string|null,b:string|null)=>a===null||b===null?null:String(BigInt(a)-BigInt(b));
  const gross=minus(input.sale,input.cost);
  const actual=minus(input.revenue,input.cost);
  return {...input,gross,actual,gap:minus(input.sale,input.revenue),net:minus(actual,input.expenses)};
}

export function percent(value:string|null,base:string|null) {
  if(value===null||base===null||BigInt(base)===0n)return null;
  const a=BigInt(value),b=BigInt(base);
  const abs=(n:bigint)=>n<0n?-n:n;
  const rounded=(abs(a)*20000n+abs(b))/(2n*abs(b));
  return ((a<0n)!==(b<0n)?-1:1)*Number(rounded)/100;
}
export const netProfitLabel='Lợi nhuận ròng sau chi phí đã ghi';

export function marginGap(theoretical:number|null,actual:number|null) {
  if(theoretical===null||actual===null)return null;
  return (Math.round(theoretical*100)-Math.round(actual*100))/100;
}
