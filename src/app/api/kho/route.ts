import { hasSameOrigin } from '../../../lib/request-origin';
import type { PoolClient } from 'pg';
import { currentUser, type Account } from '../../../server/auth';
import { check, entryInput, permissions, record, StockError, text, type Permission } from '../../../server/stock-input';
import { need, readAccess, transaction, type Access } from '../../../server/stock-ledger';
import { filters, documentDetail, inventory, inventoryDetail, listDocuments, openingHistory, requireView, settings, views, type View } from '../../../server/stock-read';
import { approve, cancelReceipt, grant, planEntry, postEntry, propose, reconcileReceipt, setOpening } from '../../../server/stock-write';
import { category, parseExcel, periodTemplate, processExcel, readPeriodExcel, template, xlsx } from '../../../server/stock-xlsx';
import { closePeriod, countReport, periods } from '../../../server/stock-period';
import { countColumns, countIndicators } from '../../../lib/count-report';
import { dateUntimed } from '../../../server/stock-period-unknown';
import { skuOrder } from '../../../server/sku-order';
import { stockTotal } from '../../../lib/stock-total';
import { salesReport } from '../../../server/sales-report';
import { posReport, firstPosDay } from '../../../server/pos-report';
import { posStock } from '../../../server/pos-stock';
import { correctPosSku } from '../../../server/pos-sku-correction';
import { readPosState } from '../../../server/pos-proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
}

function errorResponse(error: unknown) {
  if (error instanceof StockError) return json({ message: error.message }, error.status);
  const code = (error as { code?: string } | null)?.code;
  if (code === '23505') return json({ message: 'Dữ liệu đã được ghi trước đó. Hãy tải lại và kiểm tra.' }, 409);
  console.error('Lỗi thao tác kho:', code ?? (error instanceof Error ? error.name : 'unknown'));
  return json({ message: 'Có lỗi kỹ thuật. Giao dịch chưa được lưu.' }, 500);
}

async function account() {
  const actor = await currentUser();
  check(actor, 'Vui lòng đăng nhập.', 401);
  check(actor.role!=='staff','Tài khoản nhân viên chỉ được bán hàng POS.',403);
  return actor;
}

function selected(query: URLSearchParams) {
  const view = query.get('view') as View | null;
  check(view && views.includes(view), 'Phân hệ không hợp lệ.');
  return view;
}

const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
function localDate(date: Date | null) { return date ? timeFormat.format(date).replace(',', '') : null; }

