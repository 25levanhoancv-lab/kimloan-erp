export function profitFormula(input:{sale:string|null;cost:string|null;revenue:string|null;expenses:string|null}) {
  const minus=(a:string|null,b:string|null)=>a===null||b===null?null:String(BigInt(a)-BigInt(b));
  const gross=minus(input.sale,input.cost);
  const actual=minus(input.revenue,input.cost);
  return {...input,gross,actual,gap:minus(input.sale,input.revenue),net:minus(actual,input.expenses)};
}
