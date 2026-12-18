/* Deal Check, browser version.
 *
 * The same underwriting model as the Python tool (underwrite.py, amortize.py,
 * assumptions.py), written again in JavaScript so it can run on a static page.
 * The model half of this file has no page code in it and is checked against
 * the Python results (see the sample button and the project's tests).
 */

// ---------------------------------------------------------------- assumptions

const FINANCING = {
  owner:    { key: "owner", label: "Owner-occupant", down: 0.05, rate: 6.75, years: 30,
              ownerOccupied: true, closing: 0.03, pmi: 0.006 },
  investor: { key: "investor", label: "Investor", down: 0.25, rate: 7.25, years: 30,
              ownerOccupied: false, closing: 0.03, pmi: 0.006 },
};

const OPERATING = {
  vacancy: 0.07, insurance: 0.0055, waterSewerPerUnit: 600, trashPerUnit: 300,
  maintenance: 0.08, management: 0.08, capexReserve: 0.05,
  rentGrowth: 0.025, expenseGrowth: 0.03,
};

function investorProfile(stateRate) {
  return { holdYears: 10, fed: 0.24, state: stateRate, capGainsFed: 0.15, capGainsState: stateRate,
           recapture: 0.25, improvementRatio: 0.80, depreciationYears: 27.5,
           sellingCosts: 0.06, baseHurdle: 0.10 };
}

const RISK_PREMIA = [
  ["unsafe_neighborhood", 0.015, "High-crime neighborhood"],
  ["marginal_neighborhood", 0.0075, "Neighborhood safety below the national average"],
  ["weak_submarket", 0.015, "Nearby rents more than 15% below the citywide median"],
  ["thin_comps", 0.010, "Fewer than 5 comparable rentals behind the rent estimate"],
  ["pre_1920", 0.010, "Built before 1920: older systems and structure"],
  ["small_building", 0.010, "Under 3 units: one vacancy removes a third or more of the rent"],
  ["needs_work", 0.010, "Deferred maintenance"],
  ["rent_unverified", 0.005, "No rent in place; income is entirely estimated"],
];

function assessRisk(flags, base) {
  const items = RISK_PREMIA.filter(([key]) => flags[key])
    .map(([key, premium, label]) => ({ key, premium, label }));
  const total = items.reduce((s, i) => s + i.premium, 0);
  return { base, items, rate: base + total };
}

// ---------------------------------------------------------------- the model

function schedule(loan, annualRatePct, years) {
  const r = annualRatePct / 100 / 12, n = years * 12;
  const pmt = r ? loan * r / (1 - Math.pow(1 + r, -n)) : loan / n;
  const rows = [];
  let bal = loan;
  for (let m = 1; m <= n; m++) {
    const interest = bal * r;
    let principal = pmt - interest, payment = pmt;
    if (m === n) { principal = bal; payment = principal + interest; }
    bal -= principal;
    rows.push({ payment, principal, interest, balance: Math.max(bal, 0) });
  }
  return rows;
}

function operatingStatement({ year, unitRents, totalUnits, price, taxRate, op }) {
  const growth = Math.pow(1 + op.rentGrowth, year - 1);
  const expenseGrowth = Math.pow(1 + op.expenseGrowth, year - 1);
  const gpr = unitRents.reduce((a, b) => a + b, 0) * 12 * growth;
  const vacancy = gpr * op.vacancy;
  const egi = gpr - vacancy;
  const propertyTax = price * taxRate * expenseGrowth;
  const insurance = price * op.insurance * expenseGrowth;
  const water = op.waterSewerPerUnit * totalUnits * expenseGrowth;
  const trash = op.trashPerUnit * totalUnits * expenseGrowth;
  const maintenance = egi * op.maintenance, management = egi * op.management;
  const capex = egi * op.capexReserve;
  const expenses = propertyTax + insurance + water + trash + maintenance + management + capex;
  return { gpr, vacancy, egi, propertyTax, insurance, water, trash, maintenance, management,
           capex, expenses, noi: egi - expenses };
}

