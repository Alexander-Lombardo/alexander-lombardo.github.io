(async () => {
  const $ = id => document.getElementById(id);
  const data = await (await fetch('data.json')).json();
  const by = Object.fromEntries(data.companies.map(c => [c.id, c]));
  const minus = (x, s) => (x < 0 ? '−' : '') + s;
  const dollars = x => minus(x, Math.abs(x) >= 1000 ? '$' + Math.abs(x / 1000).toFixed(1) + 'B' : '$' + Math.abs(x).toFixed(0) + 'M');
  const percent = x => minus(+x.toFixed(1), Math.abs(x).toFixed(1) + '%');
  const month = e => new Date(e + 'T12:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  // A fiscal year is named for the calendar year in which most of it falls
  const fiscal = e => +e.slice(0, 4) - (+e.slice(5, 7) < 7 ? 1 : 0);
  const ratio = (a, b) => a === null || b === null ? null : a / b;
  const share = (a, b) => a === null ? null : a / b * 100;
  const MEASURES = {
    operating: ['Operating margin', v => share(v.opinc, v.revenue), percent, 'Share of revenue left after running the business, before interest and tax. One-off charges count, so a single bad year can mislead.'],
    net: ['Net margin', v => share(v.net, v.revenue), percent, 'Share of revenue left as profit for shareholders. One-off items count, and Publix’s figure moves with its stock investments.'],
    gross: ['Gross margin', v => v.cogs === null ? null : 100 - share(v.cogs, v.revenue), percent, 'Share of revenue left after the cost of goods. Chains define that cost differently, so treat this as a rough comparison.'],
    revenue: ['Revenue', v => v.revenue, dollars, 'Total revenue. Walmart, Costco and BJ’s also sell a lot besides groceries.'],
    growth: ['Revenue growth', (v, p) => p ? (v.revenue / p.revenue - 1) * 100 : null, percent, 'Change from the year before. Some fiscal years have 53 weeks, which adds about 2%.'],
    fcf: ['Free cash flow', v => v.cfo === null || v.capex === null ? null : v.cfo - v.capex, dollars, 'Cash from operations less capital spending.'],
    days: ['Days of inventory', v => { const r = ratio(v.inv, v.cogs); return r === null ? null : r * 365; }, x => x.toFixed(0), 'Year-end inventory divided by average daily cost of sales. Lower means goods sell faster.'],
    current: ['Current ratio', v => ratio(v.ca, v.cl), x => x.toFixed(2), 'Current assets divided by current liabilities. Grocers can run below 1 because goods often sell before suppliers are paid.']
  };
  const row = (c, i) => i < 0 ? null : Object.fromEntries(data.lines.map(([k]) => [k, c.values[k][i]]));
  const value = (c, i, calc) => i < 0 ? null : calc(row(c, i), row(c, i - 1));
  const scale = vals => { const v = vals.filter(x => x !== null), hi = Math.max(0, ...v), lo = Math.min(0, ...v); return { hi, lo, span: hi - lo || 1 }; };

  $('measure').innerHTML = Object.entries(MEASURES).map(([k, m]) => `<option value="${k}">${m[0]}</option>`).join('');
  const group = (label, leader) => `<optgroup label="${label}">${data.companies.filter(c => c.leader === leader).map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</optgroup>`;
  $('company').innerHTML = group('Largest', true) + group('Regional and specialty', false);
  $('company').value = 'KR';
  const complete = [...new Set(data.companies.flatMap(c => c.years.map(fiscal)))].filter(y => data.companies.every(c => c.id === 'AD' || c.years.some(e => fiscal(e) === y))).sort((a, b) => b - a);
  $('fiscal').innerHTML = complete.map(y => `<option>${y}</option>`).join('');

  function drawRank() {
    const [name, calc, show, about] = MEASURES[$('measure').value], y = +$('fiscal').value;
    const list = data.companies.filter(c => c.leader || $('group').value === 'all').map(c => { const i = c.years.findIndex(e => fiscal(e) === y); return { c, end: c.years[i], v: value(c, i, calc) }; })
      .sort((a, b) => (b.v ?? -Infinity) - (a.v ?? -Infinity));
    const known = list.filter(r => r.v !== null), s = scale(list.map(r => r.v));
    $('rank-title').textContent = `${name}, fiscal ${y}`;
    $('rank-note').textContent = about;
    const mid = known.length % 2 ? known[(known.length - 1) / 2].v : (known[known.length / 2 - 1].v + known[known.length / 2].v) / 2;
    $('rank-summary').textContent = known.length ? `${known[0].c.name} is highest at ${show(known[0].v)}. ${known.at(-1).c.name} is lowest at ${show(known.at(-1).v)}. The middle of the group is ${show(mid)}.` : 'No figures for this year. Choose a later one.';
    $('rank').innerHTML = list.map(({ c, end, v }) => {
      const left = v === null ? 0 : (Math.min(v, 0) - s.lo) / s.span * 100, width = v === null ? 0 : Math.abs(v) / s.span * 100;
      return `<li><button type="button" data-id="${c.id}" aria-pressed="${c.id === $('company').value}"><span>${c.name}<small>Year ended ${month(end)}</small></span><span class="track"><i style="left:${left}%;width:${width}%"></i></span><b>${v === null ? 'No data' : show(v)}</b></button></li>`;
    }).join('');
  }
  function drawChain() {
    const c = by[$('company').value], [name, calc, show] = MEASURES[$('measure').value];
    const vals = c.years.map((_, i) => value(c, i, calc)), from = +$('from').value, to = +$('to').value, s = scale(vals);
    $('chart-title').textContent = `${c.name}: ${name.toLowerCase()}`;
    $('bars').innerHTML = vals.map((v, i) => {
      const label = `<span>${month(c.years[i])}</span>`;
      if (v === null) return `<li><span class="plot"><b style="bottom:0">No data</b></span>${label}</li>`;
      const top = (s.hi - Math.max(v, 0)) / s.span * 100, size = Math.abs(v) / s.span * 100;
      return `<li class="${i === from || i === to ? 'picked' : ''}"><span class="plot"><b style="bottom:${100 - top}%">${show(v)}</b><i style="top:${top}%;height:${size}%"></i></span>${label}</li>`;
    }).join('');
    const a = row(c, from), b = row(c, to), amount = x => '$' + Math.abs(x).toLocaleString('en-US', { maximumFractionDigits: 0 });
    const link = (k, i) => {
      const x = c.values[k][i], acc = c.filings[k][i];
      return x === null ? 'No data' : `<a href="${acc.startsWith('http') ? acc : `https://www.sec.gov/Archives/edgar/data/${c.cik}/${acc.replaceAll('-', '')}/${acc}-index.htm`}">${minus(x, amount(x))}</a>`;
    };
    $('h-from').textContent = month(c.years[from]); $('h-to').textContent = month(c.years[to]);
    $('lines').innerHTML = data.lines.map(([k, n]) => {
      const d = a[k] === null || b[k] === null ? null : b[k] - a[k], sign = d < 0 ? '−' : '+';
      return `<tr><th scope="row">${n}</th><td>${link(k, from)}</td><td>${link(k, to)}</td><td>${d === null ? '' : sign + amount(d)}</td><td>${d === null || a[k] <= 0 ? '' : sign + Math.abs(d / a[k] * 100).toFixed(1) + '%'}</td></tr>`;
    }).join('');
    const margin = v => v.opinc / v.revenue * 100, moved = (x, y) => `${y >= x ? 'rose' : 'fell'} ${Math.abs((y / x - 1) * 100).toFixed(1)}%`;
    const income = a.opinc > 0 && b.opinc > 0 ? `operating income ${moved(a.opinc, b.opinc)}` : `operating income went from ${dollars(a.opinc)} to ${dollars(b.opinc)}`;
    $('summary').textContent = from === to ? 'Choose two different years to compare.' :
      `${c.name}’s revenue ${moved(a.revenue, b.revenue)} and ${income}. Operating margin went from ${percent(margin(a))} to ${percent(margin(b))}.`;
  }
  function setYears() {
    const c = by[$('company').value], o = c.years.map((e, i) => `<option value="${i}">${month(e)}</option>`).join('');
    $('from').innerHTML = o; $('to').innerHTML = o;
    $('from').value = c.years.length - 2; $('to').value = c.years.length - 1;
  }
  const pick = id => { $('company').value = id; setYears(); drawRank(); drawChain(); };
  $('company').onchange = () => pick($('company').value);
  $('rank').onclick = e => { const b = e.target.closest('button'); if (b) { pick(b.dataset.id); $('rank').querySelector(`[data-id="${b.dataset.id}"]`).focus(); } };
  $('measure').onchange = () => { drawRank(); drawChain(); };
  $('fiscal').onchange = $('group').onchange = drawRank;
  $('from').onchange = $('to').onchange = drawChain;
  setYears(); drawRank(); drawChain(); $('tool').hidden = false;
})().catch(() => { document.getElementById('failed').hidden = false; });
