import 'server-only';
import type { PoolClient } from 'pg';
import type { Account } from './auth';
import { check, identifier, openingInput, permissions, record, text, type Entry, type Kind, type Permission } from './stock-input';
import { assertStock, audit, checksum, ensureEditableHistory, ensureUnclosed, localStockDay, mapProducts, movements, need, opening, overlaps, stockSummary, untimedPeriod, type Access, type Movement } from './stock-ledger';
import { periods } from './stock-period';

type DocumentRow = {
  id: string; kind: Kind; version: number; starts_at: Date; ends_at: Date | null;
  code: string; note: string; canceled: boolean;
  receipt_reconciliation:'pending'|'reflected'|'additional'|null;
  stock_effective_at:Date|null;
};
type StoredLine = { product_id: string; quantity: string; unit_price: string | null };
type Planned = { sku: string; id: string; quantity: string; price: string | null; entered: string | null; known: string; system: string | null; fingerprint: string | null; reason: string };

function canWrite(access: Access, kind: Kind, edit: boolean) {
  if (kind === 'receipt') {
    need(access, 'receiptWrite');
  } else if (kind === 'count') {
    need(access, 'count');
    check(!edit, 'Lịch sử kiểm kê được bảo toàn. Hãy lập đợt kiểm kê mới nếu cần đối chiếu lại.');
  } else need(access, edit ? 'saleEdit' : 'saleWrite');
}

export async function setOpening(client: PoolClient, actor: Account, raw: unknown) {
  check(actor.role === 'owner', 'Chỉ chủ dự án được thiết lập tồn đầu kỳ.', 403);
  const payload = openingInput(raw);
  const ids = await mapProducts(client, payload.lines.map(line => line.sku));
  const last = (await client.query<{ opened_at: Date; version: number }>('SELECT opened_at,version FROM warehouse_clock')).rows[0];
  check((last ? String(last.version) : null) === payload.version, 'Tồn đầu kỳ đã thay đổi. Hãy tải lại trước khi lưu.', 409);
  const existing = (await client.query<{ product_id: string; quantity: string }>('SELECT * FROM opening_stock ORDER BY product_id')).rows;
  if (last && last.opened_at.toISOString() !== payload.startsAt) {
    const incoming = new Set(Array.from(ids.values(), row => row.id));
    check(existing.every(row => incoming.has(row.product_id)), 'Đổi mốc yêu cầu nhập lại số tồn đã xác nhận của toàn bộ mã.');
    check(!(await client.query('SELECT 1 FROM stock_documents LIMIT 1')).rowCount,
      'Đã có chứng từ. Cần Kiệt đối soát trước khi đổi mốc tồn đầu.', 409);
  }
  for (const line of payload.lines) {
    const id = ids.get(line.sku)!.id;
    check(!await untimedPeriod(client,id),'Mã này đã có tồn đầu xác nhận qua kỳ kiểm kê lịch sử.',409);
    const ledger = await movements(client, id);
    const earlier = ledger.some(row => row.start <= payload.startsAt);
    check(!earlier || payload.includesEarlier, 'Xác nhận các giao dịch trước hoặc tại mốc đã được phản ánh trong tồn đầu của ' + line.sku + '.', 409);
    if (existing.some(row => row.product_id === id)) {
      await ensureEditableHistory(client, id, payload.startsAt);
    }
    assertStock(line.sku, { at: payload.startsAt, quantity: line.quantity }, ledger);
  }
  await client.query(`
    INSERT INTO warehouse_clock(opened_at) VALUES($1)
    ON CONFLICT(singleton) DO UPDATE SET opened_at=excluded.opened_at,version=warehouse_clock.version+1
  `, [payload.startsAt]);
  for (const line of payload.lines) await client.query(`
    INSERT INTO opening_stock VALUES($1,$2) ON CONFLICT(product_id) DO UPDATE SET quantity=excluded.quantity
  `, [ids.get(line.sku)!.id, line.quantity]);
  await audit(client, actor, 'opening', 'warehouse', 'set', { clock: last ?? null, lines: existing }, payload, payload.reason);
  return { message: 'Đã lưu tồn đầu kỳ.' };
}

