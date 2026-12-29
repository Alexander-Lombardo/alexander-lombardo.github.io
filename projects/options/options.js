// Black-Scholes values for European options without dividends, and simple strategies built from them.
const cdf = z => {               // normal distribution, accurate to about 1e-15 for ordinary inputs
  const x = Math.abs(z);
  if (x > 38) return z > 0 ? 1 : 0;
  let tail;
  if (x < 3) {
    let term = x, sum = x;
    for (let n = 1; n < 120; n++) { term *= x * x / (2 * n + 1); sum += term; }
    tail = .5 - sum * pdf(x);
  } else {
    let f = 0;
    for (let n = 160; n > 0; n--) f = n / (x + f);
    tail = pdf(x) / (x + f);
  }
  return z > 0 ? 1 - tail : tail;
};
const pdf = z => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);

function price(type, S, K, T, r, v) {
  const sign = type === 'call' ? 1 : -1;
  if (T <= 0) return Math.max(sign * (S - K), 0);
  const d1 = (Math.log(S / K) + (r + v * v / 2) * T) / (v * Math.sqrt(T)), d2 = d1 - v * Math.sqrt(T);
  return sign * (S * cdf(sign * d1) - K * Math.exp(-r * T) * cdf(sign * d2));
}
function greeks(type, S, K, T, r, v) {
  const q = Math.sqrt(T), d1 = (Math.log(S / K) + (r + v * v / 2) * T) / (v * q), d2 = d1 - v * q;
  const sign = type === 'call' ? 1 : -1;
  return {
    delta: sign * cdf(sign * d1), gamma: pdf(d1) / (S * v * q),
    theta: (-S * pdf(d1) * v / (2 * q) - sign * r * K * Math.exp(-r * T) * cdf(sign * d2)) / 365,
    vega: S * pdf(d1) * q / 100
  };
}

const STRATEGIES = {
  call: { name: 'Long call', strikes: [['Strike', 1.05]], legs: [['call', 1]], about: 'Pays off if the stock rises far enough.' },
  put: { name: 'Long put', strikes: [['Strike', .95]], legs: [['put', 1]], about: 'Pays off if the stock falls far enough.' },
  bull: { name: 'Bull call spread', strikes: [['Buy call at', 1], ['Sell call at', 1.1]], legs: [['call', 1], ['call', -1]], about: 'A cheaper bet on a rise, with a capped gain.' },
  bear: { name: 'Bear put spread', strikes: [['Sell put at', .9], ['Buy put at', 1]], legs: [['put', -1], ['put', 1]], about: 'A cheaper bet on a fall, with a capped gain.' },
  straddle: { name: 'Long straddle', strikes: [['Strike', 1]], legs: [['call', 1], ['put', 1]], same: true, about: 'Pays off on a big move in either direction.' },
  strangle: { name: 'Long strangle', strikes: [['Put strike', .95], ['Call strike', 1.05]], legs: [['put', 1], ['call', 1]], about: 'Cheaper than a straddle, but needs a bigger move.' },
  condor: { name: 'Iron condor', strikes: [['Buy put at', .85], ['Sell put at', .9], ['Sell call at', 1.1], ['Buy call at', 1.15]], legs: [['put', 1], ['put', -1], ['call', -1], ['call', 1]], about: 'Collects money now and keeps it if the stock stays in a range.' }
};

