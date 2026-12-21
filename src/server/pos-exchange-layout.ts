import 'server-only';

const exchangeLayout = String.raw`<style>
#exchangeDialog { width:min(800px,calc(100% - 24px)); max-width:none; max-height:calc(100% - 24px); padding:clamp(12px,3vw,24px); border:1px solid #d9e5dd; border-radius:14px; overflow:auto }
#exchangeDialog .kl-ex-step { margin:12px 0; padding:14px; border:1px solid #d9e5dd; border-radius:10px }
#exchangeDialog .kl-ex-step h3, #exchangeDialog .kl-ex-step .kl-ex-title { font-size:1rem; font-weight:750; margin:0 0 10px; color:#19372a }
#exchangeDialog .kl-ex-step table { margin:0 }
#exchangeDialog .kl-ex-step td:last-child { text-align:right }
#exchangeDialog .kl-ex-search { width:100%; margin-bottom:8px }
#exchangeDialog .kl-ex-catalog { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(120px,100%),1fr)); gap:8px; max-height:230px; overflow:auto; padding:3px; scrollbar-gutter:stable }
#exchangeDialog .kl-ex-card { display:grid; gap:4px; align-content:start; text-align:left; white-space:normal; overflow-wrap:anywhere; padding:10px }
#exchangeDialog .kl-ex-card small { color:#58655d }
#exchangeDialog .kl-ex-card strong { color:#145638 }
#exchangeDialog .kl-ex-card[aria-pressed="true"] { background:#e5f1e8; border-color:#20734c }
#exchangeDialog .kl-ex-selection { margin:12px 0 6px; font-weight:650 }
#exchangeDialog .kl-ex-fields { display:grid; grid-template-columns:minmax(0,8rem) minmax(0,6rem) auto; justify-content:start; align-items:end; gap:8px; margin-bottom:8px }
#exchangeDialog .kl-ex-fields label, #exchangeDialog .kl-ex-settings label { display:grid; gap:4px; min-width:0; font-weight:650 }
#exchangeDialog .kl-ex-fields :is(select,input), #exchangeDialog .kl-ex-settings :is(select,input) { width:100% !important; min-width:0 }
#exchangeDialog .kl-ex-fields button { background:#e5f1e8; color:#145638; font-weight:700 }
#exchangeDialog .kl-ex-picked { display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 0; border-bottom:1px solid #ebefec; margin:0 }
#exchangeDialog .kl-ex-picked button { flex:none }
#exchangeDialog .kl-ex-balance { padding:12px 14px; margin:0 0 12px; background:#e5f1e8; border-radius:8px; font-size:1.12rem; font-weight:750; color:#145638 }
#exchangeDialog .kl-ex-balance[data-refund="true"] { background:#fff3e9; color:#83420b }
#exchangeDialog .kl-ex-totals, #exchangeDialog .kl-ex-settings { display:grid; gap:8px; grid-template-columns:repeat(2,minmax(0,1fr)); margin:0 0 10px }
#exchangeDialog .kl-ex-totals p, #exchangeDialog .kl-ex-settings p { margin:0 }
#exchangeDialog .kl-ex-actions { position:sticky; bottom:0; display:flex; justify-content:flex-end; align-items:center; flex-wrap:wrap; gap:8px; padding:10px 0; background:white; border-top:1px solid #d9e5dd; z-index:1 }
#exchangeDialog .kl-ex-actions [role="status"] { margin:0; flex:1 0 100%; font-size:.85rem }
#exchangeDialog .kl-ex-actions [role="status"]:empty { display:none }
@media(max-width:540px) {
  #exchangeDialog .kl-ex-fields { grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto }
  #exchangeDialog .kl-ex-step { padding:10px }
}
</style><script>
(() => {
  if (typeof drawExchange !== 'function') return;
  const original = drawExchange;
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
  function catalogPicker(product, query) {
    const picker = container('div', 'kl-ex-picker');
    const search = container('input', 'kl-ex-search');
    search.type = 'search';
    search.placeholder = 'Tìm tên hoặc mã hàng (không cần dấu)';
    search.setAttribute('aria-label', 'Tìm hàng khách lấy mới');
    search.value = query;
    const catalog = container('div', 'kl-ex-catalog');
    const selection = container('p', 'kl-ex-selection');
    selection.setAttribute('aria-live', 'polite');
    const normalize = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    const items = [...product.options].flatMap(option => {
      const item = p[Number(option.value)];
      return item ? [{ value:option.value, item }] : [];
    });
    function updateSelection() {
      const selected = items.find(entry => entry.value === product.value);
      selection.textContent = selected ? 'Đang chọn: ' + selected.item.code + ' · ' + selected.item.name : '';
      for (const card of catalog.querySelectorAll('button')) {
        card.setAttribute('aria-pressed', String(card.value === product.value));
      }
    }
    function render() {
      const term = normalize(search.value.trim());
      const cards = items.filter(({ item }) => normalize(item.code + ' ' + item.name).includes(term))
        .map(({ value, item }) => {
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
            product.value = value;
            updateSelection();
          });
          return card;
        });
      catalog.replaceChildren(...(cards.length ? cards : ['Không tìm thấy sản phẩm.']));
      updateSelection();
    }
    product.style.display = 'none';
    search.addEventListener('input', render);
    picker.append(product, search, catalog, selection);
    render();
    return picker;
  }
  function arrange(dialog, query) {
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
    const fields = container('div', 'kl-ex-fields');
    fields.append(wrapField(size, 'Size'), wrapField(quantity, 'Số lượng'), addButton);
    productSection.append(productsTitle, catalogPicker(product, query), fields);
    for (const row of parts.slice(parts.indexOf(addButton) + 1, parts.indexOf(paymentTitle))) {
      if (row.tagName !== 'P') continue;
      row.classList.add('kl-ex-picked');
      productSection.append(row);
    }

    const payment = container('section', 'kl-ex-step');
    const highlight = container('p', 'kl-ex-balance');
    highlight.textContent = balance.textContent;
    highlight.dataset.refund = String(balance.textContent.startsWith('Trả khách'));
    const totals = container('div', 'kl-ex-totals');
    totals.append(paid, total);
    const settings = container('div', 'kl-ex-settings');
    settings.append(dialog.querySelector('#exReason').closest('label'),
      dialog.querySelector('#exStaff').closest('label'), dialog.querySelector('#exMethod').closest('label'));
    payment.append(paymentTitle, highlight, totals, settings);

    const actions = container('footer', 'kl-ex-actions');
    actions.append(hint, close, confirm);
    const sizeOptions = dialog.querySelector('#exchangeSizes');
    dialog.replaceChildren(title, returnSection, productSection, payment, actions);
    if (sizeOptions) dialog.append(sizeOptions);
  }
  drawExchange = function() {
    const previous = document.getElementById('exchangeDialog');
    const query = previous?.open ? (previous.querySelector('.kl-ex-search')?.value ?? '') : '';
    original.apply(this, arguments);
    const dialog = document.getElementById('exchangeDialog');
    if (dialog) arrange(dialog, query);
  };
})();
</script>`;

export function addPosExchangeLayout(html:string) {
  return /<\/body\s*>/i.test(html)
    ? html.replace(/<\/body\s*>/i, () => exchangeLayout + '</body>')
    : html + exchangeLayout;
}