async function previousDocument(client: PoolClient, input: Entry) {
  if (!input.id) return { old: null, lines: [] as StoredLine[] };
  const old = (await client.query<DocumentRow>('SELECT * FROM stock_documents WHERE id=$1', [input.id])).rows[0];
  check(old && !old.canceled && old.kind === input.kind && old.version === input.version,
    'Chứng từ đã thay đổi hoặc không còn hiệu lực. Hãy tải lại.', 409);
  const lines = (await client.query<StoredLine>('SELECT * FROM stock_document_lines WHERE document_id=$1 AND version=$2 ORDER BY product_id', [old.id, old.version])).rows;
  return { old, lines };
}

export async function planEntry(client: PoolClient, access: Access, input: Entry, staged?: Map<string, Movement[]>) {
  canWrite(access, input.kind, Boolean(input.id));
  check(!input.code.startsWith('KKKY-'),'Mã KKKY dành cho kỳ kiểm kê đã chốt.',409);
  const { old, lines: previous } = await previousDocument(client, input);
  const [latest]=input.kind==='receipt'?(await client.query<{at:Date|null;day:string|null}>(`
    SELECT coalesce(d.starts_at,(stamp.after_data->>'cutoff')::timestamptz) AS at,
      day.after_data->>'date' AS day
    FROM stock_audit a LEFT JOIN stock_documents d ON d.id::text=a.entity_id AND d.kind='count'
    LEFT JOIN LATERAL (SELECT after_data FROM stock_audit WHERE entity='period' AND entity_id=a.entity_id AND operation='date' ORDER BY id DESC LIMIT 1) stamp ON true
    LEFT JOIN LATERAL (SELECT after_data FROM stock_audit WHERE entity='period' AND entity_id=a.entity_id AND operation='date-day' ORDER BY id DESC LIMIT 1) day ON true
    WHERE a.entity='period' AND a.operation IN ('close','close-unknown')
    ORDER BY coalesce(d.starts_at,(stamp.after_data->>'cutoff')::timestamptz,(day.after_data->>'date')::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') DESC NULLS LAST,a.id DESC LIMIT 1`)).rows:[];
  const receiptState=old?old.receipt_reconciliation:latest&&
    (latest.at?input.start<=latest.at.toISOString():!latest.day||localStockDay(input.start)<=latest.day)?'pending':null;
  const stockAt=old?.stock_effective_at?.toISOString()??null;
  const stockExcluded=receiptState==='pending'||receiptState==='reflected';
  check(old?.receipt_reconciliation!=='reflected','Phiếu đã nằm trong tồn kiểm kê, cần đối soát trước khi sửa.',409);
  check(!old||old.kind!=='receipt'||old.starts_at.toISOString()===input.start||(!receiptState&&
    (!latest||(latest.at?input.start>latest.at.toISOString():latest.day&&localStockDay(input.start)>latest.day))),
    'Ngày của phiếu nhập lịch sử cần được đối soát trước khi thay đổi.',409);
  const duplicate = (await client.query('SELECT 1 FROM stock_documents WHERE kind=$1 AND code=$2 AND ($3::bigint IS NULL OR id<>$3)',
    [input.kind, input.code, input.id])).rowCount;
  check(!duplicate, 'Mã chứng từ đã được sử dụng.', 409);
  const map = await mapProducts(client, input.lines.map(line => line.sku));
  const plan: Planned[] = [];
  if (old) {
    const oldStart = old.stock_effective_at?.toISOString()??old.starts_at.toISOString();
    const oldEnd = old.ends_at?.toISOString() ?? null;
    for (const line of previous) {
      if(!stockExcluded)await ensureEditableHistory(client, line.product_id, oldStart);
      const ledger = await movements(client, line.product_id, old.id);
      if (old.kind !== 'receipt') {
        check(!ledger.some(row => row.kind === 'sale_period' && (
          old.kind === 'sale_day' || BigInt(row.id) > BigInt(old.id)
        ) && overlaps(oldStart, oldEnd, row)),
        'Giao dịch đã được bao gồm trong một kỳ bán khác. Cần đối soát trước khi sửa.', 409);
      }
      if (!Array.from(map.values()).some(row => row.id === line.product_id)) {
        assertStock(line.product_id, await opening(client, line.product_id), ledger, old.kind !== 'receipt');
      }
    }
  }
  for (const line of input.lines) {
    const { id } = map.get(line.sku)!;
    const base = await opening(client, id);
    const ledger = [...await movements(client, id, old?.id), ...(staged?.get(id) ?? [])];
    const { end, kind } = input;
    const start=stockAt??input.start;
    let quantity = line.quantity;
    let known = 0n;
    let system: string | null = null;
    let fingerprint: string | null = null;
    if (kind === 'count') {
      const snapshot = stockSummary(base, ledger, start);
      check(snapshot?.quantity != null, 'Không xác định được tồn tại giờ kiểm kê của ' + line.sku + '. Hãy đối soát tồn đầu hoặc kỳ bán cắt qua mốc này.', 409);
      system = snapshot.quantity;
      fingerprint = snapshot.hash;
    } else if(!stockExcluded) {
      const clock = base?.at ?? (await client.query<{ opened_at: Date }>('SELECT opened_at FROM warehouse_clock')).rows[0]?.opened_at.toISOString();
      if (clock) check(start > clock, 'Giao dịch phải sau mốc tồn đầu đã xác nhận: ' + line.sku, 409);
      await ensureEditableHistory(client, id, start);
      const sales = ledger.filter(row => row.kind === 'sale_day' || row.kind === 'sale_period');
      if (kind === 'sale_day') {
        // A daily total is unique per SKU on the local business date, even when a time is provided.
        const date = (new Date(Date.parse(start) + 25200000)).toISOString().slice(0, 10);
        const dayStart = new Date(date + 'T00:00:00+07:00').toISOString();
        const dayEnd = new Date(Date.parse(dayStart) + 86400000).toISOString();
        check(!sales.some(row => overlaps(dayStart, dayEnd, row)),
          'Mã ' + line.sku + ' đã có ghi nhận bán vào ngày này hoặc thuộc một kỳ đã tổng hợp.', 409);
      }
      if (kind === 'sale_period') {
        const contained = sales.filter(row => overlaps(start, end, row));
        check(contained.every(row => row.start >= start && (row.end ?? row.start) <= end!),
          'Kỳ bán chồng lấn mà không thể xác định phần đã ghi cho ' + line.sku + '.', 409);
        known = contained.reduce((sum, row) => sum + BigInt(row.quantity), 0n);
        check(BigInt(quantity) >= known, 'Tổng kỳ của ' + line.sku + ' thấp hơn ' + known + ' đã ghi. Cần đối soát.', 409);
        quantity = (BigInt(quantity) - known).toString();
      }
      const movement: Movement = { id: old?.id ?? 'new', version: (old?.version ?? 0) + 1, kind, start, end, quantity };
      assertStock(line.sku, base, [...ledger, movement], kind !== 'receipt');
    }
    const price = kind === 'receipt' ? line.price ?? previous.find(item => item.product_id === id)?.unit_price : line.price;
    check(kind !== 'receipt' || price != null, 'Hãy nhập đơn giá cho mã mới ' + line.sku + '.');
    plan.push({ sku: line.sku, id, quantity, price: price ?? null, entered: kind === 'sale_period' ? line.quantity : null,
      known: known.toString(), system, fingerprint, reason: line.reason });
  }
  const token = checksum({ input: { ...input, preview: null }, plan });
  return { plan, token, old, previous,receiptState };
}