function analyze(key, strikes, S, days, vol, rate) {
  const s = STRATEGIES[key], T = days / 365;
  const legs = s.legs.map(([type, qty], i) => ({ type, qty, K: strikes[s.same ? 0 : i] }));
  const total = f => legs.reduce((sum, l) => sum + l.qty * f(l), 0);
  const cost = total(l => price(l.type, S, l.K, T, rate, vol));
  const atExpiry = x => total(l => Math.max(l.type === 'call' ? x - l.K : l.K - x, 0)) - cost;
  const now = x => total(l => price(l.type, x, l.K, T, rate, vol)) - cost;
  const kinks = [0, ...new Set(legs.map(l => l.K))].sort((a, b) => a - b), top = kinks.at(-1);
  const slope = total(l => l.type === 'call' ? 1 : 0), ends = kinks.map(atExpiry);
  const breakEvens = [];
  kinks.forEach((a, i) => {
    const b = kinks[i + 1], ya = ends[i];
    if (b === undefined) { if (slope && -ya / slope > 0) breakEvens.push(a - ya / slope); }
    else if (ya * ends[i + 1] < 0) breakEvens.push(a + (b - a) * ya / (ya - ends[i + 1]));
  });
  // Probability the stock ends below x, under the same assumptions that price the options
  const below = x => x <= 0 ? 0 : x === Infinity ? 1 : cdf((Math.log(x / S) - (rate - vol * vol / 2) * T) / (vol * Math.sqrt(T)));
  // Strikes are edges too: an option worth almost nothing has no break-even, and pays only beyond its strike.
  const edges = [...new Set([...kinks, ...breakEvens])].sort((a, b) => a - b).concat(Infinity);
  let chance = 0;
  for (let i = 0; i + 1 < edges.length; i++) {
    const mid = edges[i + 1] === Infinity ? Math.max(edges[i], top) + 1 : (edges[i] + edges[i + 1]) / 2;
    if (atExpiry(mid) > 0) chance += below(edges[i + 1]) - below(edges[i]);
  }
  const g = {};
  for (const n of ['delta', 'gamma', 'theta', 'vega']) g[n] = total(l => greeks(l.type, S, l.K, T, rate, vol)[n]);
  return { cost, atExpiry, now, breakEvens, chance, greeks: g, legs, typicalMove: vol * Math.sqrt(T),
    maxGain: slope > 0 ? Infinity : Math.max(...ends), maxLoss: Math.min(...ends) };
}

