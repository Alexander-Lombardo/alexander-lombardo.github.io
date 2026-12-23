(async () => {
  const $ = id => document.getElementById(id);
  const data = await (await fetch('data.json')).json();
  const by = Object.fromEntries(data.companies.map(c => [c.id, c]));
  const minus = (x, s) => (x < 0 ? '−' : '') + s;
  const billions = x => minus(x, '$' + Math.abs(x / 1000).toFixed(1) + 'B');
  const percent = x => minus(x, Math.abs(x).toFixed(1) + '%');
  const year = e => new Date(e + 'T12:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  const MEASURES = {
    revenue: ['Revenue', v => v.revenue, billions, 'Total revenue, including membership and other income.'],
    growth: ['Revenue growth', (v, p) => p && (v.revenue / p.revenue - 1) * 100, percent, 'Change in revenue from the year before.'],
    gross: ['Gross margin', v => (1 - v.cogs / v.revenue) * 100, percent, 'Share of revenue left after the cost of goods sold.'],
    operating: ['Operating margin', v => v.opinc / v.revenue * 100, percent, 'Share of revenue left after running the business, before interest and tax.'],
    net: ['Net margin', v => v.net / v.revenue * 100, percent, 'Share of revenue left as profit for shareholders.'],
    fcf: ['Free cash flow', v => v.cfo - v.capex, billions, 'Cash from operations less capital spending.'],
    current: ['Current ratio', v => v.ca / v.cl, x => x.toFixed(2), 'Current assets divided by current liabilities. Large retailers often run below 1 because goods sell before suppliers are paid.'],
    days: ['Days of inventory', v => v.inv / v.cogs * 365, x => x.toFixed(0), 'Year-end inventory divided by the average daily cost of sales.']
  };
  const row = (c, i) => i < 0 ? null : Object.fromEntries(data.lines.map(([k]) => [k, c.values[k][i]]));
  $('measure').innerHTML = Object.entries(MEASURES).map(([k, m]) => `<option value="${k}">${m[0]}</option>`).join('');
  $('measure').value = 'operating';
  $('company').innerHTML = data.companies.map(c => `<option value="${c.id}">${c.name}</option>`).join('');

  function draw() {
    const c = by[$('company').value], [name, calc, show, about] = MEASURES[$('measure').value];
    const vals = c.years.map((_, i) => calc(row(c, i), row(c, i - 1)) ?? null);
    const from = +$('from').value, to = +$('to').value;
    const hi = Math.max(0, ...vals.filter(v => v !== null)), lo = Math.min(0, ...vals.filter(v => v !== null)), span = hi - lo;
    $('chart-title').textContent = `${c.name}: ${name.toLowerCase()}`;
    $('chart-note').textContent = about;
    $('bars').innerHTML = vals.map((v, i) => {
      if (v === null) return `<li><span class="plot"></span><span>${year(c.years[i])}</span></li>`;
      const top = (hi - Math.max(v, 0)) / span * 100, size = Math.abs(v) / span * 100;
      return `<li class="${i === from || i === to ? 'picked' : ''}"><span class="plot"><b style="bottom:${100 - top}%">${show(v)}</b><i style="top:${top}%;height:${size}%"></i></span><span>${year(c.years[i])}</span></li>`;
    }).join('');
    // Two-year comparison
    const a = row(c, from), b = row(c, to), link = (k, i) => {
      const acc = c.filings[k][i];
      return `<a href="https://www.sec.gov/Archives/edgar/data/${c.cik}/${acc.replaceAll('-', '')}/${acc}-index.htm">${minus(c.values[k][i], '$' + Math.abs(c.values[k][i]).toLocaleString('en-US'))}</a>`;
    };
    $('h-from').textContent = year(c.years[from]); $('h-to').textContent = year(c.years[to]);
    $('lines').innerHTML = data.lines.map(([k, n]) => {
      const d = b[k] - a[k];
      return `<tr><th scope="row">${n}</th><td>${link(k, from)}</td><td>${link(k, to)}</td><td>${d < 0 ? '−' : '+'}$${Math.abs(d).toLocaleString('en-US')}</td><td>${a[k] > 0 ? (d < 0 ? '−' : '+') + Math.abs(d / a[k] * 100).toFixed(1) + '%' : ''}</td></tr>`;
    }).join('');
    const m = v => v.opinc / v.revenue * 100, dm = m(b) - m(a), up = (x, w1, w2) => x >= 0 ? w1 : w2;
    $('summary').textContent = from === to ? 'Choose two different years to compare.' :
      `Revenue ${up(b.revenue - a.revenue, 'rose', 'fell')} ${Math.abs((b.revenue / a.revenue - 1) * 100).toFixed(1)}% while operating income ${up(b.opinc - a.opinc, 'rose', 'fell')} ${Math.abs((b.opinc / a.opinc - 1) * 100).toFixed(1)}%. Operating margin went from ${percent(m(a))} to ${percent(m(b))}, a change of ${minus(dm, Math.abs(dm).toFixed(1))} points.`;
  }
  function setYears() {
    const c = by[$('company').value], o = c.years.map((e, i) => `<option value="${i}">${year(e)}</option>`).join('');
    const keep = $('from').options.length ? [$('from').value, $('to').value] : [5, 6];
    $('from').innerHTML = o; $('to').innerHTML = o; [$('from').value, $('to').value] = keep;
  }
  $('company').onchange = () => { setYears(); draw(); };
  $('measure').onchange = $('from').onchange = $('to').onchange = draw;
  setYears(); draw(); $('tool').hidden = false;
})().catch(() => { document.getElementById('failed').hidden = false; });
