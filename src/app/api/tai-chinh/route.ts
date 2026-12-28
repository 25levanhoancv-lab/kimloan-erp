import { hasSameOrigin } from '../../../lib/request-origin';
import { currentUser } from '../../../server/auth';
import { changeFinance, expenseBreakdown, expenseOverview, financeHistory, financeList, revenueTotal, voidExpense } from '../../../server/finance';
import { check, record, StockError } from '../../../server/stock-input';
import { xlsx } from '../../../server/stock-xlsx';
import { need, readAccess, transaction } from '../../../server/stock-ledger';
import { revenueDashboard,resolveRevenue,supplementPeriodFinance } from '../../../server/revenue-report';
import { profitReport } from '../../../server/profit-report';
import { netProfitLabel } from '../../../lib/profit-formula';
import { syncPosRevenue } from '../../../server/pos-report';

function failure(error: unknown) {
  if (error instanceof StockError) return Response.json({message:error.message}, {status:error.status});
  if ((error as {code?: string})?.code === '23505') return Response.json({message:'Ngày này đã có doanh thu. Hãy chỉnh sửa bản ghi hiện có.'},{status:409});
  return Response.json({message:'Không thể xử lý dữ liệu tài chính.'},{status:500});
}

export async function GET(request: Request) {
  try {
    const actor = await currentUser();
    check(actor&&actor.role!=='staff','Tài khoản chưa có quyền xem dữ liệu tài chính.',403);
    const query = new URL(request.url).searchParams;
    const revenue = query.get('so') === 'doanh-thu';
    const access = await transaction(client => readAccess(client,actor));
    if(query.get('op')==='profit-export'){
      for(const right of ['profit','cost','purchase','revenueRead','expenseRead','excelOut'] as const)need(access,right);
      const r=await profitReport(query.get('tu')??undefined,query.get('den')??undefined,query.get('ky')??undefined);
      return xlsx(['Chỉ tiêu','Số tiền (VNĐ)'],[['Phạm vi',r.scopeLabel],['Doanh thu lý thuyết',r.sale],['Giá vốn hàng đã bán',r.cost],
        ['Lợi nhuận gộp lý thuyết',r.gross],['Doanh thu thực tế',r.revenue],['Khuyến mãi và mất hàng',r.gap],['Lợi nhuận gộp thực tế',r.actual],
        ['Chi phí đầu tư ban đầu',r.investment],['Chi phí hoạt động đã ghi',r.operating],['Tổng chi phí',r.expenses],[netProfitLabel,r.net],
        ...(r.operating===null?[['Ghi chú','Chi phí hoạt động trong phạm vi chưa xác định.']]:[])],'KIMLOAN-loi-nhuan');
    }
    need(access,revenue?'revenueRead':'expenseRead');
    if(!revenue&&query.get('op')==='expense-overview')return Response.json(await expenseOverview());
    if(revenue&&query.get('op')==='revenue-dashboard') return Response.json(await transaction(client=>revenueDashboard(client,query)));
    const id = query.get('lich-su');
    if (id) {
      check(/^[1-9]\d{0,17}$/.test(id),'Mã bản ghi không hợp lệ.');
      return Response.json(await financeHistory(id,revenue),{headers:{'Cache-Control':'no-store'}});
    }
    if (!revenue && query.has('tong-hop')) return Response.json(await expenseBreakdown(query),{headers:{'Cache-Control':'no-store'}});
    const exportAll = query.get('xuat') === '1';
    if (exportAll) need(access,'excelOut');
    const rows = await financeList(query,revenue,exportAll);
    if (!exportAll) return Response.json(rows,{headers:{'Cache-Control':'no-store'}});
    const vnDate = (value:string|null) => value?.split('-').reverse().join('/')??'Chưa xác định';
    return revenue
      ? xlsx(['Ngày','Doanh thu thực tế (VNĐ)','Ghi chú','Người cập nhật'],
        rows.map(row=>[vnDate(row.entry_date),revenueTotal(row),row.note,row.updated_by]), 'KIMLOAN-doanh-thu')
      : xlsx(['Ngày','Loại','Hạng mục','Nội dung','Người chi','Số tiền (VNĐ)','Ghi chú'],
        rows.map(row=>[vnDate(row.entry_date),row.kind==='investment'?'Đầu tư ban đầu':'Hoạt động',row.category,row.description,row.payer,row.amount,row.note]), 'KIMLOAN-chi-phi');
  } catch(error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    check(hasSameOrigin(request.headers),'Yêu cầu không hợp lệ.',403);
    const actor = await currentUser();
    check(actor&&actor.role!=='staff','Tài khoản chưa có quyền ghi dữ liệu tài chính.',403);
    const body=record(await request.json());
    if(body.op==='sync-pos-revenue')return Response.json(await syncPosRevenue(actor));
    if(body.op==='void-expense')return Response.json(await voidExpense(actor,body));
    if(body.op==='resolve-revenue') return Response.json(await transaction(client=>resolveRevenue(client,actor,body)));
    if(body.op==='supplement-period-finance') return Response.json(await transaction(client=>supplementPeriodFinance(client,actor,body)));
    return Response.json(await changeFinance(actor,body),{headers:{'Cache-Control':'no-store'}});
  } catch(error) { return failure(error); }
}
