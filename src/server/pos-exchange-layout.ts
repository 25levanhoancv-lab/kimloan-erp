import 'server-only';

const exchangeLayout = String.raw`<style>
#exchangeDialog { position:fixed; inset:0; box-sizing:border-box; width:100% !important; height:100%; max-width:none; max-height:none !important; margin:0; padding:0 !important; border:0 !important; border-radius:0 !important; overflow:auto; background:#f5f6f8 }
#exchangeDialog .kl-ex-header { display:flex; flex-wrap:wrap; align-items:center; gap:12px; padding:14px clamp(12px,3vw,28px); background:white; border-bottom:1px solid #d9e5dd }
#exchangeDialog .kl-ex-header h2 { margin:0; font-size:clamp(1rem,3vw,1.4rem); overflow-wrap:anywhere }
#exchangeDialog .kl-ex-content { box-sizing:border-box; display:grid; align-items:start; grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr); gap:16px; max-width:1600px; padding:0 clamp(12px,3vw,28px); margin:auto; min-height:calc(100% - 160px) }
#exchangeDialog .kl-ex-content>* { min-width:0 }
#exchangeDialog .kl-ex-catalog input { box-sizing:border-box; width:100%; margin:4px 0 10px }
#exchangeDialog .kl-ex-cards { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(120px,100%),1fr)); gap:8px; max-height:55dvh; overflow:auto; padding:3px }
#exchangeDialog .kl-ex-card { display:grid; gap:4px; align-content:start; min-width:0; padding:10px; text-align:left; white-space:normal; overflow-wrap:anywhere }
#exchangeDialog .kl-ex-card small { color:#53635b }
#exchangeDialog .kl-ex-card strong { color:#145638 }
#exchangeDialog .kl-ex-card[aria-pressed="true"] { background:#e5f1e8; border-color:#20734c }
#exchangeDialog .kl-ex-selection { grid-column:1 / -1; margin:0; font-weight:650; overflow-wrap:anywhere }
#exchangeDialog .kl-ex-step { margin:12px 0; padding:14px; background:white; border:1px solid #d9e5dd; border-radius:10px }
#exchangeDialog .kl-ex-step h3, #exchangeDialog .kl-ex-step .kl-ex-title { font-size:1rem; font-weight:750; margin:0 0 10px; color:#19372a }
#exchangeDialog .kl-ex-step table { margin:0 }
#exchangeDialog .kl-ex-step td:last-child { text-align:right }
#exchangeDialog .kl-ex-fields { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,6rem) auto; align-items:end; gap:8px }
#exchangeDialog .kl-ex-fields label, #exchangeDialog .kl-ex-settings label { display:grid; gap:4px; min-width:0; font-weight:650 }
#exchangeDialog .kl-ex-fields :is(select,input), #exchangeDialog .kl-ex-settings :is(select,input) { width:100% !important; min-width:0 }
#exchangeDialog .kl-ex-fields button { background:#e5f1e8; color:#145638; font-weight:700 }
#exchangeDialog .kl-ex-picked { display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 0; border-bottom:1px solid #ebefec; margin:0 }
#exchangeDialog .kl-ex-picked button { flex:none }
#exchangeDialog .kl-ex-balance { padding:12px 14px; margin:0 0 12px; background:#e5f1e8; border-radius:8px; font-size:1.12rem; font-weight:750; color:#145638 }
#exchangeDialog .kl-ex-balance[data-refund="true"] { background:#fff3e9; color:#83420b }
#exchangeDialog .kl-ex-totals, #exchangeDialog .kl-ex-settings { display:grid; gap:12px; grid-template-columns:minmax(0,1fr); margin:0 0 12px }
#exchangeDialog .kl-ex-totals p, #exchangeDialog .kl-ex-settings p { margin:0 }
#exchangeDialog .kl-ex-actions { position:sticky; bottom:0; display:flex; justify-content:flex-end; align-items:center; flex-wrap:wrap; gap:8px; padding:10px clamp(12px,3vw,28px); background:white; border-top:1px solid #d9e5dd; z-index:1 }
#exchangeDialog .kl-ex-actions [role="status"] { margin:0; flex:1 0 100%; font-size:.85rem }
#exchangeDialog .kl-ex-actions [role="status"]:empty { display:none }
#modal .kl-ex-receipt-state { margin:0 0 12px; padding:10px; border-radius:8px; background:#fff3e9; color:#83420b; font-weight:650; overflow-wrap:anywhere }
#modal .kl-ex-receipt-state[data-saved="true"] { background:#e5f1e8; color:#145638 }
@media print { #modal .kl-ex-receipt-state, #modal .kl-ex-receipt-confirm { display:none !important } }
@media(max-width:540px) {
  #exchangeDialog .kl-ex-fields { grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto }
  #exchangeDialog .kl-ex-step { padding:10px }
}
@media(min-width:821px) and (max-width:1100px) {
  #exchangeDialog .kl-ex-content { grid-template-columns:minmax(0,1fr) minmax(0,1fr) }
  #exchangeDialog .kl-ex-catalog { grid-row:span 2 }
  #exchangeDialog .kl-ex-content>section:last-child { grid-column:2 }
}
@media(max-width:820px) {
  #exchangeDialog .kl-ex-content { grid-template-columns:minmax(0,1fr); gap:0 }
  #exchangeDialog .kl-ex-cards { max-height:32dvh }
}
</style><script>
(() => {
  if (typeof drawExchange !== 'function') return;
  const asyncExchange = typeof finishExchange === 'function' && finishExchange.length === 1;
  const originalShow = show;
  show = function() {
    document.querySelector('#modal .kl-ex-receipt-state')?.remove();
    document.querySelector('#modal .kl-ex-receipt-confirm')?.remove();
    originalShow.apply(this, arguments);
  };
  window.klShowExchangeReceipt = function(bill, draft) {
    show(bill, draft);
    const receipt = document.getElementById('receipt');
    const modal = receipt.closest('dialog');
    const state = container('div', 'kl-ex-receipt-state');
    state.setAttribute('role', 'status');
    state.dataset.saved = String(!draft);
    state.textContent = draft ? 'Bản xem trước · Phiếu chưa lưu' :
      'Đổi hàng hoàn tất · Đã lưu phiếu ' + bill.short;
    receipt.before(state);
    if (!draft) return;
    const confirm = document.getElementById('exConfirm');
    const hint = document.getElementById('exHint').textContent;
    const print = document.getElementById('printBtn');
    if (confirm.disabled) {
      if (hint) state.append(document.createElement('br'), hint);
      print.textContent = 'Hoàn tất phiếu để in';
      return;
    }
    const complete = container('button', 'primary kl-ex-receipt-confirm');
    complete.type = 'button';
    complete.textContent = 'Xác nhận hoàn tất';
    complete.addEventListener('click', () => {
      modal.close();
      confirm.click();
    });
    print.before(complete);
    print.textContent = 'In sau khi lưu';
  };
  let savingExchange = false;
  window.klSaveExchange = async function(index, oldBill, bill) {
    if (savingExchange) return;
    const dialog = document.getElementById('exchangeDialog');
    const status = document.getElementById('exHint');
    const controls = dialog.querySelectorAll('button,input,select');
    for (const control of controls) control.disabled = true;
    const preventClose = event => event.preventDefault();
    dialog.addEventListener('cancel', preventClose);
    savingExchange = true;
    status.textContent = 'Đang lưu phiếu đổi hàng…';
    const history = [...h];
    history[index] = {...oldBill,status:'exchanged',exchangeTo:bill.short,reason:bill.exchangeReason,reversedAt:bill.date};
    history.unshift(bill);
    try {
      const response = await fetch('/api/quay?path=/api/state', {
        method:'POST', headers:{'X-POS':'1','Content-Type':'application/json'},
        body:JSON.stringify({rev,p,h:history,ops}), signal:AbortSignal.timeout(95000)
      });
      if (response.status !== 200) throw Error('POS');
      const result = await response.json();
      if (!Number.isInteger(result.rev) || result.rev <= rev) throw Error('POS');
      rev = result.rev;
    } catch {
      setSyncStatus('Chưa xác minh được kết quả lưu');
      status.textContent = 'Chưa xác minh được kết quả lưu. Về lịch sử, tải lại trang và kiểm tra bill trước khi thử lại.';
      dialog.querySelector('.kl-ex-header button').disabled = false;
      return;
    } finally {
      savingExchange = false;
      dialog.removeEventListener('cancel', preventClose);
    }
    h = history;
    setSyncStatus('Đã lưu');
    dialog.close();
    window.klShowExchangeReceipt(bill, false);
    setTimeout(() => { historyRender(); customersRender(); renderOps(); }, 0);
  };
  const original = drawExchange;
  const originalValidate = validateExchange;
  validateExchange = function() {
    originalValidate.apply(this, arguments);
    const discount = document.getElementById('kl-ex-discount');
    if (discount && !discount.checkValidity()) {
      document.getElementById('exConfirm').disabled = true;
      const hint = document.getElementById('exHint');
      hint.textContent = [hint.textContent, 'Nhập giảm giá từ 0 đến ' + fmt(ex.calc.subtotal)].filter(Boolean).join(' · ');
    }
  };
  function container(tag, className) {
    const node = document.createElement(tag);
    node.className = className;
    return node;
  }
  function wrapField(input, text) {
    const label = document.createElement('label');
    label.append(text, input);
    return label;
  }
  function arrange(dialog) {
    const parts = [...dialog.children];
    const [title, returnsTitle, returned, productsTitle] = parts;
    const paymentTitle = parts.find(node => node.tagName === 'H3' && node.textContent.startsWith('3.'));
    const product = dialog.querySelector('#exProduct');
    const size = dialog.querySelector('#exSize');
    const quantity = dialog.querySelector('#exQty');
    const addButton = quantity?.nextElementSibling;
    const confirm = dialog.querySelector('#exConfirm');
    const hint = dialog.querySelector('#exHint');
    const close = hint?.previousElementSibling;
    const paid = paymentTitle?.nextElementSibling;
    const total = paid?.nextElementSibling;
    const balance = total?.nextElementSibling;
    if (!title || returned?.tagName !== 'TABLE' || !productsTitle || !paymentTitle || !product || !size ||
        !quantity || addButton?.tagName !== 'BUTTON' || !confirm || !hint || close?.tagName !== 'BUTTON' ||
        paid?.tagName !== 'P' || total?.tagName !== 'P' || balance?.tagName !== 'H3') return;

    const returnSection = container('section', 'kl-ex-step');
    returnsTitle.classList.add('kl-ex-title');
    [...returned.rows].forEach((row, index) => {
      row.querySelector('select')?.setAttribute('aria-label', 'Số lượng nhận lại, dòng ' + (index + 1));
    });
    returnSection.append(returnsTitle, returned);

    const productSection = container('section', 'kl-ex-step');
    const catalog = container('section', 'kl-ex-step kl-ex-catalog');
    const catalogTitle = document.createElement('h3');
    catalogTitle.textContent = 'Danh mục sản phẩm';
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Tìm mã hoặc tên sản phẩm';
    search.setAttribute('aria-label', 'Tìm sản phẩm đổi');
    search.value = ex.productQuery ?? '';
    const cards = container('div', 'kl-ex-cards');
    const selection = container('p', 'kl-ex-selection');
    selection.setAttribute('aria-live', 'polite');
    const options = [...product.options].map(option => ({value:option.value, item:p[Number(option.value)]}));
    const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    function syncProduct() {
      const match = options.find(option => option.value === ex.selectedProduct);
      product.value = match?.value ?? '';
      addButton.disabled = !match;
      selection.textContent = match ? match.item.code + ' · ' + match.item.name : 'Chọn sản phẩm từ danh mục';
      for (const card of cards.querySelectorAll('button')) {
        card.setAttribute('aria-pressed', String(card.value === product.value));
      }
    }
    function renderCards() {
      const query = normalize(search.value.trim());
      const matches = options.filter(({item}) => normalize(item.code + ' ' + item.name).includes(query));
      cards.replaceChildren(...matches.map(({value, item}) => {
        const card = container('button', 'kl-ex-card');
        card.type = 'button';
        card.value = value;
        const code = document.createElement('small');
        const name = document.createElement('span');
        const price = document.createElement('strong');
        code.textContent = item.code;
        name.textContent = item.name;
        price.textContent = fmt(item.price);
        card.append(code, name, price);
        card.addEventListener('click', () => {
          ex.selectedProduct = value;
          syncProduct();
          if (matchMedia('(max-width:820px)').matches) size.scrollIntoView({block:'nearest'});
        });
        return card;
      }));
      if (!matches.length) cards.textContent = 'Không tìm thấy sản phẩm.';
      syncProduct();
    }
    search.addEventListener('input', () => {
      ex.productQuery = search.value;
      renderCards();
    });
    catalog.append(catalogTitle, search, cards);
    renderCards();
    product.style.display = 'none';
    const sizeOptions = dialog.querySelector('#exchangeSizes');
    size.autocomplete = 'off';
    size.placeholder = 'Chọn hoặc gõ';
    const fields = container('div', 'kl-ex-fields');
    fields.append(selection, wrapField(size, 'Size'), wrapField(quantity, 'Số lượng'), addButton);
    productSection.append(productsTitle, fields, product);
    if (sizeOptions) productSection.append(sizeOptions);
    for (const row of parts.slice(parts.indexOf(addButton) + 1, parts.indexOf(paymentTitle))) {
      if (row.tagName !== 'P') continue;
      row.classList.add('kl-ex-picked');
      productSection.append(row);
    }

    const payment = container('section', 'kl-ex-step');
    const highlight = container('p', 'kl-ex-balance');
    highlight.setAttribute('aria-live', 'polite');
    const totals = container('div', 'kl-ex-totals');
    totals.append(paid, total);
    const settings = container('div', 'kl-ex-settings');
    const discount = document.createElement('input');
    discount.id = 'kl-ex-discount';
    discount.type = 'number';
    discount.min = '0';
    discount.max = String(ex.calc.subtotal);
    discount.step = '1';
    discount.required = true;
    discount.inputMode = 'numeric';
    discount.value = ex.discountDraft ?? String(ex.calc.discount);
    const newTotal = document.createElement('b');
    total.replaceChildren('Tổng bill mới: ', newTotal);
    const oldTotal = ex.calc.total - ex.calc.diff;
    function updateDiscount() {
      if (discount.checkValidity()) {
        const value = discount.valueAsNumber;
        const payable = ex.calc.subtotal - value;
        ex.calc = { ...ex.calc, discount:value, total:payable, diff:payable - oldTotal };
      }
      const { total:payable, diff } = ex.calc;
      newTotal.textContent = discount.checkValidity() ? fmt(payable) : '—';
      highlight.textContent = !discount.checkValidity() ? 'Kiểm tra lại số tiền giảm giá' :
        (diff > 0 ? 'Thu thêm: ' : diff < 0 ? 'Trả khách chênh lệch: ' : 'Đổi ngang giá: ') + fmt(Math.abs(diff));
      highlight.dataset.refund = String(discount.checkValidity() && diff < 0);
      validateExchange();
    }
    discount.addEventListener('input', () => {
      ex.discountDraft = discount.value;
      updateDiscount();
    });
    settings.append(wrapField(discount, 'Giảm giá bill mới (đ)'), dialog.querySelector('#exReason').closest('label'),
      dialog.querySelector('#exStaff').closest('label'), dialog.querySelector('#exMethod').closest('label'));
    payment.append(paymentTitle, highlight, totals, settings);

    const actions = container('footer', 'kl-ex-actions');
    const preview = document.createElement('button');
    preview.type = 'button';
    preview.textContent = 'Xem trước hóa đơn';
    preview.addEventListener('click', () => finishExchange(true));
    actions.append(hint, close);
    if (asyncExchange) actions.append(preview);
    actions.append(confirm);
    const header = container('header', 'kl-ex-header');
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = '← Về lịch sử';
    back.addEventListener('click', () => dialog.close());
    header.append(back, title);
    const goods = document.createElement('div');
    goods.append(returnSection, productSection);
    const content = container('main', 'kl-ex-content');
    content.append(catalog, goods, payment);
    dialog.replaceChildren(header, content, actions);
    updateDiscount();
  }
  drawExchange = function() {
    original.apply(this, arguments);
    const dialog = document.getElementById('exchangeDialog');
    if (dialog) arrange(dialog);
  };
})();
</script>`;