function pv(flows, rate) {
  return flows.reduce((s, cf, i) => s + cf / Math.pow(1 + rate, i + 1), 0);
}

function irr(flows) {
  const npvAt = r => flows.reduce((s, cf, i) => s + cf / Math.pow(1 + r, i), 0);
  let lo = -0.99, hi = 2.0, fLo = npvAt(lo);
  if (fLo * npvAt(hi) > 0) return null;
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2, fMid = npvAt(mid);
    if (Math.abs(fMid) < 1e-7) return mid;
    if (fLo * fMid < 0) hi = mid; else { lo = mid; fLo = fMid; }
  }
  return (lo + hi) / 2;
}

function underwrite({ price, unitRents, fin, discountRate, taxRate, inv, op }) {
  const market = unitRents.filter(Boolean).slice().sort((a, b) => b - a);
  const units = market.length;
  const rented = fin.ownerOccupied ? market.slice(1) : market;   // owner takes the largest unit
  const loan = price * (1 - fin.down), down = price - loan, closing = price * fin.closing;
  const equity = down + closing;
  const rows = schedule(loan, fin.rate, fin.years);
  const stmt = (year, rents) =>
    operatingStatement({ year, unitRents: rents, totalUnits: units, price, taxRate, op });

  const yearOne = stmt(1, rented);
  const capRate = stmt(1, market).noi / price;      // the building's cap rate, fully rented
  const exitCap = capRate > 0.02 ? capRate : 0.07;
  const depreciation = price * inv.improvementRatio / inv.depreciationYears;
  const ordinary = inv.fed + inv.state;

  const flows = [];
  for (let year = 1; year <= inv.holdYears; year++) {
    const months = rows.slice((year - 1) * 12, year * 12);
    const principal = months.reduce((s, m) => s + m.principal, 0);
    const interest = months.reduce((s, m) => s + m.interest, 0);
    const balance = months[months.length - 1].balance;
    const pmi = (fin.down >= 0.20 || balance <= 0.78 * price) ? 0 : loan * fin.pmi;
    const s = year === 1 ? yearOne : stmt(year, rented);
    const debtService = principal + interest + pmi;
    const btcf = s.noi - debtService;
    const tax = (s.noi - interest - depreciation) * ordinary;
    flows.push({ year, noi: s.noi, debtService, interest, btcf, incomeTax: tax,
                 atcf: btcf - tax, balance });
  }

  const last = flows[flows.length - 1];
  const sale = stmt(inv.holdYears + 1, market).noi / exitCap;
  const costs = sale * inv.sellingCosts;
  const accumulated = Math.min(price * inv.improvementRatio, depreciation * inv.holdYears);
  const recapture = accumulated * inv.recapture;
  const gain = (sale - costs) - (price - accumulated);
  const gainsTax = Math.max(0, gain - accumulated) * (inv.capGainsFed + inv.capGainsState);
  const proceeds = sale - costs - last.balance - recapture - gainsTax;

  const atcf = flows.map(f => f.atcf);
  const total = atcf.slice(0, -1).concat(atcf[atcf.length - 1] + proceeds);
  const dealIrr = irr([-equity].concat(total));
  const pvEquity = pv(atcf, discountRate) + proceeds / Math.pow(1 + discountRate, inv.holdYears);

  // An owner-occupant stops paying rent elsewhere; that saving counts for them.
  const imputed = fin.ownerOccupied ? market[0] * 12 : 0;
  let judgedIrr = dealIrr;
  if (fin.ownerOccupied) {
    judgedIrr = irr([-equity].concat(
      total.map((t, i) => t + imputed * Math.pow(1 + op.rentGrowth, i))));
  }
  let saved = 0;
  for (let y = 1; y <= inv.holdYears; y++) {
    saved += imputed * Math.pow(1 + op.rentGrowth, y - 1) / Math.pow(1 + discountRate, y);
  }

  return {
    fin, price, units, loan, equity, monthlyPayment: rows[0].payment, yearOne, flows,
    disposal: { sale, costs, payoff: last.balance, taxes: recapture + gainsTax, proceeds },
    capRate, dscr: yearOne.noi / flows[0].debtService,
    irr: dealIrr, judgedIrr, npv: pvEquity - equity, judgedNpv: pvEquity - equity + saved,
    clears: judgedIrr !== null && judgedIrr >= discountRate,
  };
}

