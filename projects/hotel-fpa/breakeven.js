// The break-even test from the Excel model, using December 2025 results.
const GOP = -72582, BUDGET = 198454, UNSOLD = 2173;
function scenario(nights, rate, cost) {
  const margin = rate - cost, up = (x, unit) => Math.ceil(+(x / unit).toFixed(6)) * unit;
  const need = target => margin > 0 ? up((target - GOP) / margin, 1) : null;
  return { result: GOP + nights * margin, breakEvenNights: need(0), budgetNights: need(BUDGET),
    minimumRate: nights > 0 ? up((cost + -GOP / nights) * 100, 1) / 100 : null };
}
if (typeof module !== 'undefined') module.exports = { scenario };
else {
  const $ = id => document.getElementById(id), form = $('breakeven');
  const money = (x, d = 0) => (x < 0 ? '−$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const nights = n => n === null ? 'Not possible' : n.toLocaleString('en-US') + (n > UNSOLD ? ' (more than went unsold)' : '');
  function update() {
    const ok = form.checkValidity();
    $('be-message').textContent = ok ? '' : `Enter 0 to ${UNSOLD.toLocaleString('en-US')} whole nights (all that went unsold), and a rate and cost from $0 to $1,000.`;
    $('be-results').hidden = !ok;
    if (!ok) return;
    const s = scenario(+$('be-nights').value, +$('be-rate').value, +$('be-cost').value);
    $('be-answer').textContent = Math.round(s.result) === 0 ? 'The hotel breaks even' : `The hotel ${s.result > 0 ? 'makes' : 'loses'} ${money(Math.abs(s.result))}`;
    $('be-figures').innerHTML = [['Rate needed to break even', s.minimumRate === null ? 'Not possible' : money(s.minimumRate, 2)], ['Nights needed to break even', nights(s.breakEvenNights)], ['Nights needed to reach budget', nights(s.budgetNights)]]
      .map(([t, v]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join('');
  }
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('input', update);
  form.hidden = false; update();
}
