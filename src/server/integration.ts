import 'server-only';
import type { PoolClient } from 'pg';
import type { Account } from './auth';
import { check, entryInput, identifier, integer, moment, record, StockError, text } from './stock-input';
import { checksum, transaction, type Movement } from './stock-ledger';
import { planEntry, postEntry } from './stock-write';

const source = 'chatgpt-ttkl-tuy-loan';
const kinds = ['products','receipt','sale_day','sale_period','count','opening','stock_reference','price_history','expense','revenue','profit_reference'] as const;
type Kind = typeof kinds[number];
type StockKind = 'receipt' | 'sale_day' | 'sale_period' | 'count';
type Channel = 'json' | 'mcp';
type RecordInput = { externalId: string; sourceRef: string; data: Record<string, unknown> };
type Batch = { version: 1; branch: 'tuy-loan'; batchId: string; kind: Kind; records: RecordInput[] };
type Existing = { id: string; status: 'draft' | 'applied'; content_hash: string; kind: Kind; channel: Channel; payload: Batch; preview: Preview };
type Row = { externalId: string; sourceRef: string; status: 'ready' | 'duplicate' | 'hold' | 'error'; message: string; state?: string };
type Preview = { rows: Row[]; token: string; ready: number; duplicates: number; held: number; errors: number; totals: { quantity: string | null; amount: string | null } };
type Planned = { row: Row; input: RecordInput; fingerprint: string; quantity?: bigint; amount?: bigint | null; prepared?: unknown };
const fullAccess = () => true;

function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).sort(([a],[b]) => a.localeCompare(b,'en')).map(([k,v])=>[k,normalize(v)]));
  }
  return value;
}
function hash(value: unknown) { return checksum(normalize(value)); }

export function envelope(value: unknown): Batch {
  const data = record(value);
  check(data.version === 1 && data.branch === 'tuy-loan', 'Chỉ nhận lô phiên bản 1 của chi nhánh Túy Loan.');
  check(typeof data.kind === 'string' && kinds.includes(data.kind as Kind), 'Loại dữ liệu chưa được hỗ trợ.');
  check(Array.isArray(data.records) && data.records.length >= 1 && data.records.length <= 250, 'Mỗi lô cần từ 1 đến 250 bản ghi.');
  const seen = new Set<string>();
  const records = data.records.map(item => {
    const row = record(item);
    const externalId = text(row.externalId, 'Mã tham chiếu', 120, true);
    const sourceRef = text(row.sourceRef, 'Nguồn đối chiếu', 300, true);
    check(!seen.has(externalId), 'Mã tham chiếu bị lặp trong lô: ' + externalId, 409);
    seen.add(externalId);
    return { externalId, sourceRef, data: record(row.data) };
  });
  return { version: 1, branch: 'tuy-loan', batchId: text(data.batchId, 'Mã lô', 120, true), kind: data.kind as Kind, records };
}

function isStock(kind: Kind): kind is StockKind {
  return kind === 'receipt' || kind === 'sale_day' || kind === 'sale_period' || kind === 'count';
}
function optionalMoney(value: unknown, label: string) {
  return value == null || value === '' ? null : integer(value,label);
}
function optionalText(value: unknown, label: string, max: number) {
  return value == null || value === '' ? null : text(value,label,max,true);
}

async function productPlan(client: PoolClient, data: Record<string, unknown>) {
  const sku = text(data.sku, 'SKU',60,true);
  const prior = (await client.query<{
    id: string; sku: string; name: string; unit: string; version: number; active: boolean;
    purchase_price: string | null; retail_price: string | null;
  }>(`
    SELECT p.*,prices.purchase_price,prices.retail_price
    FROM products p LEFT JOIN LATERAL (
      SELECT purchase_price,retail_price FROM product_prices WHERE product_id=p.id ORDER BY effective_at DESC,id DESC LIMIT 1
    ) prices ON true WHERE p.sku=$1
  `,[sku])).rows[0] ?? null;
  check(!prior || String(prior.version)===data.expectedVersion, 'Mã đã có. Cần xác nhận phiên bản hiện tại trước khi sửa.',409);
  check(prior || data.expectedVersion == null, 'Không tìm thấy mã cần sửa.',409);
  if ('active' in data) check(typeof data.active==='boolean','Trạng thái sản phẩm không hợp lệ.');
  const name=optionalText(data.name,'Tên sản phẩm',160) ?? prior?.name;
  const unit=optionalText(data.unit,'Đơn vị',30) ?? prior?.unit;
  check(name && unit,'Mã mới cần tên và đơn vị.');
  const purchase=optionalMoney(data.purchasePrice,'Giá nhập') ?? prior?.purchase_price ?? null;
  const retail=optionalMoney(data.retailPrice,'Giá bán') ?? prior?.retail_price ?? null;
  return { prior, sku, name, unit, purchase, retail, active: typeof data.active==='boolean' ? data.active : prior?.active ?? true };
}

