type ValuedItem={sku:string;inventoryValue:string|null;retailValue:string|null};

export function inventoryValuation(rows:ValuedItem[]){
  const purchased=rows.filter(row=>row.inventoryValue!==null);
  const retail=rows.filter(row=>row.retailValue!==null);
  const paired=retail.filter(row=>row.inventoryValue!==null);
  return {
    inventoryValue:purchased.length?String(purchased.reduce((sum,row)=>sum+BigInt(row.inventoryValue!),0n)):null,
    retailValue:retail.length?String(retail.reduce((sum,row)=>sum+BigInt(row.retailValue!),0n)):null,
    potentialGross:paired.length?String(paired.reduce((sum,row)=>sum+BigInt(row.retailValue!)-BigInt(row.inventoryValue!),0n)):null,
    unknownPurchaseSkus:rows.filter(row=>row.inventoryValue===null).map(row=>row.sku),
    unknownRetailSkus:rows.filter(row=>row.retailValue===null).map(row=>row.sku),
    unknownGrossSkus:rows.filter(row=>row.inventoryValue===null||row.retailValue===null).map(row=>row.sku),
  };
}

export function stockValue(quantity:bigint|null,price:string|null){
  if(quantity===null||quantity<0n)return null;
  if(quantity===0n)return '0';
  return price===null?null:String(quantity*BigInt(price));
}