export function addPosExchangeLayout(html:string) {
  const save = "h[i]={...b,status:'exchanged',exchangeTo:n.short,reason:ex.reason,reversedAt:now.toISOString()};h.unshift(n);try{persist()}catch(e){h.shift();h[i]=b;return}$('exchangeDialog').close();historyRender();customersRender();renderOps();show(n)";
  const confirm = "if(!confirm(v.diff<0?";
  const validation = "if(!ex.returns.some(Boolean)||!ex.items.length||!ex.reason?.trim())return alert('Chọn hàng trả, hàng mới và lý do');";
  if (html.includes(save) && html.includes('function finishExchange(){') && html.includes(confirm) && html.includes(validation)) {
    html = html.replace('function finishExchange(){', 'function finishExchange(draft){')
      .replace(validation, "if($('kl-ex-discount')&&!$('kl-ex-discount').checkValidity())return;if(!ex.returns.some(Boolean)||!ex.items.length||(!draft&&!ex.reason?.trim()))return alert('Chọn hàng trả, hàng mới và lý do');")
      .replace(confirm, "if(!draft&&!confirm(v.diff<0?")
      .replace(save, "if(draft){window.klShowExchangeReceipt(n,true);return}void window.klSaveExchange(i,b,n)");
  }
  return /<\/body\s*>/i.test(html)
    ? html.replace(/<\/body\s*>/i, () => exchangeLayout + '</body>')
    : html + exchangeLayout;
}