export async function postEntry(client: PoolClient, actor: Account, access: Access, input: Entry, skipPeriodToken = false) {
  const { plan, token, old, previous,receiptState } = await planEntry(client, access, input);
  if (input.kind === 'sale_period') {
    check(skipPeriodToken || input.preview === token, 'Kết quả đối chiếu đã thay đổi. Hãy xem trước lại rồi xác nhận.', 409);
    check(plan.some(line => line.quantity !== '0') || old, 'Tất cả số lượng đã được ghi. Không cần bổ sung.', 409);
  }
  const version = (old?.version ?? 0) + 1;
  let id = old?.id;
  if (old) {
    await client.query('UPDATE stock_documents SET code=$1,starts_at=$2,ends_at=$3,note=$4,version=$5 WHERE id=$6',
      [input.code, input.start, input.end, input.note, version, old.id]);
  } else {
    id = (await client.query<{ id: string }>(`
      INSERT INTO stock_documents(kind,code,starts_at,ends_at,note,actor_id,receipt_reconciliation) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id
    `, [input.kind, input.code, input.start, input.end, input.note, actor.id,receiptState])).rows[0].id;
  }
  for (const line of plan) await client.query(`
    INSERT INTO stock_document_lines(document_id,version,product_id,quantity,unit_price,entered_total,system_quantity,snapshot_hash,reason)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
  `, [id, version, line.id, line.quantity, line.price, line.entered, line.system, line.fingerprint, line.reason]);
  await audit(client, actor, 'document', id!, old ? 'edit' : 'create', old ? { document: old, lines: previous } : null,
    { input: { ...input, preview: null }, plan, version,receiptState }, input.reason);
  return { id, message: 'Đã lưu ' + input.code + (receiptState==='pending'?'. Phiếu đang chờ đối soát trước khi cập nhật số tồn.':'.') };
}

