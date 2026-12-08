export const permissions = {
  stock: 'Xem tồn kho',
  receipts: 'Xem lịch sử nhập hàng',
  receiptWrite: 'Tạo, sửa và hủy đợt nhập',
  purchase: 'Xem giá nhập',
  saleWrite: 'Ghi nhận hàng bán',
  saleEdit: 'Chỉnh sửa hàng bán',
  count: 'Thực hiện kiểm kê',
  propose: 'Lập đề nghị điều chỉnh',
  approve: 'Phê duyệt điều chỉnh',
  excelIn: 'Nhập Excel',
  excelOut: 'Xuất Excel',
  cost: 'Xem giá vốn khi có phương pháp được duyệt',
  expenseRead: 'Xem chi phí',
  expenseWrite: 'Ghi và sửa chi phí',
  revenueRead: 'Xem doanh thu',
  revenueWrite: 'Ghi và sửa doanh thu',
  profit: 'Xem báo cáo lợi nhuận cùng các quyền dữ liệu nguồn',
} as const;

export type Permission = keyof typeof permissions;
export type Kind = 'receipt' | 'sale_day' | 'sale_period' | 'count';
export type Line = { sku: string; quantity: string; price: string | null; reason: string };
export type Entry = {
  kind: Kind; code: string; start: string; end: string | null; note: string; reason: string;
  lines: Line[]; id: string | null; version: number | null; preview: string | null;
};

export class StockError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export function check(condition: unknown, message: string, status?: number): asserts condition {
  if (!condition) throw new StockError(message, status);
}

export function record(value: unknown) {
  check(value && typeof value === 'object' && !Array.isArray(value), 'Dữ liệu không hợp lệ.');
  return value as Record<string, unknown>;
}

export function text(value: unknown, label: string, limit: number, required = false) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  check(trimmed.length <= limit && (!required || trimmed.length > 0), label + ' không hợp lệ.');
  return trimmed;
}

export function integer(value: unknown, label: string, positive = false) {
  check(typeof value === 'string' && /^[0-9]{1,19}$/.test(value), label + ' phải là số nguyên.');
  const n = BigInt(value);
  check(n <= 9223372036854775807n && (!positive || n > 0n), label + ' nằm ngoài giới hạn.');
  return n.toString();
}

export function identifier(value: unknown) {
  return integer(value, 'Mã bản ghi', true);
}

export function moment(value: unknown) {
  check(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value), 'Chọn ngày và giờ Việt Nam hợp lệ.');
  const asUtc = new Date(value + ':00Z');
  check(Number.isFinite(asUtc.valueOf()) && asUtc.toISOString().slice(0, 16) === value, 'Ngày hoặc giờ không tồn tại.');
  return new Date(value + ':00+07:00').toISOString();
}

export function openingInput(value: unknown) {
  const row = record(value);
  const startsAt = moment(row.start);
  check(Date.parse(startsAt) <= Date.now(), 'Mốc tồn đầu không thể ở tương lai.');
  return { startsAt, version: row.version == null ? null : integer(row.version, 'Phiên bản tồn đầu', true),
    includesEarlier: row.includesEarlier === true, reason: text(row.reason, 'Lý do', 300, true), lines: parseLines(row.lines, 'count') };
}

function parseLines(value: unknown, kind: Kind, editing = false) {
  check(Array.isArray(value) && value.length >= 1 && value.length <= 250, 'Mỗi lần ghi từ 1 đến 250 dòng.');
  const seen = new Set<string>();
  return value.map((item, index) => {
    const row = record(item);
    const sku = text(row.sku, 'Mã sản phẩm dòng ' + (index + 1), 60, true);
    check(!seen.has(sku), 'Mã bị lặp trong cùng lần ghi: ' + sku);
    seen.add(sku);
    const quantity = integer(row.quantity, 'Số lượng của ' + sku, kind === 'receipt' || kind === 'sale_day');
    const value = text(row.price, 'Đơn giá của ' + sku, 19, kind === 'receipt' && !editing);
    const price = kind === 'count' || !value ? null : integer(value, 'Đơn giá của ' + sku);
    return { sku, quantity, price, reason: text(row.reason, 'Nguyên nhân', 300) };
  });
}

export function entryInput(value: unknown): Entry {
  const row = record(value);
  const kind = row.kind;
  check(kind === 'receipt' || kind === 'sale_day' || kind === 'sale_period' || kind === 'count', 'Loại chứng từ không hợp lệ.');
  let start: string;
  let end: string | null = null;
  if (kind === 'sale_day') {
    check(typeof row.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(row.day), 'Chọn ngày bán.');
    const time = text(row.time, 'Giờ bán', 5);
    start = moment(row.day + 'T' + (time || '00:00'));
    if (!time) end = new Date(Date.parse(start) + 86400000).toISOString();
    check(!row.id || row.version, 'Thiếu phiên bản chỉnh sửa.');
  } else {
    start = moment(row.start);
    if (kind === 'sale_period') {
      end = moment(row.end);
      check(end > start && Date.parse(end) <= Date.now(), 'Mốc kết thúc phải sau mốc bắt đầu và không ở tương lai.');
    }
  }
  check(Date.parse(start) <= Date.now(), 'Thời điểm nghiệp vụ không thể ở tương lai.');
  const version = row.id ? Number(integer(row.version, 'Phiên bản', true)) : null;
  check(!version || Number.isSafeInteger(version), 'Phiên bản không hợp lệ.');
  return {
    kind, start, end, code: text(row.code, 'Mã chứng từ', 60, true), note: text(row.note, 'Ghi chú', 600),
    lines: parseLines(row.lines, kind, Boolean(row.id)),
    id: row.id ? identifier(row.id) : null, version,
    reason: text(row.reason, 'Lý do chỉnh sửa', 300, Boolean(row.id)),
    preview: text(row.preview, 'Mã xác nhận', 64) || null,
  };
}