async function exportData(client: PoolClient, access: Access, query: URLSearchParams, retailVisible:boolean) {
  need(access, 'excelOut');
  const view = selected(query);
  requireView(access, view);
  const f = filters(query);
  if (view === 'inventory') {
    const result = await inventory(client, access, f.search, 1, true,retailVisible);
    const total=stockTotal(result.summary,result.total);
    const headings=['Mã','Sản phẩm','Tồn đầu','Nhập','Bán','Tăng','Giảm','Tồn hiện tại'];
    if(result.valuationVisible)headings.push('Đơn giá nhập','Giá trị tồn theo giá nhập');
    if(result.retailVisible)headings.push('Đơn giá bán lẻ','Giá trị tồn theo giá bán');
    const rows=result.items.map(row=>[row.sku,row.name,row.opening,row.received,row.sold,row.up,row.down,row.quantity??'Chưa xác định',
      ...(result.valuationVisible?[row.purchasePrice,row.inventoryValue]:[]),
      ...(result.retailVisible?[row.retailPrice,row.retailValue]:[])]);
    rows.push([null,'Tổng cộng',null,result.summary.received,result.summary.sold,result.summary.up,result.summary.down,total.quantity??'Chưa xác định',
      ...(result.valuationVisible?[null,result.summary.inventoryValue]:[]),
      ...(result.retailVisible?[null,result.summary.retailValue]:[])]);
    if(total.warning) rows.push([null,total.warning]);
    if(result.retailVisible)rows.push([null,'Lợi nhuận gộp tiềm năng từ hàng tồn',result.summary.potentialGross]);
    if(result.valuationVisible&&result.summary.unknownPurchaseSkus.length)rows.push([null,'Giá trị theo giá nhập chỉ gồm các mã đủ dữ liệu.']);
    if(result.retailVisible&&result.summary.unknownGrossSkus.length)rows.push([null,'Lợi nhuận tiềm năng chỉ gồm các mã có đủ tồn kho và cả hai đơn giá.']);
    return xlsx(headings,rows,'KIMLOAN-ton-kho');
  }
  if(view==='sales') {
    const report=await salesReport(client,access,query,true);
    const headings=['Mã chứng từ','Nguồn','Kỳ bán hàng','Ngày kiểm kê','Mã hàng','Tên sản phẩm','Số lượng','Doanh thu lý thuyết','Giá vốn','Lợi nhuận gộp','Người ghi nhận','Trạng thái'];
    const rows=report.items.flatMap(d=>(d.lines.length?d.lines:[{sku:'',name:'',sold:'0',revenue:null,cost:null,gross:null}]).map(l=>
      [d.code,d.source==='inventory'?'Kiểm kê':'Nhập thủ công',d.period,d.inspection,l.sku,l.name,l.sold,
        l.revenue??'Chưa xác định',l.cost??'Chưa xác định',l.gross??'Chưa xác định',d.actor,d.canceled?'Đã hủy':'Có hiệu lực']));
    check(rows.length<=10000,'Hãy thu hẹp bộ lọc để xuất tối đa 10.000 dòng.');
    rows.push(['Tổng có hiệu lực',null,null,null,null,null,report.summary.sold,report.summary.revenue,report.summary.cost,report.summary.gross]);
    return xlsx(headings,rows,'KIMLOAN-hang-da-ban');
  }
  const result = await listDocuments(client, access, view, { ...f, exportAll: true });
  const rows: (string | null)[][] = [];
  const heading = ['Chứng từ','Loại','Bắt đầu','Kết thúc','Mã hàng','Sản phẩm','Số lượng','Tình trạng','Người nhập','Ghi chú'];
  if (view === 'counts') heading.push('Tồn hệ thống','Chênh lệch','Nguyên nhân','Người đề nghị','Người duyệt','Tự duyệt');
  if (result.showPrice) heading.push('Đơn giá (VNĐ)','Thành tiền (VNĐ)');
  for (const row of result.items) {
    const detail = await documentDetail(client, access, row.id);
    for (const line of detail.lines) {
      const values = [row.code, row.kind === 'receipt' ? 'Nhập' : row.kind === 'count' ? 'Kiểm kê' : row.kind === 'sale_period' ? 'Bán theo kỳ' : 'Bán theo ngày',
        localDate(row.starts_at), localDate(row.ends_at), line.sku,line.name,line.quantity,
        row.canceled ? 'Đã hủy' : 'Có hiệu lực', row.display_name, row.note];
      if (view === 'counts') values.push(
        line.system_quantity, String(BigInt(line.quantity) - BigInt(line.system_quantity)), line.adjustment_reason ?? line.reason,
        line.requested_name, line.approved_name, line.self_approved ? 'Có' : null);
      if (result.showPrice) values.push(line.unit_price,line.amount);
      rows.push(values);
      check(rows.length <= 10000, 'Hãy thu hẹp bộ lọc để xuất tối đa 10.000 dòng.');
    }
  }
  return xlsx(heading, rows, 'KIMLOAN-' + view);
}