export async function reconcileReceipt(client:PoolClient,actor:Account,raw:unknown){
  check(actor.role==='owner','Chỉ chủ dự án được xác nhận đối soát phiếu nhập.',403);
  const input=record(raw);
  const id=identifier(input.id);
  check(typeof input.reflected==='boolean','Hãy chọn kết quả đối soát.');
  const doc=(await client.query<DocumentRow>("SELECT * FROM stock_documents WHERE id=$1 AND kind='receipt' FOR UPDATE",[id])).rows[0];
  check(doc&&!doc.canceled&&doc.receipt_reconciliation==='pending'&&String(doc.version)===input.version,'Phiếu đã đổi hoặc đã đối soát.',409);
  let effective:string|null=null;
  if(!input.reflected){
    const [latest]=await periods(client,actor);
    check(latest?.cutoff||latest?.cutoffDate,'Cần xác định ngày của kỳ kiểm kê gần nhất trước khi cộng hàng nhập.',409);
    const boundary=latest.cutoff?+new Date(latest.cutoff)+1:Date.parse(latest.cutoffDate+'T00:00:00+07:00')+86400000;
    effective=new Date(Math.max(boundary,+doc.starts_at)).toISOString();
    check(Date.parse(effective)<=Date.now(),'Mốc đối soát chưa đến.',409);
    const lines=(await client.query<StoredLine&{sku:string}>(`
      SELECT l.*,p.sku FROM stock_document_lines l JOIN products p ON p.id=l.product_id WHERE document_id=$1 AND l.version=$2`,[id,doc.version])).rows;
    for(const line of lines){
      await ensureEditableHistory(client,line.product_id,effective);
      assertStock(line.sku,await opening(client,line.product_id),[...await movements(client,line.product_id),{
        id,version:doc.version,kind:'receipt',start:effective,end:null,quantity:line.quantity,
      }],false);
    }
  }
  const state=input.reflected?'reflected':'additional';
  await client.query('UPDATE stock_documents SET receipt_reconciliation=$2,stock_effective_at=$3 WHERE id=$1',[id,state,effective]);
  await audit(client,actor,'document',id,'reconcile-receipt',doc,{state,effective},text(input.reason,'Lý do đối soát',300,true));
  return {message:input.reflected?'Đã xác nhận phiếu nằm trong số tồn kiểm kê.':'Đã cộng phần nhập bổ sung vào tồn sổ sách.'};
}

export async function cancelReceipt(client: PoolClient, actor: Account, access: Access, raw: unknown) {
  need(access, 'receiptWrite');
  const row = record(raw);
  const id = identifier(row.id);
  const reason = text(row.reason, 'Lý do hủy', 300, true);
  const old = (await client.query<DocumentRow>("SELECT * FROM stock_documents WHERE id=$1 AND kind='receipt'", [id])).rows[0];
  check(old && !old.canceled && String(old.version) === row.version, 'Đợt nhập đã thay đổi hoặc đã hủy.', 409);
  const lines = (await client.query<StoredLine & { sku: string }>(`
    SELECT l.*,p.sku FROM stock_document_lines l JOIN products p ON p.id=l.product_id WHERE l.document_id=$1 AND l.version=$2
  `, [id, old.version])).rows;
  for (const line of lines) {
    check(old.receipt_reconciliation!=='reflected','Phiếu đã nằm trong tồn kiểm kê, cần đối soát trước khi hủy.',409);
    if(old.receipt_reconciliation!=='pending')await ensureEditableHistory(client, line.product_id, old.stock_effective_at?.toISOString()??old.starts_at.toISOString());
    assertStock(line.sku, await opening(client, line.product_id), await movements(client, line.product_id, id), false);
  }
  await client.query('UPDATE stock_documents SET canceled=true WHERE id=$1', [id]);
  await audit(client, actor, 'document', id, 'cancel', { old, lines }, { canceled: true }, reason);
  return { message: 'Đã hủy hiệu lực đợt nhập và giữ lịch sử.' };
}

