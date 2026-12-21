import 'server-only';

const exchangeLayout = String.raw`<style>
#exchangeDialog { position:fixed; inset:0; box-sizing:border-box; width:100% !important; height:100%; max-width:none; max-height:none !important; margin:0; padding:0 !important; border:0 !important; border-radius:0 !important; overflow:auto; background:#f5f6f8 }
#exchangeDialog .kl-ex-header { display:flex; flex-wrap:wrap; align-items:center; gap:12px; padding:14px clamp(12px,3vw,28px); background:white; border-bottom:1px solid #d9e5dd }
#exchangeDialog .kl-ex-header h2 { margin:0; font-size:clamp(1rem,3vw,1.4rem); overflow-wrap:anywhere }
#exchangeDialog .kl-ex-content { box-sizing:border-box; display:grid; align-items:start; grid-template-columns:minmax(0,1.4fr) minmax(0,1fr); gap:16px; max-width:1280px; padding:0 clamp(12px,3vw,28px); margin:auto; min-height:calc(100% - 160px) }
#exchangeDialog .kl-ex-content>* { min-width:0 }
#exchangeDialog .kl-ex-step { margin:12px 0; padding:14px; background:white; border:1px solid #d9e5dd; border-radius:10px }
#exchangeDialog .kl-ex-step h3, #exchangeDialog .kl-ex-step .kl-ex-title { font-size:1rem; font-weight:750; margin:0 0 10px; color:#19372a }
#exchangeDialog .kl-ex-step table { margin:0 }
#exchangeDialog .kl-ex-step td:last-child { text-align:right }
#exchangeDialog .kl-ex-fields { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,7rem) minmax(0,5rem) auto; align-items:end; gap:8px }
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
@media(max-width:540px) {
  #exchangeDialog .kl-ex-fields { grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto }
  #exchangeDialog .kl-ex-fields label:first-child { grid-column:1 / -1 }
  #exchangeDialog .kl-ex-step { padding:10px }
}
@media(max-width:820px) {
  #exchangeDialog .kl-ex-content { grid-template-columns:minmax(0,1fr); gap:0 }
}
</style><script>
(() => {
  if (typeof drawExchange !== 'function') return;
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
    const productInput = document.createElement('input');
    productInput.placeholder = 'Gõ mã, tên hoặc chọn sản phẩm';
    productInput.autocomplete = 'off';
    const products = document.createElement('datalist');
    products.id = 'kl-ex-products';
    productInput.setAttribute('list', products.id);
    const options = [...product.options];
    for (const option of options) products.append(new Option(option.textContent));
    const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    function syncProduct() {
      const query = normalize(productInput.value.trim());
      const matches = options.filter(option => {
        const item = p[Number(option.value)];
        return [option.textContent, item.code, item.name].some(value => normalize(value) === query);
      });
      const match = matches.length === 1 ? matches[0] : null;
      product.value = match?.value ?? '';
      addButton.disabled = !match;
    }
    productInput.value = product.selectedOptions[0]?.textContent ?? '';
    productInput.addEventListener('input', syncProduct);
    productInput.addEventListener('change', syncProduct);
    syncProduct();
    product.style.display = 'none';
    const sizeOptions = dialog.querySelector('#exchangeSizes');
    size.autocomplete = 'off';
    size.placeholder = 'Chọn hoặc gõ';
    const fields = container('div', 'kl-ex-fields');
    fields.append(wrapField(productInput, 'Sản phẩm'), wrapField(size, 'Size'), wrapField(quantity, 'Số lượng'), addButton);
    productSection.append(productsTitle, fields, product, products);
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
    actions.append(hint, close, confirm);
    const header = container('header', 'kl-ex-header');
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = '← Về lịch sử';
    back.addEventListener('click', () => dialog.close());
    header.append(back, title);
    const goods = document.createElement('div');
    goods.append(returnSection, productSection);
    const content = container('main', 'kl-ex-content');
    content.append(goods, payment);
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
  return /<\/body\s*>/i.test(html)
    ? html.replace(/<\/body\s*>/i, () => exchangeLayout + '</body>')
    : html + exchangeLayout;
}