export async function GET(request: Request) {
  try {
    const actor = await account();
    const query = new URL(request.url).searchParams;
    if(query.get('op')==='pos-stock')return json(await posStock(actor));
    if(query.get('op')==='pos-sales'){
      check(actor.role==='owner','Chỉ chủ dự án được xem hàng bán từ POS.',403);
      const from=query.get('from')||firstPosDay;
      const to=query.get('to')||undefined;
      check(/^\d{4}-\d\d-\d\d$/.test(from)&&(!to||(/^\d{4}-\d\d-\d\d$/.test(to)&&to>=from)),'Khoảng ngày không hợp lệ.');
      const {sales,incomplete,daily}=await posReport(from,to);
      const netRevenue=daily.length?String(daily.reduce((total,[,amount])=>total+BigInt(amount),0n)):null;
      if(query.get('catalog')==='1'){
        const products=await transaction(async client=>(await client.query('SELECT sku,name FROM products')).rows);
        return json({sales,incomplete,netRevenue,products});
      }
      return json({sales,incomplete,netRevenue});
    }
    return await transaction(async client => {
      const access = await readAccess(client, actor);
      switch (query.get('op')) {
        case 'access':
          return json({ owner: actor.role === 'owner', allowed: Object.keys(permissions).filter(key => access(key as Permission)) });
        case 'periods': return json((await periods(client,actor)).map(({snapshot,...row})=>({...row,snapshot:{title:snapshot.title}})));
        case 'period-report':
          return json(await countReport(client,actor,text(query.get('ref'),'Mã kỳ',60,true)));
        case 'period-export': {
          need(access,'excelOut');
          const result=await countReport(client,actor,text(query.get('ref'),'Mã kỳ',60,true));
          const numeric=(value:string|null)=>value===null?'Chưa xác định':/^-?\d{1,15}$/.test(value)?Number(value):value;
          const rows:(string|number|null)[][]=result.items.map((line,index)=>[index+1,...countColumns.map(([key])=>
            key==='sku'||key==='name'?line[key]:numeric(line[key]))]);
          rows.push([],['Kỳ kiểm kê',result.title],
            ['Ngày kiểm kê',result.cutoffDate?.split('-').reverse().join('/')??localDate(result.cutoff)??'Chưa xác định']);
          if(!result.cutoff) rows.push(['Giờ kiểm kê','Chưa xác định']);
          for(const [key,label] of countIndicators) rows.push([label,numeric(result.summary[key])]);
          return xlsx(['STT',...countColumns.map(([,label])=>label)],rows,'KIMLOAN-kiem-ke-'+result.ref);
        }
        case 'sales-report': return json(await salesReport(client,access,query));
        case 'period-template':
          check(actor.role==='owner','Chỉ chủ dự án được lập kỳ kiểm kê.',403);
          return periodTemplate();
        case 'settings':
          return json(await settings(client, actor));
        case 'catalog':
          check(actor.role === 'owner' || (['receiptWrite','saleWrite','saleEdit','count'] as const).some(access),
            'Tài khoản chưa được cấp quyền tra cứu sản phẩm.', 403);
          return json({ items: (await client.query(`
            SELECT p.sku,p.name FROM products p WHERE $1='' OR strpos(lower(p.sku),lower($1))>0 OR strpos(lower(p.name),lower($1))>0
            ORDER BY ${skuOrder} LIMIT 50
          `, [text(query.get('q'), 'Tìm kiếm', 160)])).rows });
        case 'openingHistory':
          return json({ items: await openingHistory(client, actor) });
        case 'movements':
          return json(await inventoryDetail(client, access, query.get('id'), query.get('at') ?? undefined));
        case 'document':
          return json(await documentDetail(client, access, query.get('id')));
        case 'template': {
          need(access, 'excelIn');
          const kind = category(query.get('type'));
          if (kind === 'products') check(actor.role === 'owner', 'Chỉ chủ dự án được nhập danh mục.', 403);
          else need(access, kind === 'receipt' ? 'receiptWrite' : kind === 'sales' ? 'saleWrite' : 'count');
          return template(kind);
        }
        case 'export':
          return exportData(client, access, query,actor.role==='owner');
        case 'excelHistory':
          need(access, 'excelIn');
          return json({ items: (await client.query(`
            SELECT i.category,i.file_name,i.row_count,i.imported_at,u.display_name FROM stock_excel_imports i JOIN users u ON u.id=i.actor_id
            WHERE $1 OR i.actor_id=$2 ORDER BY i.id DESC LIMIT 50
          `, [actor.role === 'owner', actor.id])).rows });
        default: {
          const view = selected(query);
          const f = filters(query);
          return json(view === 'inventory' ? await inventory(client, access, f.search, f.page,false,actor.role==='owner')
            : await listDocuments(client, access, view, f));
        }
      }
    });
  } catch (error) { return errorResponse(error); }
}