function maxOfferPrice({ asking, hurdle, ...rest }) {
  const gap = price => underwrite({ price, discountRate: hurdle, ...rest }).judgedNpv;
  let lo = asking * 0.05, hi = asking * 4;
  if (gap(lo) < 0 || gap(hi) > 0) return null;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (gap(mid) < 0) hi = mid; else lo = mid;
  }
  return Math.round(lo / 100) * 100;
}

function sensitivity({ unitRents, op, ...rest }) {
  const rentSteps = [-0.20, -0.10, 0, 0.10, 0.20], vacancySteps = [0.05, 0.07, 0.10, 0.15];
  return { rentSteps, rows: vacancySteps.map(vacancy => ({
    vacancy,
    irrs: rentSteps.map(step => underwrite({
      unitRents: unitRents.map(r => r * (1 + step)), op: { ...op, vacancy }, ...rest }).irr),
  })) };
}

function dealCheck(input) {
  const inv = investorProfile(input.stateRate);
  const units = input.rents.length;
  const risk = assessRisk({
    unsafe_neighborhood: input.safety === "high",
    marginal_neighborhood: input.safety === "below",
    weak_submarket: input.weakSubmarket, thin_comps: input.thinComps,
    pre_1920: !!input.yearBuilt && input.yearBuilt < 1920,
    small_building: units < 3, needs_work: input.needsWork,
    rent_unverified: !input.rentInPlace,
  }, inv.baseHurdle);
  const common = { unitRents: input.rents, taxRate: input.tax / input.price, inv, op: OPERATING };
  const runs = {}, offers = {};
  for (const key of Object.keys(FINANCING)) {
    runs[key] = underwrite({ price: input.price, fin: FINANCING[key], discountRate: risk.rate, ...common });
    offers[key] = maxOfferPrice({ asking: input.price, hurdle: risk.rate, fin: FINANCING[key], ...common });
  }
  const grid = sensitivity({ price: input.price, fin: FINANCING.investor, discountRate: risk.rate, ...common });
  return { input, risk, runs, offers, grid, hold: inv.holdYears };
}

// ---------------------------------------------------------------- links

function addressFromLink(link) {
  link = (link || "").trim();
  if (!/^https?:/i.test(link)) return link;
  const realtor = link.match(/realestateandhomes-detail\/([^\/?]+)/);
  if (realtor) {
    const parts = realtor[1].split("_").map(p => p.replace(/-/g, " ")).filter(p => !/^M\d[\d ]*$/.test(p));
    return parts.slice(0, 2).join(", ") + (parts.length > 2 ? " " + parts.slice(2, 4).join(" ") : "");
  }
  const other = link.match(/\/(?:homedetails|home|homes)\/([^\/?]+)/);
  const slug = other ? other[1] : link.replace(/\/+$/, "").split("/").pop();
  return slug.replace(/-/g, " ");
}

if (typeof module !== "undefined") {
  module.exports = { dealCheck, underwrite, maxOfferPrice, schedule, irr, addressFromLink,
                     FINANCING, OPERATING, investorProfile };
}

// ---------------------------------------------------------------- the page

