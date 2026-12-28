'use client';

import { useEffect, useState } from 'react';
import { ArrowDownToLine, Boxes, ClipboardList, PackagePlus, Plus, Search, Sheet, TrendingDown } from 'lucide-react';
import { EntryForm } from './entry-form';
import { ExcelPanel } from './excel-panel';
import { PeriodPanel } from './period-panel';
import { SalesPanel } from './sales-panel';
import { PosSalesPanel } from './pos-sales-panel';
import { PosStockPanel } from './pos-stock-panel';
import { stockTotal } from '../../../lib/stock-total';
import { InventoryMetrics } from '../inventory-metrics';
import { at, download, fmt, kindNames, money, stockApi, titles, type Access, type Detail, type Doc, type Inventory, type Item, type Page, type View } from './stock-browser';

const tabs = [
  { key: 'inventory', Icon: Boxes }, { key: 'receipts', Icon: PackagePlus },
  { key: 'sales', Icon: TrendingDown }, { key: 'counts', Icon: ClipboardList },
] as const;

type OpeningEvent = { happened_at: string; reason: string; display_name: string; after_data: { startsAt: string; lines: { sku: string; quantity: string }[] } };
type Ledger = { product: Item; snapshot: { quantity: string | null } | null; movements: {
  id: string; kind: keyof typeof kindNames; start: string; end: string | null; quantity: string }[] };