function hold(kind: Kind, data: Record<string, unknown>) {
  if (kind === 'expense') {
    if (data.type != null) check(data.type === 'investment' || data.type === 'operating','Loại chi phí cần là đầu tư hoặc hoạt động.');
    if (data.date != null && data.date !== '') moment(text(data.date,'Ngày chi',10,true)+'T00:00');
    if (data.amount != null && data.amount !== '') integer(data.amount,'Số tiền');
    return 'Chờ phân hệ chi phí nghiệm thu. Dữ liệu giữ nguyên trong lô.';
  }
  if (kind === 'revenue') {
    if (data.date != null && data.date !== '') moment(text(data.date,'Ngày doanh thu',10,true)+'T00:00');
    optionalMoney(data.cash,'Tiền mặt'); optionalMoney(data.transfer,'Chuyển khoản');
    return 'Chờ phân hệ doanh thu nghiệm thu. Giữ riêng tiền mặt, chuyển khoản và ô thiếu.';
  }
  if (kind === 'opening') return 'Kiệt thiết lập mốc và tồn đầu bằng luồng đã duyệt. Lô tích hợp giữ số liệu nguồn để đối soát.';
  if (kind === 'stock_reference') return 'Tồn báo cáo dùng để đối soát. Cần mốc kiểm kê và số đếm được xác nhận trước khi lập chứng từ.';
  if (kind === 'price_history') return 'Lịch sử giá nguồn cần xác nhận mốc hiệu lực. Giữ riêng để tránh đổi giá của giao dịch cũ.';
  return 'Số liệu lợi nhuận nguồn dùng đối soát. Công thức 1.0 vẫn lấy dữ liệu từ chi tiết.';
}

