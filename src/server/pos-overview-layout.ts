import 'server-only';

const overviewLayout = String.raw`<style>
#overview .kl-overview-kpis { display:flex; flex-direction:column; gap:12px }
#overview .kl-kpi-row { display:grid; grid-template-columns:repeat(var(--kl-cols),minmax(0,1fr)); gap:12px }
#overview .kl-kpi-row .stat { min-width:0; background:#f2f7f3; color:#183425; overflow-wrap:anywhere }
#overview .kl-kpi-row .stat b { color:#145638; font-variant-numeric:tabular-nums }
#overview .kl-kpi-primary .stat { background:#145638; color:white; padding:18px }
#overview .kl-kpi-primary .stat b { color:white; font-size:clamp(1.9rem,4vw,3rem); line-height:1.15 }
#overview .kl-kpi-volume .stat { background:#e5f1e8 }
#overview .kl-kpi-volume .stat b { font-size:clamp(1.4rem,3vw,2rem) }
#overview .kl-kpi-detail .stat b { font-size:1.1rem }
#overview .kl-profit-cards { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px }
#overview .kl-profit-cards .stat { overflow-wrap:anywhere }
#overview .kl-profit-cards .kl-gross { background:#e5f1e8 }
#overview .kl-profit-cards .kl-gross b { font-size:clamp(1.5rem,3vw,2.2rem) }
#overview .kl-profit-comparison { margin:12px 0 16px; color:#526b5b }
@media(max-width:850px) {
  #overview .kl-kpi-payments { grid-template-columns:repeat(3,minmax(0,1fr)) }
}
@media(max-width:520px) {
  #overview .kl-kpi-averages, #overview .kl-kpi-payments { grid-template-columns:repeat(2,minmax(0,1fr)) }
  #overview .kl-kpi-row { gap:8px }
  #overview .kl-kpi-row .stat { padding:10px }
  #overview .kl-profit-cards { grid-template-columns:repeat(2,minmax(0,1fr)) }
  #overview .kl-profit-cards .kl-gross { grid-column:1 / -1 }
}
</style><script>
(() => {
  if (typeof renderOps !== 'function') return;
  const original = renderOps;
  const hiddenLabel = 'Sản phẩm bán ròng';
  const groups = [
    ['primary', ['Doanh thu thuần']],
    ['volume', ['Đơn bán mới', 'Sản phẩm bán mới']],
    ['averages', ['Trung bình tiền / đơn', 'Trung bình SP / đơn', 'Giá bán trung bình / SP']],
    ['payments', ['Tiền mặt', 'Chuyển khoản', 'Chênh lệch đổi hàng (thu - trả)', 'Lượt đổi hàng', 'Đơn hủy / hoàn']],
  ];
  const readMoney = value => {
    const digits = value?.trim().match(/^[+-]?[\d.,\s]+\s*[đ₫]$/i);
    return digits ? Number(digits[0].replace(/[^\d+-]/g, '')) : NaN;
  };
  const percent = new Intl.NumberFormat('vi-VN', {style:'percent', maximumFractionDigits:1});
  function arrangeProfit(container, revenue) {
    const heading = [...container.querySelectorAll('h3')].find(node => node.textContent.trim() === 'Hiệu quả bán hàng');
    const summary = heading?.nextElementSibling;
    const values = summary?.textContent.match(/^Giá vốn:\s*(.+?)\s*·\s*Lãi gộp:\s*(.+)$/);
    if (values) {
      const gross = readMoney(values[2]);
      const net = readMoney(revenue);
      const grid = document.createElement('div');
      grid.className = 'kl-profit-cards';
      const margin = Number.isFinite(gross) && Number.isFinite(net) && net > 0
        ? percent.format(gross / net) : 'Chưa xác định';
      for (const [label, value, highlight] of [
        ['Lãi gộp', values[2], true], ['Biên lãi gộp', margin, false], ['Giá vốn', values[1], false],
      ]) {
        const card = document.createElement('div');
        card.className = highlight ? 'stat kl-gross' : 'stat';
        card.append(label);
        const amount = document.createElement('b');
        amount.textContent = value;
        card.append(amount);
        grid.append(card);
      }
      summary.replaceWith(grid);
    }
    const comparison = [...container.querySelectorAll('p')].find(node => node.textContent.startsWith('Doanh thu ngày trước:'));
    if (!comparison) return;
    comparison.classList.add('kl-profit-comparison');
    const match = comparison.textContent.match(/^Doanh thu ngày trước:\s*(.+?)\s*·\s*([+-]?[\d,.]+)% so với ngày trước$/);
    if (match) {
      const value = Number(match[2].replace(',', '.'));
      const direction = value < 0 ? 'giảm ' : 'tăng ';
      comparison.textContent = (value === 0 ? 'Doanh thu bằng ngày trước' :
        'Doanh thu ' + direction + match[2].replace(/^[+-]/, '') + '% so với ngày trước')
        + ' · Doanh thu ngày trước: ' + match[1];
    }
  }
  function arrange() {
    const grid = document.querySelector('#overview .report-grid');
    if (!grid) return;
    const cards = new Map(Array.from(grid.children, card => [
      Array.from(card.childNodes).filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim(), card
    ]));
    if (!cards.has('Doanh thu thuần')) return;
    const revenue = cards.get('Doanh thu thuần').querySelector('b')?.textContent;
    cards.get(hiddenLabel)?.remove();
    cards.delete(hiddenLabel);
    const rows = [];
    for (const [name, labels] of groups) {
      const row = document.createElement('div');
      row.className = 'kl-kpi-row kl-kpi-' + name + (name === 'averages' || name === 'payments' ? ' kl-kpi-detail' : '');
      row.style.setProperty('--kl-cols', labels.length);
      for (const label of labels) {
        const card = cards.get(label);
        if (!card) continue;
        row.append(card);
        cards.delete(label);
      }
      if (row.children.length) rows.push(row);
    }
    grid.replaceChildren(...rows, ...cards.values());
    grid.classList.replace('report-grid', 'kl-overview-kpis');
    arrangeProfit(grid.parentElement, revenue);
    const note = grid.parentElement?.querySelector('small');
    if (note?.textContent.includes('sản phẩm bán ròng có tính chênh lệch số lượng đổi')) {
      note.textContent = note.textContent.replace(/; sản phẩm bán ròng có tính chênh lệch số lượng đổi\./, '.');
    }
  }
  renderOps = function() {
    original.apply(this, arguments);
    arrange();
  };
  arrange();
})();
</script>`;

export function addPosOverviewLayout(html:string) {
  return /<\/body\s*>/i.test(html)
    ? html.replace(/<\/body\s*>/i, () => overviewLayout + '</body>')
    : html + overviewLayout;
}