export function Warehouse() {
  const [access, setAccess] = useState<Access | null>(null);
  const [view, setView] = useState<View>('inventory');
  const [salesSource,setSalesSource]=useState<'inventory'|'pos'>('inventory');
  const [stockSource,setStockSource]=useState<'inventory'|'pos'>('inventory');
  const [input, setInput] = useState({ q: '', from: '', to: '' });
  const [filter, setFilter] = useState(input);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<(Page<Doc> & { showPrice: boolean }) | Inventory | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [openingHistory, setOpeningHistory] = useState<OpeningEvent[] | null>(null);
  const [stockAt, setStockAt] = useState('');
  const [entry, setEntry] = useState<'new' | 'edit' | 'opening' | null>(null);
  const [excel, setExcel] = useState(false);
  const [issue, setIssue] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  const can = (right: Access['allowed'][number]) => Boolean(access?.allowed.includes(right));
  const mayRead = view === 'inventory' ? can('stock') : view === 'receipts' ? can('receipts')
    : view === 'sales' ? can('saleWrite') || can('saleEdit') : can('count') || can('propose') || can('approve');
  const mayCreate = view === 'receipts' ? can('receiptWrite') : view === 'sales' ? can('saleWrite') : view === 'counts' && can('count');
  const kind = view === 'receipts' ? 'receipt' : view === 'sales' ? 'sale_day' : 'count';
  const detailKind = detail?.document.kind;
  const mayEdit = detail && !detail.document.canceled && (detailKind === 'receipt'
    ? can('receiptWrite') : detailKind !== 'count' && can('saleEdit'));

  useEffect(() => {
    let current = true;
    stockApi<Access>({ op: 'access' }).then(data => { if (current) setAccess(data); })
      .catch(error => { if (current) setIssue(error.message); });
    return () => { current = false; };
  }, []);
  useEffect(() => {
    let current = true;
    if (!mayRead || view==='sales') return;
    setBusy(true);
    stockApi<Inventory | (Page<Doc> & { showPrice: boolean })>({ view, ...filter, page: String(page) })
      .then(data => { if (current) setResult(data); })
      .catch(error => { if (current) setIssue(error.message); })
      .finally(() => { if (current) setBusy(false); });
    return () => { current = false; };
  }, [filter, mayRead, page, revision, view]);

  const show = async (id: string) => {
    setIssue('');
    setEntry(null);
    try { setDetail(await stockApi<Detail>({ op: 'document', id })); }
    catch (error) { setIssue((error as Error).message); }
  };
  const showLedger = async (id: string, cut = '') => {
    setIssue('');
    try { setLedger(await stockApi<Ledger>({ op: 'movements', id, at: cut })); }
    catch (error) { setIssue((error as Error).message); }
  };
  function select(next: View) {
    setView(next); setResult(null); setPage(1); setDetail(null); setLedger(null); setOpeningHistory(null);
    setEntry(null); setIssue(''); setFeedback(''); setBusy(false);
  }
  function saved(message: string) {
    setFeedback(message); setEntry(null); setIssue(''); setRevision(value => value + 1);
  }
  async function change(payload: object) {
    setSaving(true);
    setIssue('');
    try {
      const result = await stockApi<{ message: string }>({}, payload);
      saved(result.message);
      if (detail) await show(detail.document.id);
    } catch (error) { setIssue((error as Error).message); }
    finally { setSaving(false); }
  }
  const liveStock=view==='inventory'&&stockSource==='pos'&&access?.owner&&mayRead;
  const overview = view === 'inventory' && !liveStock && result && 'summary' in result ? result : null;
  const total = overview ? stockTotal(overview.summary,overview.total) : null;
  const docs = result && 'showPrice' in result ? result : null;

  return <>
    <div className="page-title"><div><h1>Hàng tồn &amp; đã bán</h1><p className="muted">Chi nhánh Túy Loan</p></div>
      <div className="actions">{can('excelIn') && <button className="button secondary" type="button" onClick={() => setExcel(!excel)}><Sheet size={17}/>{excel ? 'Đóng Excel' : 'Nhập Excel'}</button>}
        {can('excelOut') && mayRead && view!=='sales' && <button className="button secondary" type="button" onClick={() => void download({ op: 'export', view, ...filter }).catch(error => setIssue(error.message))}><ArrowDownToLine size={17}/>Xuất Excel</button>}</div>
    </div>
    <nav className="stock-tabs" aria-label="Phân hệ kho">
      {tabs.map(({ key, Icon }) => <button key={key} type="button" aria-current={view === key ? 'page' : undefined} onClick={() => select(key)}><Icon size={18}/>{titles[key]}</button>)}
    </nav>
    {feedback && <p className="notice" role="status">{feedback}</p>}
    {issue && <p className="notice error stock-issue" role="alert">{issue}</p>}
    {excel && access && <ExcelPanel access={access} onSaved={saved}/>}
    {view==='counts'&&access?.owner&&<PeriodPanel onSaved={saved} canExport={can('excelOut')}/>}
    {view==='inventory'&&access?.owner&&mayRead&&<nav className="stock-tabs" aria-label="Nguồn tồn kho">
      <button type="button" aria-current={stockSource==='inventory'?'page':undefined} onClick={()=>setStockSource('inventory')}>Tồn kho theo kiểm kê</button>
      <button type="button" aria-current={stockSource==='pos'?'page':undefined} onClick={()=>setStockSource('pos')}>Tồn kho theo POS</button>
    </nav>}
    {liveStock&&<PosStockPanel/>}
    {view==='sales'&&mayRead&&<>
      <nav className="stock-tabs" aria-label="Nguồn hàng đã bán">
        <button type="button" aria-current={salesSource==='inventory'?'page':undefined} onClick={()=>setSalesSource('inventory')}>Hàng đã bán theo kiểm kê</button>
        {access?.owner&&<button type="button" aria-current={salesSource==='pos'?'page':undefined} onClick={()=>setSalesSource('pos')}>Hàng đã bán thực tế</button>}
      </nav>
      {salesSource==='pos'?<PosSalesPanel/>:<SalesPanel revision={revision} canExport={can('excelOut')} onManual={id=>void show(id)}/>}
    </>}
    {access && !mayRead && !mayCreate && <p className="panel">Tài khoản chưa được cấp quyền cho mục này.</p>}
    {overview && <InventoryMetrics inventory={overview}/>}
    {!liveStock&&access && (mayRead || mayCreate) && <div className="stock-toolbar">
      {mayRead && view!=='sales' && <form className="search" onSubmit={event => { event.preventDefault(); setPage(1); setFilter({ ...input }); }}>
        <input aria-label="Tìm mã hoặc tên" placeholder="Tìm mã, tên hoặc chứng từ" maxLength={160} value={input.q} onChange={e => setInput({ ...input, q: e.target.value })}/>
        {view !== 'inventory' && <><label className="stock-date">Từ ngày<input type="date" value={input.from} onChange={e => setInput({ ...input, from: e.target.value })}/></label>
          <label className="stock-date">Đến ngày<input type="date" value={input.to} onChange={e => setInput({ ...input, to: e.target.value })}/></label></>}
        <button className="button secondary"><Search size={16}/>Tìm kiếm</button>
      </form>}
      <div className="actions">
        {view === 'inventory' && access.owner && <>
          <button type="button" className="button secondary" onClick={() => void stockApi<{ items: OpeningEvent[] }>({ op: 'openingHistory' }).then(data => setOpeningHistory(data.items)).catch(error => setIssue(error.message))}>Lịch sử tồn đầu</button>
          <button type="button" className="button primary" onClick={() => { setDetail(null); setEntry('opening'); }}><Plus size={17}/>Thiết lập tồn đầu kỳ</button>
        </>}
        {mayCreate && <button type="button" className={view==='counts'?'button secondary':'button primary'} onClick={() => { setDetail(null); setEntry('new'); }}><Plus size={17}/>{view === 'receipts' ? 'Tạo đợt nhập' : view === 'sales' ? 'Ghi nhận hàng bán' : 'Lập phiếu kiểm kê điều chỉnh'}</button>}
      </div>
    </div>}
    {entry && <EntryForm key={entry + (entry === 'edit' ? detail?.document.id ?? '' : view)} kind={entry === 'edit' ? detail!.document.kind : kind}
      existing={entry === 'edit' ? detail! : undefined} opening={entry === 'opening'} base={overview?.clock?.opened_at} openingVersion={overview?.clock?.version}
      onClose={() => setEntry(null)} onSaved={message => { saved(message); if (entry === 'edit' && detail) void show(detail.document.id); }}/>}
    {openingHistory && <section className="panel stock-detail"><div className="stock-heading"><h2>Lịch sử tồn đầu kỳ</h2><button className="button secondary" onClick={() => setOpeningHistory(null)}>Đóng</button></div>
      {openingHistory.length === 0 && <p className="muted">Chưa thiết lập tồn đầu kỳ.</p>}
      {openingHistory.map((event, index) => <details key={index}><summary>{at(event.happened_at)} · {event.display_name} · {event.reason}</summary>
        <p>Mốc kho: {at(event.after_data.startsAt)}</p><ul>{event.after_data.lines.map(line => <li key={line.sku}>{line.sku}: {fmt(line.quantity)}</li>)}</ul>
      </details>)}</section>}
    {busy && <p className="notice" role="status">Đang tải dữ liệu kho…</p>}
    {overview && <section className="panel table-panel">
      <p className="stock-table-meta">{overview.historicalOpening
        ? 'Tồn đầu lịch sử trước đợt nhập ngày '+overview.historicalOpening.before_day.split('-').reverse().join('/')+' · Giờ chưa xác định'
        : overview.clock?'Mốc tồn đầu: '+at(overview.clock.opened_at):'Ngày giờ tồn đầu chưa xác định.'}</p>
      {overview.valuationVisible&&<p className="stock-table-meta">Đơn giá nhập lấy từ các phiếu nhập đã xác nhận có cùng đơn giá. Tổng cộng tính trên toàn bộ mã khớp bộ lọc.</p>}
      <div className="table-scroll"><table><thead><tr><th>Mã hàng</th><th>Sản phẩm</th><th>Tồn đầu</th><th>Nhập</th><th>Bán</th><th>Tăng</th><th>Giảm</th><th>Tồn</th>
        {overview.valuationVisible&&<><th>Đơn giá nhập</th><th>Giá trị tồn theo giá nhập</th></>}
        {overview.retailVisible&&<><th>Đơn giá bán lẻ</th><th>Giá trị tồn theo giá bán</th></>}
      </tr></thead>
        <tbody>{overview.items.map(item => <tr key={item.id}><td><button className="stock-link" type="button" onClick={() => { setStockAt(''); void showLedger(item.id); }}>{item.sku}</button></td><td>{item.name}</td>
          {[item.opening,item.received,item.sold,item.up,item.down,item.quantity].map((value, index) => <td key={index}>{fmt(value)}</td>)}
          {overview.valuationVisible&&<><td>{money(item.purchasePrice)}</td><td>{money(item.inventoryValue)}</td></>}
          {overview.retailVisible&&<><td>{money(item.retailPrice)}</td><td>{money(item.retailValue)}</td></>}
        </tr>)}</tbody>
        {overview.total>0&&<tfoot><tr><th scope="row" colSpan={3}>Tổng cộng</th>
          {[overview.summary.received,overview.summary.sold,overview.summary.up,overview.summary.down,total?.quantity??null].map((value,index)=><td key={index}>{fmt(value)}</td>)}
          {overview.valuationVisible&&<><td>—</td><td>{money(overview.summary.inventoryValue)}</td></>}
          {overview.retailVisible&&<><td>—</td><td>{money(overview.summary.retailValue)}</td></>}
        </tr></tfoot>}
      </table></div>
      {overview.items.length === 0 && <p className="empty muted">Không tìm thấy sản phẩm.</p>}
    </section>}
    {docs && <section className="panel table-panel">
      <div className="table-scroll"><table><thead><tr><th>Mã chứng từ</th><th>Loại</th><th>Thời điểm bắt đầu</th><th>Số lượng</th>
        {docs.showPrice && <th>{view === 'sales' ? 'Doanh thu lý thuyết' : 'Giá trị đợt nhập'}</th>}<th>Người nhập</th><th>Trạng thái</th></tr></thead>
        <tbody>{docs.items.map(item => <tr key={item.id}><td><button className="stock-link" type="button" onClick={() => void show(item.id)}>{item.code}</button></td><td>{kindNames[item.kind]}</td>
          <td>{at(item.starts_at)}</td><td>{fmt(item.quantity)}</td>{docs.showPrice && <td>{money(item.amount)}</td>}<td>{item.display_name}</td><td>{item.canceled ? 'Đã hủy' : item.receipt_reconciliation==='pending'?'Chờ đối soát tồn kho':'Có hiệu lực'}</td></tr>)}</tbody>
      </table></div>
      {docs.items.length === 0 && <p className="empty muted">Chưa có chứng từ phù hợp.</p>}
    </section>}
    {result && (page > 1 || page * 20 < result.total) && <div className="pagination">
      <button className="button secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trang trước</button>
      <span>Trang {page}</span><button className="button secondary" disabled={page * 20 >= result.total} onClick={() => setPage(page + 1)}>Trang sau</button></div>}
    {ledger && <section className="panel stock-detail">
      <div className="stock-heading"><h2>Biến động tồn · {ledger.product.sku}</h2><button className="button secondary" onClick={() => setLedger(null)}>Đóng</button></div>
      <p>Tồn tại mốc đang xem: {fmt(ledger.snapshot?.quantity)}</p>
      <form className="search" onSubmit={event => { event.preventDefault(); void showLedger(ledger.product.id, stockAt); }}>
        <label>Mốc xem tồn<input type="datetime-local" value={stockAt} onChange={event => setStockAt(event.target.value)}/></label>
        <button className="button secondary">Xem theo mốc</button>
      </form>
      <div className="table-scroll"><table><thead><tr><th>Loại</th><th>Bắt đầu</th><th>Kết thúc</th><th>Số lượng</th></tr></thead>
        <tbody>{ledger.movements.map(row => <tr key={row.kind + row.id}><td>{kindNames[row.kind]}</td><td>{at(row.start)}</td><td>{at(row.end)}</td><td>{fmt(row.quantity)}</td></tr>)}</tbody></table></div>
    </section>}
    {detail && entry !== 'edit' && <section className="panel stock-detail">
      <div className="stock-heading"><h2>{kindNames[detail.document.kind]} · {detail.document.code}</h2><div className="actions">
        {mayEdit && <button className="button primary" onClick={() => setEntry('edit')}>Chỉnh sửa</button>}
        {detailKind === 'receipt' && can('receiptWrite') && !detail.document.canceled &&
          <button className="button secondary" disabled={saving} onClick={() => {
            const reason = window.prompt('Nhập lý do hủy hiệu lực đợt nhập.');
            if (reason?.trim()) void change({ op: 'cancel', id: detail.document.id, version: String(detail.document.version), reason });
          }}>Hủy hiệu lực</button>}
        <button className="button secondary" onClick={() => setDetail(null)}>Đóng</button>
      </div></div>
      <p>{at(detail.document.starts_at)}{detail.document.ends_at ? ' đến trước ' + at(detail.document.ends_at) : ''} · {detail.document.display_name}
        {detail.document.canceled ? ' · Đã hủy' : ''}</p>
      {!detail.document.canceled&&detail.document.receipt_reconciliation==='pending'&&<div className="notice">
        <p>Phiếu đã ghi trong lịch sử nhập. Xác nhận hàng đã nằm trong số tồn kiểm kê gần nhất hay chưa để tránh cộng trùng.</p>
        {access?.owner&&<div className="actions">{([true,false] as const).map(reflected=><button key={String(reflected)} className="button secondary"
          onClick={()=>{const reason=window.prompt(reflected?'Ghi căn cứ hàng đã nằm trong tồn kiểm kê:':'Ghi căn cứ hàng chưa nằm trong tồn kiểm kê:');
            if(reason?.trim())void change({op:'receipt-reconcile',id:detail.document.id,version:String(detail.document.version),reflected,reason});}}>
          {reflected?'Đã tính trong kiểm kê':'Chưa tính trong kiểm kê'}</button>)}</div>}
      </div>}
      {detail.document.note && <p className="muted">{detail.document.note}</p>}
      {detailKind?.startsWith('sale_') && <p className="muted">Giá vốn: Chưa xác định.</p>}
      <div className="table-scroll"><table><thead><tr><th>Mã</th><th>Sản phẩm</th><th>{detailKind === 'sale_period' ? 'Số đã bổ sung' : 'Số lượng'}</th>
        {detailKind === 'sale_period' && <th>Tổng khai trong kỳ</th>}{detail.showPrice && <><th>Đơn giá</th><th>Thành tiền</th></>}
        {detailKind === 'count' && <><th>Tồn hệ thống</th><th>Chênh lệch</th><th>Điều chỉnh</th></>}</tr></thead>
        <tbody>{detail.lines.map(line => {
          const delta = line.system_quantity != null ? String(BigInt(line.quantity) - BigInt(line.system_quantity)) : null;
          return <tr key={line.sku}><td>{line.sku}</td><td>{line.name}</td><td>{fmt(line.quantity)}</td>
            {detailKind === 'sale_period' && <td>{fmt(line.entered_total)}</td>}
            {detail.showPrice && <><td>{money(line.unit_price)}</td><td>{money(line.amount)}</td></>}
            {detailKind === 'count' && <><td>{fmt(line.system_quantity)}</td><td>{fmt(delta)}</td><td>
              {line.adjustment ? <>
                <span>{line.approved_at ? 'Đã duyệt' : 'Chờ duyệt'} · {line.adjustment_reason}</span>
                <small className="stock-meta">Người lập: {line.requested_name} · {at(line.requested_at)}</small>
                {line.approved_at && <small className="stock-meta">{line.approved_name} · {at(line.approved_at)} · {fmt(line.before_quantity)} → {fmt(line.after_quantity)}{line.self_approved ? ' · Tự duyệt' : ''}</small>}
                {!line.approved_at && can('approve') && <button type="button" className="button primary" disabled={saving}
                  onClick={() => { if (window.confirm('Phê duyệt điều chỉnh tồn cho ' + line.sku + '?')) void change({ op: 'approve', id: line.adjustment }); }}>Phê duyệt</button>}
              </> : delta !== '0' && can('propose') ? <button className="button secondary" disabled={saving} onClick={() => {
                const reason = window.prompt('Nhập nguyên nhân điều chỉnh cho ' + line.sku + '.', line.reason);
                if (reason?.trim()) void change({ op: 'propose', id: detail.document.id, product: line.product_id, reason });
              }}>Lập đề nghị</button> : line.reason || '—'}
            </td></>}
          </tr>;
        })}</tbody>
      </table></div>
      <h3>Lịch sử chứng từ</h3>
      <ul>{detail.history.map((event, index) => <li key={index}>{at(event.happened_at)} · {event.display_name} · {event.operation === 'create' ? 'Tạo' : event.operation === 'edit' ? 'Sửa' : 'Hủy'}{event.reason ? ' · ' + event.reason : ''}</li>)}</ul>
    </section>}
  </>;
}