if (typeof document !== "undefined") {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const money = v => v === null || v === undefined ? "n/a"
    : (v < 0 ? "-$" : "$") + Math.abs(Math.round(v)).toLocaleString("en-US");
  const pct = (v, d = 1) => v === null || v === undefined ? "n/a" : (v * 100).toFixed(d) + "%";
  const table = pairs => "<table>" + pairs.map(([label, value, total]) =>
    `<tr${total ? " class='total'" : ""}><td>${esc(label)}</td><td class='n'>${value}</td></tr>`).join("") + "</table>";

  function render(r) {
    const inp = r.input, inv = r.runs.investor, own = r.runs.owner, hurdle = r.risk.rate;
    const y = inv.yearOne, c = inv.flows[0], d = inv.disposal, offer = r.offers.investor;
    const gap = inv.irr === null ? null : inv.irr - hurdle;

    let line, detail;
    if (inv.irr === null) {
      line = "No return can be calculated at this price"; detail = "The cash flows never repay the cash invested.";
    } else {
      line = inv.clears ? "Clears its required return at this price" : "Does not clear its required return at this price";
      detail = `An investor's return of ${pct(inv.irr)} is ${Math.abs(gap * 100).toFixed(1)} points `
        + `${gap >= 0 ? "above" : "below"} the ${pct(hurdle, 2)} this property has to earn.`;
    }
    let offerNote = "no price in range clears it";
    if (offer) {
      const diff = offer / inp.price - 1;
      detail += ` The numbers work at ${money(offer)} or less, ${Math.abs(diff * 100).toFixed(0)}% ${diff < 0 ? "below" : "above"} this price.`;
      offerNote = `${diff >= 0 ? "+" : ""}${(diff * 100).toFixed(0)}% against the price`;
    }

    const tiles = [
      ["Price", money(inp.price), `${money(inp.price / inp.rents.length)} a unit`],
      ["Required return", pct(hurdle, 2), `10% base + ${r.risk.items.length} risk premia`],
      ["Investor return (IRR)", pct(inv.irr), `cap rate ${pct(inv.capRate)}`],
      ["Maximum offer price", money(offer), offerNote],
    ].map(([a, b, n]) => `<div class='tile'><small>${a}</small><b>${b}</b><em>${n}</em></div>`).join("");

    const shown = run => run.judgedIrr !== null && run.judgedIrr > 0.5 ? "over 50%" : pct(run.judgedIrr);
    const cls = run => run.clears ? "good" : "bad";
    const ways = [
      ["Loan terms", f => `${(f.fin.down * 100).toFixed(0)}% down, ${f.fin.rate}%`],
      ["Cash needed to close", f => money(f.equity)],
      ["Monthly loan payment", f => money(f.monthlyPayment)],
      ["Before-tax cash flow, year 1", f => money(f.flows[0].btcf)],
      ["Debt service coverage", f => f.dscr.toFixed(2)],
      [`Return (IRR, ${r.hold} years, after tax)`, f => `<b class='${cls(f)}'>${shown(f)}</b>`],
    ].map(([label, fn]) => `<tr><td>${label}</td><td class='n'>${fn(own)}</td><td class='n'>${fn(inv)}</td></tr>`).join("");

    const riskRows = [["Base required return", pct(r.risk.base, 2)]]
      .concat(r.risk.items.map(i => [i.label, "+" + pct(i.premium, 2)]))
      .concat([["Required return for this property", pct(hurdle, 2), true]]);

    const head = r.grid.rentSteps.map(s => `<th class='n'>${s ? (s > 0 ? "+" : "") + (s * 100).toFixed(0) + "%" : "as entered"}</th>`).join("");
    const body = r.grid.rows.map(row => `<tr><td>${(row.vacancy * 100).toFixed(0)}% vacancy</td>`
      + row.irrs.map(v => `<td class='n ${v !== null && v >= hurdle ? "ok" : "no"}'>${pct(v)}</td>`).join("") + "</tr>").join("");

    const facts = [`${inp.rents.length} unit${inp.rents.length > 1 ? "s" : ""}`];
    if (inp.yearBuilt) facts.push(`built ${inp.yearBuilt}`);
    facts.push(`rent ${inp.rents.map(money).join(" + ")} a month`);

    $("report").innerHTML = `<div class="sheet">
<div class="tag"><b>Deal Check</b>Multifamily underwriting<br>${new Date().toISOString().slice(0, 10)}</div>
<h1>${esc(inp.address || "Property")}</h1>
<div class="sub">${esc(facts.join(" · "))}</div>
<div class="verdict ${inv.clears ? "yes" : "no"}"><p>${line}<span>${detail}</span></p></div>
<div class="tiles">${tiles}</div>
<div class="cols"><div>
<h2>Year-one operating statement</h2>${table([
      ["Gross potential rent", money(y.gpr)], ["Vacancy and credit loss", money(-y.vacancy)],
      ["Effective gross income", money(y.egi), true], ["Property tax", money(-y.propertyTax)],
      ["Insurance", money(-y.insurance)], ["Water and sewer", money(-y.water)],
      ["Trash and common areas", money(-y.trash)], ["Maintenance", money(-y.maintenance)],
      ["Management", money(-y.management)], ["Capital reserve", money(-y.capex)],
      ["Net operating income (NOI)", money(y.noi), true]])}
<h2>From NOI to the investor's pocket</h2>${table([
      ["NOI, year 1", money(c.noi)], ["Debt service (loan payments)", money(-c.debtService)],
      ["Before-tax cash flow", money(c.btcf), true], ["Income tax (after depreciation)", money(-c.incomeTax)],
      ["After-tax cash flow, year 1", money(c.atcf), true],
      [`Sale price, end of year ${r.hold}`, money(d.sale)],
      ["Selling costs and loan payoff", money(-(d.costs + d.payoff))], ["Tax on the sale", money(-d.taxes)],
      ["After-tax sale proceeds", money(d.proceeds), true]])}
</div><div>
<h2>Two ways to buy it</h2>
<table><tr><th></th><th class='n'>Owner-occupant</th><th class='n'>Investor</th></tr>${ways}</table>
<p class="fine">The owner-occupant lives in the largest unit, and that return counts the rent no longer
paid elsewhere. With 5% down the equity is small, so read the cash flow line before the percentage.</p>
<h2>Why the required return is ${pct(hurdle, 2)}</h2>${table(riskRows)}
<h2>If rent or vacancy is different</h2>
<table class="grid"><tr><th>Rent</th>${head}</tr>${body}</table>
<p class="fine">Investor return. Shaded cells clear the ${pct(hurdle, 2)} required return.</p>
</div></div>
<footer>Assumes 7% vacancy, rent growing 2.5% and expenses 3% a year, a ${r.hold}-year hold, and a sale at the
same cap rate the building was bought at. Rents and tax are the figures entered above. An estimate for
illustration; not investment, tax or legal advice, and not an appraisal.</footer></div>`;
    $("report").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function read() {
    const numbers = s => String(s).split(/[,\s]+/).map(x => parseFloat(x.replace(/[$]/g, ""))).filter(x => x > 0);
    const price = numbers($("price").value)[0], rents = numbers($("rents").value), tax = numbers($("tax").value)[0];
    const problems = [];
    if (!price) problems.push("the price");
    if (!rents.length) problems.push("a monthly rent for each unit");
    if (!tax) problems.push("the yearly property tax");
    if (problems.length) { $("error").textContent = "Please enter " + problems.join(", ") + "."; return null; }
    $("error").textContent = "";
    return {
      address: $("address").value.trim() || addressFromLink($("link").value), price, rents, tax,
      yearBuilt: parseInt($("year").value, 10) || null,
      stateRate: (parseFloat($("state").value) || 0) / 100,
      rentInPlace: $("inplace").checked, needsWork: $("work").checked,
      weakSubmarket: $("weak").checked, thinComps: $("thin").checked, safety: $("safety").value,
    };
  }

  $("link").addEventListener("input", () => {
    const link = $("link").value.trim(), ok = /^https?:\/\//i.test(link);
    if (ok) $("address").value = addressFromLink(link);
    $("open").hidden = !ok;
    if (ok) $("open").href = link;
  });
  $("form").addEventListener("submit", e => { e.preventDefault(); const input = read(); if (input) render(dealCheck(input)); });
  $("sample").addEventListener("click", () => {
    const fill = { link: "", address: "132 4th Ave, Albany, NY 12202", price: "224900", rents: "2000, 2000",
                   tax: "6297.20", year: "1892", state: "6" };
    for (const [id, value] of Object.entries(fill)) $(id).value = value;
    $("inplace").checked = true; $("weak").checked = true; $("thin").checked = false;
    $("work").checked = false; $("safety").value = "below"; $("open").hidden = true;
    render(dealCheck(read()));
  });
}
