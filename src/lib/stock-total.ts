export function stockTotal(summary: { knownQuantity: string; unknownCount: number; unknownSkus: string[] }, total: number) {
  const names = new Intl.ListFormat('vi-VN').format(summary.unknownSkus);
  return {
    title: summary.unknownCount ? 'Tồn đã xác định' : 'Tồn hiện tại',
    quantity: total > summary.unknownCount ? summary.knownQuantity : null,
    warning: summary.unknownCount ? `${summary.unknownCount} mã chưa xác định tồn kho: ${names}` : null,
  };
}