async function edit(client: PoolClient, actor: Account, access: Access, body: Record<string, unknown>) {
  switch (body.op) {
    case 'period-preview': return closePeriod(client,actor,body,false);
    case 'period-close': return closePeriod(client,actor,body,true);
    case 'period-date': return dateUntimed(client,actor,body);
    case 'opening': return setOpening(client, actor, body);
    case 'preview': {
      const input = entryInput(body);
      check(input.kind === 'sale_period', 'Chỉ đối chiếu tổng bán theo kỳ.');
      const plan = await planEntry(client, access, input);
      return { token: plan.token, items: plan.plan.map(line => ({ sku: line.sku, recorded: line.known, entered: line.entered, quantity: line.quantity })) };
    }
    case 'save': return postEntry(client, actor, access, entryInput(body));
    case 'cancel': return cancelReceipt(client, actor, access, body);
    case 'receipt-reconcile': return reconcileReceipt(client,actor,body);
    case 'propose': return propose(client, actor, access, body);
    case 'approve': return approve(client, actor, access, body);
    case 'grant': return grant(client, actor, body);
    default: throw new StockError('Thao tác không hợp lệ.');
  }
}

async function bounded(request: Request, max: number) {
  check(Number(request.headers.get('content-length') ?? 0) <= max, 'Nội dung vượt giới hạn.', 413);
  check(request.body, 'Yêu cầu thiếu dữ liệu.');
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      total += result.value.byteLength;
      if (total > max) {
        await reader.cancel();
        throw new StockError('Nội dung vượt giới hạn.', 413);
      }
      parts.push(result.value);
    }
  } finally { reader.releaseLock(); }
  return new Response(new Uint8Array(Buffer.concat(parts)), { headers: { 'content-type': request.headers.get('content-type') ?? '' } });
}

export async function POST(request: Request) {
  try {
    const actor = await account();
    check(hasSameOrigin(request.headers), 'Yêu cầu không đến từ phiên ứng dụng hiện tại.', 403);
    if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
      const data = await bounded(request, 2200000);
      let form: FormData;
      try { form = await data.formData(); } catch { throw new StockError('Tệp tải lên không đúng định dạng.'); }
      const file = form.get('file');
      check(file instanceof File, 'Chọn tệp Excel.');
      if(form.get('category')==='count-period') {
        check(actor.role==='owner','Chỉ chủ dự án được lập kỳ kiểm kê.',403);
        return json({lines:await readPeriodExcel(file)});
      }
      const kind = category(form.get('category'));
      const confirmed = text(form.get('confirmed'), 'Mã xác nhận', 64) || undefined;
      // Check permissions before decompressing an upload, then recheck inside the write transaction.
      await transaction(async client => {
        const access = await readAccess(client, actor);
        need(access, 'excelIn');
        if (kind === 'products') check(actor.role === 'owner', 'Chỉ chủ dự án được nhập danh mục.', 403);
        else need(access, kind === 'receipt' ? 'receiptWrite' : kind === 'sales' ? 'saleWrite' : 'count');
      });
      const book = await parseExcel(kind, file);
      return await transaction(async client => json(await processExcel(client, actor, await readAccess(client, actor), book, confirmed)));
    }
    const data = await bounded(request, 300000);
    let input: unknown;
    try { input = await data.json(); } catch { throw new StockError('Dữ liệu gửi lên không đúng định dạng.'); }
    const body=record(input);
    if(body.op==='pos-correct-sku'){
      check(actor.role==='owner','Chỉ chủ dự án được sửa mã hàng trên báo cáo POS.',403);
      const state=await readPosState();
      return await transaction(async client=>json(await correctPosSku(client,actor,body,state)));
    }
    return await transaction(async client => json(await edit(client, actor, await readAccess(client, actor), body)));
  } catch (error) { return errorResponse(error); }
}
