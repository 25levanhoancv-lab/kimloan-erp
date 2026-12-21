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
@media(max-width:850px) {
  #overview .kl-kpi-payments { grid-template-columns:repeat(3,minmax(0,1fr)) }
}
@media(max-width:520px) {
  #overview .kl-kpi-averages, #overview .kl-kpi-payments { grid-template-columns:repeat(2,minmax(0,1fr)) }
  #overview .kl-kpi-row { gap:8px }
  #overview .kl-kpi-row .stat { padding:10px }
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
  function arrange() {
    const grid = document.querySelector('#overview .report-grid');
    if (!grid) return;
    const cards = new Map(Array.from(grid.children, card => [
      Array.from(card.childNodes).filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim(), card
    ]));
    if (!cards.has('Doanh thu thuần')) return;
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
