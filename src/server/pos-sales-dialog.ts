import 'server-only';

const salesReport = String.raw`<style>
#kl-pos-sales-report { width:min(900px,calc(100% - 24px)); max-height:calc(100% - 24px); overflow:auto; border:1px solid #d4e2d9; border-radius:14px; padding:clamp(12px,3vw,24px); color:#172b20 }
#kl-pos-sales-report::backdrop { background:#14271bb3 }
#kl-pos-sales-report .kl-report-top, #kl-pos-sales-report form { display:flex; align-items:center; gap:12px; flex-wrap:wrap }
#kl-pos-sales-report .kl-report-top { justify-content:space-between; margin-bottom:12px }
#kl-pos-sales-report .kl-report-top h2 { margin:0 }
#kl-pos-sales-report form { align-items:end }
#kl-pos-sales-report label { display:grid; gap:4px }
#kl-pos-sales-report .kl-pos-rankings { display:grid; grid-template-columns:minmax(0,2fr) minmax(0,1fr); gap:18px }
#kl-pos-sales-report .kl-rank-scroll { overflow:auto }
#kl-pos-sales-report th, #kl-pos-sales-report td { text-align:left; vertical-align:top }
#kl-pos-sales-report th:last-child, #kl-pos-sales-report td:last-child { text-align:right; font-variant-numeric:tabular-nums }
#kl-pos-sales-report td small { display:block; color:#526b5b }
#kl-pos-sales-report .kl-pos-report-caption { color:#526b5b }
#sale .kl-open-pos-sales-report { margin-bottom:10px }
@media(max-width:620px) { #kl-pos-sales-report .kl-pos-rankings { grid-template-columns:minmax(0,1fr) } }
</style><script>
(() => {
  const firstDay = '2026-12-20';
  const toolbar = document.querySelector('#sale h2');
  if (!toolbar || document.getElementById('kl-pos-sales-report')) return;
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'kl-open-pos-sales-report';
  trigger.textContent = 'Báo cáo bán hàng';
  toolbar.after(trigger);

  const dialog = document.createElement('dialog');
  dialog.id = 'kl-pos-sales-report';
  dialog.setAttribute('aria-labelledby', 'kl-pos-sales-title');
  dialog.innerHTML = '<div class="kl-report-top"><h2 id="kl-pos-sales-title">Báo cáo bán hàng</h2><button type="button" data-close>Đóng</button></div>'
    + '<form><label>Từ ngày<input type="date" name="from" min="' + firstDay + '" value="' + firstDay + '" required></label>'
    + '<label>Đến ngày<input type="date" name="to" min="' + firstDay + '" required></label><button type="button" data-week>Tuần này</button><button type="submit">Xem báo cáo</button></form>'
    + '<p class="kl-pos-report-caption">Xếp hạng theo số lượng bán sau khi trừ hàng nhận lại khi đổi. Giao dịch hủy hoặc hoàn đã được loại trừ.</p>'
    + '<p role="status" aria-live="polite" data-status></p><div class="kl-pos-rankings" data-results></div>';
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  const status = dialog.querySelector('[data-status]');
  const results = dialog.querySelector('[data-results]');
  const submit = form.querySelector('button[type="submit"]');
  const number = new Intl.NumberFormat('vi-VN');
  const dateLabel = value => value.split('-').reverse().join('/');
  const today = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
  let request;
  form.elements.to.value = today();
  form.querySelector('[data-week]').addEventListener('click', () => {
    const end = today();
    const monday = new Date(end + 'T00:00:00Z');
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
    const start = monday.toISOString().slice(0,10);
    form.elements.from.value = start < firstDay ? firstDay : start;
    form.elements.to.value = end;
    form.requestSubmit();
  });

  const noSize = 'Chưa ghi size';
  function summarize(rows) {
    const products = new Map();
    const sizes = new Map();
    for (const row of rows) {
      const qty = row.sold - row.returned;
      const product = products.get(row.sku) ?? {sku:row.sku, name:row.name, qty:0, sizes:new Map()};
      product.qty += qty;
      product.sizes.set(row.size, (product.sizes.get(row.size) ?? 0) + qty);
      products.set(row.sku, product);
      sizes.set(row.size, (sizes.get(row.size) ?? 0) + qty);
    }
    const rank = entries => [...entries].sort(([a, qa], [b, qb]) => qb-qa || a.localeCompare(b, 'vi', {numeric:true}));
    return {
      products:[...products.values()].sort((a,b)=>b.qty-a.qty||a.sku.localeCompare(b.sku,'vi',{numeric:true}))
        .map(p=>({...p,sizes:rank(p.sizes)})),
      sizes:rank([...sizes].filter(([size])=>size!==noSize)),
      unknown:sizes.get(noSize) ?? 0,
    };
  }

  function table(title, headings, entries) {
    const section = document.createElement('section');
    const heading = document.createElement('h3');
    heading.textContent = title;
    section.append(heading);
    if (!entries.length) {
      const empty = document.createElement('p');
      empty.textContent = 'Chưa có số liệu trong khoảng ngày này.';
      section.append(empty);
      return section;
    }
    const wrap = document.createElement('div');
    wrap.className = 'kl-rank-scroll';
    const table = document.createElement('table');
    const header = table.createTHead().insertRow();
    for (const title of headings) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = title;
      header.append(cell);
    }
    const body = table.createTBody();
    for (const entry of entries) {
      const row = body.insertRow();
      for (const value of entry) {
        const cell = row.insertCell();
        if (value instanceof Node) cell.append(value);
        else cell.textContent = value;
      }
    }
    wrap.append(table);
    section.append(wrap);
    return section;
  }

  async function load() {
    request?.abort();
    const control = new AbortController();
    request = control;
    const from = form.elements.from.value, to = form.elements.to.value;
    results.replaceChildren();
    if (!from || !to || from > to) {
      submit.disabled = false;
      status.textContent = 'Chọn khoảng ngày hợp lệ.';
      return;
    }
    submit.disabled = true;
    status.textContent = 'Đang tải báo cáo.';
    try {
      const query = new URLSearchParams({op:'pos-sales',from,to});
      const response = await fetch('/api/kho?' + query, {cache:'no-store',signal:control.signal});
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Chưa tải được báo cáo POS.');
      if (control.signal.aborted) return;
      const totals = summarize(data.sales);
      const productRows = totals.products.map(p => {
        const detail = document.createElement('div');
        const name = document.createElement('strong');
        name.textContent = p.sku + ' · ' + p.name;
        const sizes = document.createElement('small');
        sizes.textContent = p.sizes.map(([size, qty]) => size + ': ' + number.format(qty)).join(' · ');
        detail.append(name,sizes);
        return [detail,number.format(p.qty)];
      });
      results.append(
        table('Sản phẩm bán chạy', ['Mã, sản phẩm và số lượng theo size','Số lượng'], productRows),
        table('Size bán chạy', ['Size','Số lượng'], totals.sizes.map(([size,qty])=>[size,number.format(qty)])),
      );
      const notes=[];
      if (totals.unknown) notes.push('Số lượng bán chưa ghi size: ' + number.format(totals.unknown) + '.');
      if (data.incomplete.length) notes.push('Có hóa đơn thiếu chi tiết ngày ' + data.incomplete.map(dateLabel).join(', ') + '.');
      status.textContent = notes.join(' ');
    } catch(error) {
      if (!control.signal.aborted) status.textContent = error.message;
    } finally {
      if (!control.signal.aborted) submit.disabled = false;
    }
  }
  trigger.addEventListener('click', () => { dialog.showModal(); void load(); });
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { request?.abort();submit.disabled=false; });
  form.addEventListener('submit', event => { event.preventDefault(); void load(); });
})();
</script>`;

export function addPosSalesReport(html:string) {
  return /<\/body\s*>/i.test(html)
    ? html.replace(/<\/body\s*>/i, () => salesReport + '</body>')
    : html + salesReport;
}