if (typeof module !== 'undefined') module.exports = { cdf, price, greeks, analyze, STRATEGIES };
else {
  const $ = id => document.getElementById(id), form = $('inputs');
  const money = x => (x < 0 ? '−$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = x => (x < 0 ? '−' : '+') + Math.abs(x * 100).toFixed(1) + '%';
  // Keeps a minus or plus sign on the same line as its number
  const together = s => s.replace(/[−+±]?\$?\d[\d,.]*\d%?|[−+±]?\$?\d%?/g, m => `<span class="nowrap">${m}</span>`);
  let view;

  $('strategy').innerHTML = Object.entries(STRATEGIES).map(([k, s]) => `<option value="${k}">${s.name}</option>`).join('');
  function setStrikes() {
    const S = +$('spot').value || 100, step = S >= 50 ? 1 : S >= 10 ? .5 : .05;
    $('strikes').innerHTML = STRATEGIES[$('strategy').value].strikes.map(([label, m], i) =>
      `<label>${label}<input type="number" id="k${i}" min="0.5" step="any" value="${+(Math.round(S * m / step) * step).toFixed(2)}" required></label>`).join('');
  }
  function update() {
    const key = $('strategy').value, s = STRATEGIES[key], ks = s.strikes.map((_, i) => +$('k' + i).value);
    const ok = form.checkValidity(), ordered = ks.every((k, i) => !i || k > ks[i - 1]);
    $('message').textContent = !ok ? 'Enter a positive price and strikes, 1 to 1,095 days, volatility from 1% to 300%, and a rate from 0% to 20%.' : !ordered ? 'Enter the strikes from lowest to highest.' : '';
    $('results').hidden = !ok || !ordered;
    if (!ok || !ordered) return;
    const S = +$('spot').value, a = analyze(key, ks, S, +$('days').value, +$('vol').value / 100, +$('rate').value / 100);
    $('about').textContent = s.about;
    $('chart-title').innerHTML = together(`${s.name}: ${a.breakEvens.length ? 'breaks even at ' + a.breakEvens.map(money).join(' and ') : 'no break-even price'}`);
    $('answer').innerHTML = together(a.breakEvens.length ? 'Breaks even at ' + a.breakEvens.map(b => `${money(b)} (${pct(b / S - 1)})`).join(' and ') : 'No break-even price with these strikes');
    const cells = [[a.cost >= 0 ? 'Cost per share' : 'Received per share', money(Math.abs(a.cost))], ['Typical move by expiry', '±' + (a.typicalMove * 100).toFixed(1) + '%'],
      ['Chance of profit', (a.chance * 100).toFixed(0) + '%'], ['Most you can gain', a.maxGain === Infinity ? 'No limit' : money(a.maxGain)], ['Most you can lose', money(Math.abs(Math.min(a.maxLoss, 0)))]];
    $('figures').innerHTML = cells.map(([t, v]) => `<div><dt>${t}</dt><dd class="nowrap">${v}</dd></div>`).join('');
    const g = a.greeks, n = (x, d) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(d);
    $('greeks').innerHTML = [['Delta', n(g.delta, 3), 'change in value if the stock rises $1'], ['Gamma', n(g.gamma, 4), 'change in delta if the stock rises $1'],
      ['Theta', money(g.theta), 'change in value per day'], ['Vega', money(g.vega), 'change in value if volatility rises one point']].map(r => `<tr><th scope="row">${r[0]}</th><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('');
    view = { a, S, ks, name: s.name, at: S }; draw();
  }
  function draw() {
    if (!view) return;
    const { a, S, ks, name } = view, W = $('chart').clientWidth, H = 364, T = 30, B = 34, R = 10;
    const span = Math.max(3 * a.typicalMove, .12, ...[...ks, ...a.breakEvens].map(k => Math.abs(k / S - 1) * 1.25));
    const x0 = Math.max(S * (1 - span), 0), x1 = S * (1 + span), xs = [...Array(241)].map((_, i) => x0 + (x1 - x0) * i / 240).concat(ks.filter(k => k > x0 && k < x1)).sort((p, q) => p - q);
    const e = xs.map(a.atExpiry), t = xs.map(x => a.now(Math.max(x, 1e-9)));
    let lo = Math.min(...e, ...t, 0), hi = Math.max(...e, ...t, 0); const pad = (hi - lo) * .08 || 1; lo -= pad; hi += pad;
    const nice = r => { const p = 10 ** Math.floor(Math.log10(r)), m = r / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };
    const steps = (from, to, count) => { const s = nice((to - from) / count), o = []; for (let v = Math.ceil(from / s - 1e-9) * s; v <= to * (1 + 1e-12); v += s) o.push(+v.toFixed(6)); return o; };
    const short = v => (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('en-US', v % 1 ? { minimumFractionDigits: 2 } : {});
    const wide = labels => Math.max(...labels.map(l => l.length)) * 8.6;       // 14px digits, rounded up
    // The left margin and the number of price labels both depend on how long the labels are.
    const ys = steps(lo, hi, 5), L = Math.ceil(Math.max(46, wide(ys.map(short)) + 14));
    let xt = steps(x0, x1, 8);
    for (let n = 7; n > 0 && xt.length > 1 && (W - L - R) / ((x1 - x0) / (xt[1] - xt[0])) < wide(xt.map(short)) + 14; n--) xt = steps(x0, x1, n);
    const X = x => L + (x - x0) / (x1 - x0) * (W - L - R), Y = y => T + (hi - y) / (hi - lo) * (H - B - T);
    const path = v => 'M' + xs.map((x, i) => `${X(x).toFixed(1)} ${Y(v[i]).toFixed(1)}`).join('L');
    const shown = a.breakEvens.filter(b => b > x0 && b < x1), dx = (x1 - x0) / 1000;
    // Each break-even label sits on the side of its dot that the line at expiry does not cross:
    // on one line if there is room, on two if not, and on a phone with two dots just the price in whole dollars.
    const marks = shown.flatMap((b, i) => {
      const rises = a.atExpiry(b + dx) > a.atExpiry(b - dx), right = shown.length > 1 ? i === shown.length - 1 : rises, below = rises === right;
      const room = right ? W - R - X(b) : X(b) - L, x = X(b) + (right ? 9 : -9), y = Y(0);
      const lines = room > 180 ? ['Break-even ' + money(b)] : room > 85 ? ['Break-even', money(b)] : [b >= 1000 ? '$' + Math.round(b).toLocaleString('en-US') : money(b)];
      return lines.map((text, n) => ({ x, right, text, y: below ? y + 20 + 17 * n : y - 11 - 17 * (lines.length - 1 - n) }));
    });
    const alt = `${name}. Profit or loss per share by stock price, today and at expiry. ` +
      (a.breakEvens.length ? `At expiry it breaks even at ${a.breakEvens.map(money).join(' and ')}. ` : 'There is no break-even price. ') +
      `The stock price now is ${money(S)}. Most you can gain: ${a.maxGain === Infinity ? 'no limit' : money(a.maxGain)}. Most you can lose: ${money(Math.abs(Math.min(a.maxLoss, 0)))}.`;
    $('chart').innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${alt}">
      ${ys.map(v => `<path class="${v ? 'grid' : 'zero'}" d="M${L} ${Y(v)}H${W - R}"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end">${short(v)}</text>`).join('')}
      ${xt.map(v => `<text class="tick" x="${X(v)}" y="${H - 8}" text-anchor="middle">${short(v)}</text>`).join('')}
      <path class="spot" d="M${X(S)} ${T - 8}V${H - B}"/><path class="today" d="${path(t)}"/><path class="expiry" d="${path(e)}"/>
      <text class="name fit" x="${X(S)}" y="14" text-anchor="middle">Stock price now ${money(S)}</text>
      ${shown.map(b => `<circle cx="${X(b)}" cy="${Y(0)}" r="5"/>`).join('')}
      ${marks.map(m => `<text class="name fit" x="${m.x}" y="${m.y}" text-anchor="${m.right ? 'start' : 'end'}">${m.text}</text>`).join('')}
      <path class="cursor" id="cursor"/></svg>`;
    // Nudge any label that would leave the chart back inside it.
    $('chart').querySelectorAll('.fit,.tick').forEach(n => {
      const b = n.getBBox(), left = n.classList.contains('tick') ? 0 : L + 2, move = Math.max(left - b.x, 0) || Math.min(W - 1 - b.x - b.width, 0);
      if (move) n.setAttribute('x', +n.getAttribute('x') + move);
    });
    const reader = $('reader'); reader.style.cssText = `margin-left:${L - 8}px;width:${W - L - R + 16}px`;   // lines the handle up with the chart
    const step = 10 ** Math.floor(Math.log10((x1 - x0) / 100));
    const read = x => {
      view.at = x;
      const line = `At a stock price of ${money(x)}: ${money(a.now(Math.max(x, 1e-9)))} today, ${money(a.atExpiry(x))} at expiry`;
      $('readout').innerHTML = together(line);
      $('cursor').setAttribute('d', Math.abs(x - S) < step / 2 ? '' : `M${X(x)} ${T}V${H - B}`);
      reader.value = x; reader.setAttribute('aria-valuetext', line);
    };
    Object.assign(reader, { min: Math.ceil(x0 / step) * step, max: Math.floor(x1 / step) * step, step });
    read(Math.min(Math.max(view.at, x0), x1));
    reader.oninput = () => read(+reader.value);
    $('chart').onpointermove = ev => { const px = Math.min(Math.max(ev.clientX - $('chart').getBoundingClientRect().left, L), W - R); read(x0 + (px - L) / (W - L - R) * (x1 - x0)); };
  }
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('input', e => { if (e.target.id === 'strategy') setStrikes(); update(); });
  $('spot').addEventListener('change', () => { setStrikes(); update(); });
  addEventListener('resize', draw);
  setStrikes(); update();
}
