import {mondayOfWeek} from './week-start';

export const posPeriods = {
  week: 'Tuần này',
  previousWeek: 'Tuần trước',
  month: 'Tháng này',
  previous: 'Tháng trước',
  quarter: '3 tháng gần nhất',
  all: 'Tất cả',
  custom: 'Tùy chọn',
} as const;

type Period = keyof typeof posPeriods;
const vietnamDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
const validDay = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(value + 'T00:00Z').toJSON()?.slice(0, 10) === value;

export function posDateScope(mode?: string, start = '', end = '', now = new Date()) {
  const period: Period = mode && Object.hasOwn(posPeriods, mode) ? mode as Period : 'month';
  const today = vietnamDay.format(now);
  const [year, month] = today.split('-').map(Number);
  const date = (offset: number, day: number) => new Date(Date.UTC(year, month - 1 + offset, day)).toISOString().slice(0, 10);
  switch (period) {
    case 'week': return {period, from: mondayOfWeek(today), to: today};
    case 'previousWeek': {
      const monday = Date.parse(mondayOfWeek(today)+'T00:00:00Z');
      const dayMs = 24*60*60*1000;
      return {period,from:new Date(monday-7*dayMs).toISOString().slice(0,10),
        to:new Date(monday-dayMs).toISOString().slice(0,10)};
    }
    case 'custom': return {period, from: start, to: end, invalid: !validDay(start) || !validDay(end) || start > end};
    case 'previous': return {period, from: date(-1, 1), to: date(0, 0)};
    case 'quarter': return {period, from: date(-2, 1), to: today};
    case 'all': return {period, from: undefined, to: today};
    default: return {period, from: date(0, 1), to: today};
  }
}
