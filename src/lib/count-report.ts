export type CountReportLine = {
  sku:string;name:string;initial:string;received:string;increase:string|null;decrease:string|null;sold:string;
  actual:string;buy:string|null;retail:string|null;inventoryValue:string|null;revenue:string|null;cost:string|null;gross:string|null;
};
export const countColumns = [
  ['sku','Mã hàng'],['name','Tên sản phẩm'],['initial','Tồn đầu kỳ'],['received','Nhập trong kỳ'],
  ['increase','Điều chỉnh tăng'],['decrease','Điều chỉnh giảm'],['sold','Số lượng đã bán trong kỳ'],
  ['actual','Tồn thực tế cuối kỳ'],['buy','Giá nhập'],['retail','Giá bán'],['inventoryValue','Giá trị tồn'],
  ['revenue','Doanh thu lý thuyết'],['cost','Giá vốn hàng đã bán'],['gross','Lợi nhuận gộp lý thuyết'],
] as const;
export const countIndicators = [
  ['initial','Tồn đầu kỳ',false],['received','Tổng nhập trong kỳ',false],
  ['sold','Đã bán trong kỳ',false],['actual','Tồn thực tế cuối kỳ',false],
  ['cost','Giá vốn hàng đã bán',true],['inventoryValue','Giá trị hàng tồn đã xác định',true],
  ['revenue','Doanh thu lý thuyết',true],['gross','Lợi nhuận gộp lý thuyết',true],
] as const;
export function summarizeCount(lines:CountReportLine[]) {
  return Object.fromEntries(countIndicators.map(([key])=>{
    const values=lines.map(line=>line[key]).filter(value=>value!==null);
    return [key,values.length&&(key==='inventoryValue'||values.length===lines.length)
      ?String(values.reduce((sum,value)=>sum+BigInt(value),0n)):null];
  }));
}
