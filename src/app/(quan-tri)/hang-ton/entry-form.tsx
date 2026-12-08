'use client';

import { useState } from 'react';
import type { Kind } from '../../../server/stock-input';
import { fmt, kindNames, localValue, stockApi, type Detail } from './stock-browser';

type Row = { key: number; sku: string; quantity: string; price: string; reason: string };
type Draft = { kind: Kind; code: string; start: string; end: string; day: string; time: string; note: string; reason: string; lines: Row[] };
type Preview = { token: string; items: { sku: string; recorded: string; entered: string; quantity: string }[] };
type Catalog = { sku: string; name: string };

export function EntryForm({ kind, opening, base, openingVersion, existing, onClose, onSaved }: {
  kind: Kind; opening?: boolean; base?: string; openingVersion?: number; existing?: Detail;
  onClose: () => void; onSaved: (note: string) => void;
}) {
  const old = existing?.document;
  const local = old ? localValue(old.starts_at) : '';
  const [draft, setDraft] = useState<Draft>({
    kind, code: old?.code ?? '', start: local || (base ? localValue(base) : ''), end: old?.ends_at ? localValue(old.ends_at) : '',
    day: local.slice(0, 10), time: old?.ends_at ? '' : local.slice(11), note: old?.note ?? '', reason: '',
    lines: existing ? existing.lines.map((line, key) => ({
      key, sku: line.sku, quantity: line.entered_total ?? line.quantity, price: line.unit_price ?? '', reason: line.reason,
    })) : [{ key: 0, sku: '', quantity: '', price: '', reason: '' }],
  });
  const [nextKey, setNextKey] = useState(draft.lines.length);
  const [includesEarlier, setIncludesEarlier] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [catalog, setCatalog] = useState<Catalog[]>([]);
  const [lookup, setLookup] = useState('');
  const [found, setFound] = useState(false);
  const editField = (field: keyof Omit<Draft, 'lines'>, value: string) => {
    setDraft(current => ({ ...current, [field]: value }));
    setPreview(null);
  };
  const editLine = (key: number, field: keyof Omit<Row, 'key'>, value: string) => {
    setDraft(current => ({ ...current, lines: current.lines.map(line => line.key === key ? { ...line, [field]: value } : line) }));
    setPreview(null);
  };
  const add = () => {
    setDraft(current => ({ ...current, lines: [...current.lines, { key: nextKey, sku: '', quantity: '', price: '', reason: '' }] }));
    setNextKey(nextKey + 1);
    setPreview(null);
  };
  const search = async () => {
    try {
      setCatalog((await stockApi<{ items: Catalog[] }>({ op: 'catalog', q: lookup })).items);
      setFound(true);
    } catch (issue) { setError((issue as Error).message); }
  };
  async function submit() {
    setPending(true);
    setError('');
    try {
      const version = opening ? openingVersion : old?.version;
      const data = { ...draft, includesEarlier, id: old?.id, version: version == null ? null : String(version) };
      if (!opening && draft.kind === 'sale_period' && !preview) {
        setPreview(await stockApi<Preview>({}, { ...data, op: 'preview' }));
      } else {
        const result = await stockApi<{ message: string }>({}, { ...data, op: opening ? 'opening' : 'save', preview: preview?.token });
        onSaved(result.message);
      }
    } catch (issue) { setError((issue as Error).message); setPreview(null); }
    finally { setPending(false); }
  }
  return <section className="panel stock-form">
    <h2>{opening ? 'Thiết lập tồn đầu kỳ' : (old ? 'Chỉnh sửa · ' : 'Ghi nhận · ') + kindNames[draft.kind]}</h2>
    <form className="form-stack" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <div className="form-grid">
        {!opening && <label>Mã chứng từ<input required maxLength={60} value={draft.code} onChange={event => editField('code', event.target.value)}/></label>}
        {!opening && !old && (kind === 'sale_day' || kind === 'sale_period') &&
          <label>Cách ghi nhận<select value={draft.kind} onChange={event => editField('kind', event.target.value)}><option value="sale_day">Theo ngày</option><option value="sale_period">Tổng theo kỳ</option></select></label>}
        {draft.kind === 'sale_day' && !opening ? <>
          <label>Ngày bán<input required type="date" value={draft.day} onChange={event => editField('day', event.target.value)}/></label>
          <label>Giờ bán nếu biết<input type="time" value={draft.time} onChange={event => editField('time', event.target.value)}/></label>
        </> : <label>{opening ? 'Mốc bắt đầu quản lý' : draft.kind === 'sale_period' ? 'Bắt đầu kỳ' : 'Thời điểm nghiệp vụ'}<input required type="datetime-local" value={draft.start} onChange={event => editField('start', event.target.value)}/></label>}
        {draft.kind === 'sale_period' && <label>Kết thúc kỳ (không gồm mốc này)<input required type="datetime-local" value={draft.end} onChange={event => editField('end', event.target.value)}/></label>}
        {!opening && <label>Ghi chú<input value={draft.note} maxLength={600} onChange={event => editField('note', event.target.value)}/></label>}
        {(opening || old) && <label>Lý do<input required value={draft.reason} maxLength={300} onChange={event => editField('reason', event.target.value)}/></label>}
      </div>
      <p className="muted">Ngày và giờ theo Việt Nam. {opening ? 'Chỉ nhập số đã xác nhận cho từng mã. Giao dịch đã phản ánh trong mốc mở kho không cộng lại.' :
        draft.kind === 'sale_period' ? 'Nhập tổng số đã bán trong kỳ. Hệ thống tính phần còn thiếu và giữ phần đó ở cấp kỳ.' :
        draft.kind === 'sale_day' ? 'Để trống giờ nếu chỉ có tổng theo ngày. Bản ghi đó không có phân bổ theo giờ.' : ''}</p>
      {opening && <label className="check"><input type="checkbox" checked={includesEarlier} onChange={event => setIncludesEarlier(event.target.checked)}/>
        Các giao dịch đã có trước hoặc tại mốc này đã được phản ánh trong số tồn tôi nhập.</label>}
      {old?.kind === 'receipt' && <p className="muted">Để trống đơn giá nếu muốn giữ giá của dòng đã có. Mã mới cần đơn giá.</p>}
      <div className="search"><input aria-label="Tra cứu mã hàng" placeholder="Tra theo mã hoặc tên" value={lookup} onChange={e => setLookup(e.target.value)}/>
        <button type="button" className="button secondary" onClick={() => void search()}>Tra mã</button></div>
      {found && <p className="muted">{catalog.length ? catalog.map(item => item.sku + ' · ' + item.name).join(' | ') : 'Không tìm thấy mã phù hợp.'}</p>}
      <datalist id="stock-catalog">{catalog.map(item => <option key={item.sku} value={item.sku}>{item.name}</option>)}</datalist>
      <div className="stock-lines">
        {draft.lines.map((line, index) => <div className="stock-line" key={line.key}>
          <label>Mã hàng · dòng {index + 1}<input list="stock-catalog" required maxLength={60} value={line.sku} onChange={event => editLine(line.key, 'sku', event.target.value)}/></label>
          <label>{draft.kind === 'sale_period' ? 'Tổng kỳ' : 'Số lượng'}<input required inputMode="numeric" maxLength={19} value={line.quantity} onChange={event => editLine(line.key, 'quantity', event.target.value)}/></label>
          {!opening && draft.kind !== 'count' && <label>{draft.kind === 'receipt' ? 'Đơn giá nhập (VNĐ)' : 'Giá bán (VNĐ)'}<input inputMode="numeric" maxLength={19} required={draft.kind === 'receipt' && !old} value={line.price} onChange={event => editLine(line.key, 'price', event.target.value)}/></label>}
          {!opening && draft.kind === 'count' && <label>Nguyên nhân ghi nhận<input maxLength={300} value={line.reason} onChange={event => editLine(line.key, 'reason', event.target.value)}/></label>}
          {draft.lines.length > 1 && <button className="button secondary" type="button" onClick={() => {
            setDraft(current => ({ ...current, lines: current.lines.filter(item => item.key !== line.key) })); setPreview(null);
          }}>Bỏ dòng</button>}
        </div>)}
      </div>
      <button className="button secondary stock-fit" type="button" disabled={draft.lines.length >= 250} onClick={add}>Thêm dòng</button>
      {preview && <div className="table-scroll"><table><thead><tr><th>Mã</th><th>Đã ghi</th><th>Tổng kỳ nhập</th><th>Cần bổ sung</th></tr></thead>
        <tbody>{preview.items.map(item => <tr key={item.sku}><td>{item.sku}</td><td>{fmt(item.recorded)}</td><td>{fmt(item.entered)}</td><td>{fmt(item.quantity)}</td></tr>)}</tbody></table></div>}
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="actions"><button className="button primary" disabled={pending}>{pending ? 'Đang xử lý…' : draft.kind === 'sale_period' ? preview ? 'Xác nhận số lượng bổ sung' : 'Đối chiếu lượng đã ghi' : 'Lưu'}</button>
        <button type="button" className="button secondary" onClick={onClose}>Đóng</button></div>
    </form>
  </section>;
}