async function inspect(client: PoolClient, batch: Batch) {
  const result: Planned[] = [];
  const staged = new Map<string,Movement[]>();
  const skuSeen = new Set<string>();
  const docSeen = new Set<string>();
  for (const input of batch.records) {
    const fingerprint = hash(input.data);
    const row: Row = { externalId:input.externalId,sourceRef:input.sourceRef,status:'ready',message:'Sẵn sàng xem xét.' };
    const item: Planned = { row, input, fingerprint };
    result.push(item);
    const existing = (await client.query<{ content_hash:string }>(
      'SELECT content_hash FROM import_sync_records WHERE source=$1 AND kind=$2 AND external_id=$3',[source,batch.kind,input.externalId]
    )).rows[0];
    if (existing) {
      row.status = existing.content_hash === fingerprint ? 'duplicate' : 'error';
      row.message = row.status === 'duplicate' ? 'Bản ghi đã áp dụng.' : 'Cùng mã nguồn có dữ liệu khác. Cần đối soát.';
      continue;
    }
    try {
      if (batch.kind === 'products') {
        const plan=await productPlan(client,input.data);
        check(!skuSeen.has(plan.sku),'SKU có nhiều hơn một bản ghi trong cùng lô.');
        skuSeen.add(plan.sku);
        row.state=hash(plan);
        item.prepared=plan;
      } else if (isStock(batch.kind)) {
        check(input.data.id == null && input.data.version == null,'Các bản sửa chứng từ kho dùng luồng chỉnh sửa có quyền.');
        const entry=entryInput({...input.data,kind:batch.kind});
        check(!docSeen.has(entry.code),'Chứng từ bị lặp trong cùng lô.');
        docSeen.add(entry.code);
        const plan=await planEntry(client,fullAccess,entry,staged);
        if (batch.kind==='sale_period') check(plan.plan.some(line=>line.quantity!=='0'),'Số lượng kỳ đã được ghi đầy đủ.');
        row.state=plan.token;
        item.prepared=entry;
        item.quantity=plan.plan.reduce((total,line)=>total+BigInt(line.quantity),0n);
        item.amount=plan.plan.every(line=>line.price!=null)
          ? plan.plan.reduce((total,line)=>total+BigInt(line.quantity)*BigInt(line.price!),0n) : null;
        if(batch.kind!=='count') for(const line of plan.plan) {
          const event={id:input.externalId,version:1,kind:batch.kind,start:entry.start,end:entry.end,quantity:line.quantity};
          staged.set(line.id,[...(staged.get(line.id)??[]),event]);
        }
      } else {
        row.status='hold';
        row.message=hold(batch.kind,input.data);
      }
    } catch (error) {
      if (!(error instanceof StockError)) throw error;
      row.status='error';
      row.message=error.message;
    }
  }
  const rows=result.map(item=>item.row);
  const ready=result.filter(item=>item.row.status==='ready');
  const preview:Preview={
    rows,token:hash({ batch, rows }),ready:ready.length,duplicates:rows.filter(x=>x.status==='duplicate').length,
    held:rows.filter(x=>x.status==='hold').length,errors:rows.filter(x=>x.status==='error').length,
    totals:{quantity:ready.length>0&&ready.every(i=>i.quantity!=null)?ready.reduce((a,i)=>a+i.quantity!,0n).toString():null,
      amount:ready.length>0&&ready.every(i=>i.amount!=null)?ready.reduce((a,i)=>a+i.amount!,0n).toString():null},
  };
  return {result,preview};
}

async function audit(client:PoolClient,id:string,actor:Account|null,action:string,channel:Channel,preview:Preview){
  const {ready,duplicates,held,errors,totals}=preview;
  await client.query('INSERT INTO import_sync_audit(batch_id,actor_id,action,channel,details) VALUES($1,$2,$3,$4,$5)',
    [id,actor?.id??null,action,channel,JSON.stringify({ready,duplicates,held,errors,totals})]);
}

function summary(row:Pick<Existing,'id'|'status'|'kind'|'preview'>) {
  const {ready,duplicates,held,errors,totals}=row.preview;
  return { id:row.id,status:row.status,kind:row.kind,ready,duplicates,held,errors,totals };
}
function submitted(row:Pick<Existing,'id'|'status'|'kind'|'preview'>,actor:Account|null){
  const result=summary(row);
  if(actor) return result;
  const { totals: _totals, ...counts }=result;
  return counts;
}

export async function stage(value:unknown,actor:Account|null,channel:Channel) {
  const batch=envelope(value);
  const digest=hash(batch);
  return transaction(async client=>{
    const prior=(await client.query<Existing>('SELECT * FROM import_sync_batches WHERE source=$1 AND external_batch=$2',[source,batch.batchId])).rows[0];
    if(prior){
      check(prior.content_hash===digest,'Mã lô đã tồn tại với dữ liệu khác.',409);
      return submitted(prior,actor);
    }
    const {preview}=await inspect(client,batch);
    const row=(await client.query<Existing>(`
      INSERT INTO import_sync_batches(source,external_batch,channel,kind,content_hash,payload,preview,submitted_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,status,kind,preview
    `,[source,batch.batchId,channel,batch.kind,digest,JSON.stringify(batch),JSON.stringify(preview),actor?.id??null])).rows[0];
    await audit(client,row.id,actor,'stage',channel,preview);
    return submitted(row,actor);
  });
}

