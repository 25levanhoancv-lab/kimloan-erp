import type { Kind, Permission } from '../../../server/stock-input';

export type Access = { owner: boolean; allowed: Permission[] };
export type View = 'inventory' | 'receipts' | 'sales' | 'counts';
export const titles = { inventory: 'Tồn kho', receipts: 'Nhập hàng', sales: 'Hàng đã bán', counts: 'Kiểm kê' };
export const kindNames = { receipt: 'Nhập hàng', sale_day: 'Bán theo ngày', sale_period: 'Bán theo kỳ', count: 'Kiểm kê', adjust: 'Điều chỉnh' };
export type Item = { id: string; sku: string; name: string; opening: string | null; received: string; sold: string; up: string; down: string; quantity: string | null; inventoryValue:string|null; purchasePrice:string|null; retailPrice:string|null; retailValue:string|null };
export type Doc = { id: string; code: string; kind: Kind; version: number; starts_at: string; ends_at: string | null;
  note: string; display_name: string; quantity: string; amount: string | null; canceled: boolean;
  receipt_reconciliation:'pending'|'reflected'|'additional'|null };
export type DocLine = { product_id: string; sku: string; name: string; quantity: string; entered_total: string | null;
  system_quantity: string | null; unit_price: string | null; amount: string | null; reason: string; adjustment: string | null;
  adjustment_reason: string | null; requested_at: string | null; approved_at: string | null;
  requested_name: string | null; approved_name: string | null; before_quantity: string | null; after_quantity: string | null; self_approved: boolean | null };
export type Detail = { document: Doc; lines: DocLine[]; showPrice: boolean;
  history: { operation: string; happened_at: string; reason: string; display_name: string }[] };
export type Page<T> = { items: T[]; total: number; page: number };
export type Inventory = Page<Item> & { clock: { opened_at: string; version: number } | null;
  historicalOpening:{before_day:string}|null;valuationVisible:boolean;retailVisible:boolean;
  pendingReceipts:{code:string;quantity:string}[];
  summary: Omit<Item,'id'|'sku'|'name'|'opening'|'purchasePrice'|'retailPrice'> & {knownQuantity:string;unknownCount:number;unknownSkus:string[];unknownValueCount:number;
    potentialGross:string|null;unknownPurchaseSkus:string[];unknownRetailSkus:string[];unknownGrossSkus:string[]} };

export async function stockApi<T>(query: Record<string, string> = {}, payload?: object | FormData) {
  const response = await fetch('/api/kho?' + new URLSearchParams(query), {
    cache: 'no-store',
    ...(payload ? { method: 'POST', headers: payload instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
      body: payload instanceof FormData ? payload : JSON.stringify(payload) } : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? 'Không mở được dữ liệu kho.');
  return result as T;
}

export async function download(query: Record<string, string>) {
  const response = await fetch('/api/kho?' + new URLSearchParams(query));
  if (!response.ok) throw new Error((await response.json()).message);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1] ?? 'KIMLOAN.xlsx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const number = new Intl.NumberFormat('vi-VN');
const date = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const fmt = (value?: string | null) => value != null ? number.format(BigInt(value)) : 'Chưa xác định';
export const money = (value?: string | null) => value != null ? fmt(value) + ' ₫' : 'Chưa xác định';
export const at = (value?: string | null) => value ? date.format(new Date(value)).replace(',', ' ·') : '—';
export const localValue = (value: string) => new Date(Date.parse(value) + 25200000).toISOString().slice(0, 16);