export async function propose(client: PoolClient, actor: Account, access: Access, raw: unknown) {
  need(access, 'propose');
  const row = record(raw);
  const id = identifier(row.id);
  const product = identifier(row.product);
  const reason = text(row.reason, 'Nguyên nhân', 300, true);
  const count = (await client.query<{ delta: string }>(`
    SELECT (l.quantity-l.system_quantity)::text AS delta FROM stock_documents d
    JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version
    WHERE d.id=$1 AND d.kind='count' AND l.product_id=$2
  `, [id, product])).rows[0];
  check(count?.delta && count.delta !== '0', 'Dòng kiểm kê không có chênh lệch cần điều chỉnh.');
  const result = await client.query<{ id: string }>(`
    INSERT INTO stock_adjustments(count_id,product_id,quantity,reason,requested_by)
    VALUES($1,$2,$3,$4,$5) RETURNING id
  `, [id, product, count.delta, reason, actor.id]);
  await audit(client, actor, 'adjustment', result.rows[0].id, 'propose', null, { countId: id, product, delta: count.delta }, reason);
  return { message: 'Đã lập đề nghị. Tồn kho chưa thay đổi.' };
}

export async function approve(client: PoolClient, actor: Account, access: Access, raw: unknown) {
  need(access, 'approve');
  const id = identifier(record(raw).id);
  const row = (await client.query<{
    product_id: string; quantity: string; reason: string; requested_by: string; approved_at: Date | null;
    starts_at: Date; system_quantity: string; snapshot_hash: string; sku: string;
  }>(`
    SELECT a.*,d.starts_at,l.system_quantity,l.snapshot_hash,p.sku
    FROM stock_adjustments a JOIN stock_documents d ON d.id=a.count_id
    JOIN stock_document_lines l ON l.document_id=d.id AND l.version=d.version AND l.product_id=a.product_id
    JOIN products p ON p.id=a.product_id WHERE a.id=$1
  `, [id])).rows[0];
  check(row && !row.approved_at, 'Đề nghị đã duyệt hoặc không tồn tại.', 409);
  const at = row.starts_at.toISOString();
  await ensureUnclosed(client,row.product_id,at);
  const base = await opening(client, row.product_id);
  const ledger = await movements(client, row.product_id);
  const snapshot = stockSummary(base, ledger, at);
  check(snapshot?.quantity != null && snapshot.hash === row.snapshot_hash,
    'Biến động tại mốc kiểm kê đã thay đổi. Hãy lập đợt đối chiếu mới trước khi điều chỉnh.', 409);
  const next = (BigInt(snapshot.quantity) + BigInt(row.quantity)).toString();
  assertStock(row.sku, base, [...ledger, { id, version: 1, kind: 'adjust', start: at, end: null, quantity: row.quantity }]);
  await client.query(`
    UPDATE stock_adjustments SET approved_by=$1,approved_at=now(),before_quantity=$2,after_quantity=$3 WHERE id=$4
  `, [actor.id, snapshot.quantity, next, id]);
  await audit(client, actor, 'adjustment', id, 'approve', { quantity: snapshot.quantity },
    { quantity: next, selfApproved: row.requested_by === actor.id, movementsAfterCount: ledger.filter(event => event.start > at).length }, row.reason);
  return { message: 'Đã duyệt điều chỉnh tồn kho.' };
}

export async function grant(client: PoolClient, actor: Account, raw: unknown) {
  check(actor.role === 'owner', 'Chỉ chủ dự án được cấp hoặc thu hồi quyền.', 403);
  const row = record(raw);
  const user = identifier(row.user);
  const key = text(row.permission, 'Quyền', 40) as Permission;
  check(Object.hasOwn(permissions, key) && typeof row.enabled === 'boolean', 'Quyền không hợp lệ.');
  check((await client.query("SELECT 1 FROM users WHERE id=$1 AND role='manager'", [user])).rowCount, 'Tài khoản quản lý không tồn tại.');
  const previous = (await client.query('SELECT enabled FROM stock_permissions WHERE user_id=$1 AND permission=$2', [user, key])).rows[0]?.enabled ?? false;
  await client.query(`
    INSERT INTO stock_permissions(user_id,permission,enabled) VALUES ($1,$2,$3)
    ON CONFLICT(user_id,permission) DO UPDATE SET enabled=excluded.enabled
  `, [user, key, row.enabled]);
  await audit(client, actor, 'permission', user, row.enabled ? 'grant' : 'revoke', { key, enabled: previous }, { key, enabled: row.enabled });
  return { message: 'Đã cập nhật quyền.' };
}
