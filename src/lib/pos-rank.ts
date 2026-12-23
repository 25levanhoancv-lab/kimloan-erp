type Product={sku:string;name:string};
type Row=Product & {size:string;sold:number;returned:number};
export const posSkuOrder=new Intl.Collator('vi',{numeric:true});
export const unknownPosSize='Chưa ghi size';
export function rankedPosSizes(sizes:Map<string,number>){
  return [...sizes].sort(([a,n],[b,m])=>Number(a===unknownPosSize)-Number(b===unknownPosSize)||m-n||posSkuOrder.compare(a,b));
}

export function rankPosSales(data:{products:Product[];sales:Row[]}){
  const products=new Map<string,Product & {quantity:number;sizes:Map<string,number>}>();
  for(const product of data.products) products.set(product.sku,{...product,quantity:0,sizes:new Map()});
  for(const row of data.sales){
    const product=products.get(row.sku)??{sku:row.sku,name:row.name,quantity:0,sizes:new Map<string,number>()};
    const size=row.size===unknownPosSize?unknownPosSize:row.size.toUpperCase();
    const quantity=row.sold-row.returned;
    product.quantity+=quantity;
    product.sizes.set(size,(product.sizes.get(size)??0)+quantity);
    products.set(row.sku,product);
  }
  return [...products.values()].sort((a,b)=>b.quantity-a.quantity||posSkuOrder.compare(a.sku,b.sku));
}