export async function listBatches(){
  return transaction(async client=>(await client.query(`
    SELECT id,external_batch,kind,status,channel,created_at,applied_at FROM import_sync_batches
    ORDER BY id DESC LIMIT 100
  `)).rows);
}
async function fetchBatch(client:PoolClient,raw:unknown){
  const id=identifier(raw);
  const row=(await client.query<Existing>('SELECT * FROM import_sync_batches WHERE id=$1',[id])).rows[0];
  check(row,'Không tìm thấy lô.',404); return row;
}
export async function batchView(id:unknown,actor:Account|null){
  return transaction(async client=>{
    const row=await fetchBatch(client,id);
    if(!actor){
      check(row.channel==='mcp','Lô không thuộc kênh tích hợp này.',404);
      return submitted(row,null);
    }
    return {...summary(row),preview:row.preview,payload:row.payload,
      audit:(await client.query('SELECT action,channel,event_at FROM import_sync_audit WHERE batch_id=$1 ORDER BY id',[row.id])).rows};
  });
}
export async function refresh(id:unknown,actor:Account){
  return transaction(async client=>{
    const row=await fetchBatch(client,id);
    check(row.status==='draft','Lô đã được áp dụng.',409);
    const {preview}=await inspect(client,row.payload);
    await client.query('UPDATE import_sync_batches SET preview=$1 WHERE id=$2',[JSON.stringify(preview),row.id]);
    await audit(client,row.id,actor,'preview',row.channel,preview);
    return preview;
  });
}

async function applyProduct(client:PoolClient,actor:Account,item:Planned) {
  const plan = await productPlan(client,item.input.data);
  if(plan.prior) await client.query('SELECT id FROM products WHERE id=$1 FOR UPDATE',[plan.prior.id]);
  const current=plan.prior ? await productPlan(client,item.input.data) : plan;
  check(hash(current)===item.row.state,'Danh mục đã thay đổi. Hãy làm mới xem trước.',409);
  const {prior,sku,name,unit,active,purchase,retail}=current;
  const id=prior ? prior.id : (await client.query<{id:string}>(
    'INSERT INTO products(sku,name,unit,active) VALUES($1,$2,$3,$4) RETURNING id',[sku,name,unit,active])).rows[0].id;
  if(prior) await client.query('UPDATE products SET name=$1,unit=$2,active=$3,version=version+1 WHERE id=$4',[name,unit,active,id]);
  if(prior ? purchase!==prior.purchase_price||retail!==prior.retail_price : purchase!=null||retail!=null) await client.query(
    'INSERT INTO product_prices(product_id,purchase_price,retail_price,changed_by) VALUES($1,$2,$3,$4)',[id,purchase,retail,actor.id]);
  const after={id,sku,name,unit,active,version:(prior?.version??0)+1,purchase_price:purchase,retail_price:retail};
  await client.query('INSERT INTO audit_logs(actor_id,product_id,event,before_data,after_data,reason) VALUES($1,$2,$3,$4,$5,$6)',
    [actor.id,id,prior?'edit':'create',prior?JSON.stringify(prior):null,JSON.stringify(after),'Nguồn ChatGPT: '+item.input.sourceRef]);
  return id;
}
export async function apply(id:unknown,token:unknown,actor:Account){
  check(actor.role==='owner','Chỉ Kiệt được xác nhận lô.',403);
  return transaction(async client=>{
    const row=await fetchBatch(client,id);
    if(row.status==='applied') return summary(row);
    const {result,preview}=await inspect(client,row.payload);
    check(typeof token==='string' && token===row.preview.token && token===preview.token,'Dữ liệu đã thay đổi. Hãy làm mới xem trước.',409);
    check(preview.errors===0&&preview.held===0,'Lô còn dòng lỗi hoặc chờ xử lý.',409);
    for(const item of result){
      if(item.row.status!=='ready') continue;
      const target=row.kind==='products' ? await applyProduct(client,actor,item)
        : isStock(row.kind) ? (await postEntry(client,actor,fullAccess,item.prepared as ReturnType<typeof entryInput>,true)).id : null;
      check(target,'Chưa có đích ghi dữ liệu.',409);
      await client.query('INSERT INTO import_sync_records VALUES($1,$2,$3,$4,$5,$6)',
        [source,row.kind,item.input.externalId,item.fingerprint,target,row.id]);
    }
    await client.query("UPDATE import_sync_batches SET status='applied',reviewed_by=$1,applied_at=now() WHERE id=$2",[actor.id,row.id]);
    await audit(client,row.id,actor,'apply',row.channel,preview);
    return summary({...row,status:'applied',preview});
  });
}
