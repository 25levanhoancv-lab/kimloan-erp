'use server';

import { redirect } from 'next/navigation';
import { currentUser, signIn, signOut } from '../server/auth';
import { parseId, saveProduct } from '../server/products';

export type FormState = { message?: string };

function field(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

export async function loginAction(_: FormState, data: FormData): Promise<FormState> {
  const username = field(data, 'username').toLowerCase();
  const password = data.get('password');
  if (!username || username.length > 64 || typeof password !== 'string' || !password || password.length > 128) {
    return { message: 'Vui lòng kiểm tra tên đăng nhập và mật khẩu.' };
  }
  if (!await signIn(username, password)) return { message: 'Tên đăng nhập hoặc mật khẩu chưa đúng.' };
  redirect('/');
}

export async function logoutAction() {
  await signOut();
  redirect('/dang-nhap');
}

function price(value: string) {
  if (!value) return null;
  if (!/^[0-9]{1,19}$/.test(value)) return undefined;
  const amount = BigInt(value);
  return amount <= 9223372036854775807n ? amount.toString() : undefined;
}

export async function productAction(id: string | null, version: number, _: FormState, data: FormData): Promise<FormState> {
  const user = await currentUser();
  if (user?.role !== 'owner') return { message: 'Bạn chưa được cấp quyền sửa danh mục.' };
  if (id && !parseId(id)) return { message: 'Mã bản ghi không hợp lệ.' };
  const sku = field(data, 'sku');
  const name = field(data, 'name');
  const unit = field(data, 'unit');
  const reason = field(data, 'reason');
  const purchase = price(field(data, 'purchase_price'));
  const retail = price(field(data, 'retail_price'));
  if (!sku || sku.length > 60 || !name || name.length > 160 || !unit || unit.length > 30) {
    return { message: 'Hãy nhập mã, tên và đơn vị trong độ dài cho phép.' };
  }
  if (purchase === undefined || retail === undefined) return { message: 'Giá phải là số nguyên VNĐ không âm hoặc để trống.' };
  if ((id && !reason) || reason.length > 300) return { message: 'Hãy nhập lý do chỉnh sửa, tối đa 300 ký tự.' };

  let savedId: string | null;
  try {
    savedId = await saveProduct({
      sku, name, unit, active: data.get('active') === 'on',
      purchase_price: purchase, retail_price: retail, reason: reason || 'Tạo sản phẩm',
    }, user.id, id ?? undefined, version);
  } catch (error) {
    if ((error as { code?: string }).code === '23505') return { message: 'Mã sản phẩm đã tồn tại.' };
    throw error;
  }
  if (!savedId) return { message: 'Sản phẩm đã thay đổi. Hãy tải lại trang và kiểm tra trước khi lưu.' };
  redirect('/san-pham/' + savedId + '?da-luu=1');
}
