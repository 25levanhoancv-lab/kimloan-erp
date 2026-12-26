import 'server-only';

const overviewLayout = String.raw`<style>
#overview .kl-time-filter { position:relative; display:inline-block }
#overview .kl-time-filter summary { cursor:pointer; list-style:none; padding:10px 12px; border:1px solid #d1e2d8; border-radius:8px; color:#145638; font-weight:650 }
#overview .kl-time-filter summary::-webkit-details-marker { display:none }
#overview .kl-time-filter summary::after { content:' ▾' }
#overview .kl-time-options { position:absolute; z-index:4; display:grid; gap:4px; min-width:190px; padding:6px; background:white; border:1px solid #d1e2d8; border-radius:8px; box-shadow:0 6px 16px #19372a22 }
#overview .kl-time-options button { text-align:left }
#overview .kl-time-options button[aria-pressed="true"] { background:#e5f1e8; color:#145638 }
#overview .kl-time-date { display:grid; gap:4px; padding:4px }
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
  const date = document.getElementById('reportDay');
  const filter = document.createElement('details');
  const filterLabel = document.createElement('summary');
  const options = document.createElement('div');
  const modes = [
    ['today','Hôm nay'], ['yesterday','Hôm qua'], ['week','Tuần này'], ['month','Tháng này'],
    ['previousMonth','Tháng trước'], ['all','Tất cả'],
  ];
  function monthKey(mode, today = dayVN(new Date())) {
    const [year, month] = today.split('-').map(Number);
    return new Date(Date.UTC(year, month - (mode === 'month' ? 1 : 2), 1)).toISOString().slice(0,7);
  }
  window.klPosOverviewFilter = day => {
    if (reportMode === 'week') {
      const today = dayVN(new Date());
      const start = new Date(today + 'T00:00:00Z');
      start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
      const from = start.toISOString().slice(0,10);
      return bill => {
        const billDay = dayVN(bill.date);
        return billDay >= from && billDay <= today;
      };
    }
    if (reportMode !== 'month' && reportMode !== 'previousMonth') return bill => !day || dayVN(bill.date) === day;
    const today = dayVN(new Date());
    const month = monthKey(reportMode, today);
    return bill => {
      const billDay = dayVN(bill.date);
      return billDay.startsWith(month) && billDay <= today;
    };
  };
  function closeFilter() {
    filter.open = false;
    filterLabel.focus();
  }
  function setupFilter() {
    const originalControls = date?.parentElement;
    if (!originalControls || typeof setReportDay !== 'function' || !supportsMonthFilter) return;
    filter.className = 'kl-time-filter';
    options.className = 'kl-time-options';
    for (const [mode,label] of modes) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.mode = mode;
      button.textContent = label;
      button.addEventListener('click', () => {
        if (mode === 'week' || mode === 'month' || mode === 'previousMonth') date.value = '';
        setReportDay(mode);
        closeFilter();
      });
      options.append(button);
    }
    const custom = document.createElement('label');
    custom.className = 'kl-time-date';
    custom.append('Chọn ngày', date);
    date.addEventListener('change', closeFilter);
    options.append(custom);
    filter.append(filterLabel, options);
    originalControls.replaceWith(filter);
    document.addEventListener('click', event => {
      if (filter.open && !filter.contains(event.target)) filter.open = false;
    });
    filter.addEventListener('keydown', event => {
      if (event.key === 'Escape' && filter.open) closeFilter();
    });
  }
  function updateFilter() {
    if (!filter.isConnected) return;
    const label = modes.find(([mode]) => mode === reportMode)?.[1];
    filterLabel.textContent = 'Lọc thời gian · ' + (label ?? (date.value ? date.value.split('-').reverse().join('/') : 'Tất cả'));
    for (const button of options.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.mode === reportMode));
    if (reportMode === 'week' || reportMode === 'month' || reportMode === 'previousMonth') {
      const heading = document.querySelector('#reportStats > p:first-child > b');
      if (heading) heading.textContent = reportMode === 'week' ? label : label + ' · ' + monthKey(reportMode).split('-').reverse().join('/');
    }
  }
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
    updateFilter();
  };
  const supportsMonthFilter = original.toString().includes('window.klPosOverviewFilter');
  setupFilter();
  arrange();
  updateFilter();
})();
</script>`;

export function addPosOverviewLayout(html:string) {
  const dailyFilter = "function renderOps(){refreshDay();let day=$('reportDay').value,bills=h.filter(b=>!day||dayVN(b.date)===day)";
  html = html.replace(dailyFilter, dailyFilter.replace('b=>!day||dayVN(b.date)===day',
    "typeof window.klPosOverviewFilter==='function'?window.klPosOverviewFilter(day):b=>!day||dayVN(b.date)===day"));
  return /<\/body\s*>/i.test(html)
    ? html.replace(/<\/body\s*>/i, () => overviewLayout + '</body>')
    : html + overviewLayout;
}
