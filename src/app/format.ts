const number = new Intl.NumberFormat('vi-VN');
const date = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });
const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

export function money(value: string | null) {
  return value === null ? 'Chưa nhập' : number.format(BigInt(value)) + '\u00a0₫';
}

export function dateTime(value: Date) {
  return date.format(value) + ' · ' + time.format(value);
}
