import 'server-only';

const checkoutSizes = String.raw`<style>
  #sale > .panel > .eyebrow {
    font-family: system-ui, "Segoe UI", sans-serif;
    font-size: .875rem;
    font-weight: 700;
    letter-spacing: .035em;
    line-height: 1.4;
    margin-bottom: .35rem;
  }
  #sale h2 > #count {
    display: block;
    font-size: .875rem;
    font-weight: 500;
    line-height: 1.4;
    margin-top: .25rem;
  }
  #cart .kl-line-size {
    display:flex;
    flex-wrap:wrap;
    align-items:center;
    gap:.35rem .6rem;
    margin-top:.45rem;
    font-size:.8rem;
  }
  #cart .kl-line-size select { width:auto; min-width:5.25rem; padding:.35rem .45rem }
</style><script>
(() => {
  if (typeof renderCart !== 'function' || typeof add !== 'function') return;
  const adult = ['S', 'M', 'L', 'XL', '2XL', '3XL'];
  const child = ['4', '6', '8', '10', '12'];
  const sizesFor = code => {
    const sku = String(code).trim();
    if (/^M\d+$/i.test(sku)) return adult;
    if (/^M\d+-?[A-Z]+$/i.test(sku)) return child;
    return null;
  };
  const originalAdd = add;
  const originalRenderCart = renderCart;
  add = function(index) {
    const select = document.getElementById('size');
    const allowed = sizesFor(p[index]?.code);
    const before = select?.value;
    if (select && allowed && !allowed.includes(before)) select.value = 'Không chọn';
    try { return originalAdd.call(this, index); }
    finally { if (select) select.value = before; }
  };
  renderCart = function() {
    originalRenderCart.apply(this, arguments);
    document.querySelectorAll('#cart tr').forEach((row, index) => {
      const item = c[index];
      const sizes = item && sizesFor(item.code);
      const cell = row.cells[0];
      if (!sizes || !cell) return;
      const label = document.createElement('label');
      label.className = 'kl-line-size';
      label.textContent = 'Size';
      const select = document.createElement('select');
      select.setAttribute('aria-label', 'Size ' + item.code + ' dòng ' + (index + 1));
      const current = item.size || 'Không chọn';
      const options = ['Không chọn', ...sizes];
      if (!options.includes(current)) options.push(current);
      for (const value of options) {
        const option = new Option(value, value, false, value === current);
        if (!sizes.includes(value) && value !== 'Không chọn') option.disabled = true;
        select.add(option);
      }
      select.addEventListener('change', () => {
        item.size = select.value;
        renderCart();
        document.querySelectorAll('#cart .kl-line-size select').forEach(input => {
          if (input.getAttribute('aria-label') === select.getAttribute('aria-label')) input.focus();
        });
      });
      label.append(select);
      cell.append(label);
    });
  };
  renderCart();
})();
</script>`;

export function addCheckoutSizes(html:string) {
  return /<\/body\s*>/i.test(html) ? html.replace(/<\/body\s*>/i, () => checkoutSizes + '</body>') : html + checkoutSizes;
}
