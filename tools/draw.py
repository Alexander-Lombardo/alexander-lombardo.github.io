"""Draws the small-square charts in images/. Run from the repository root: python3 tools/draw.py"""
import csv, json, math, re

STEP, SIZE = 10, 8.4
COLORS = {"b": "#8fb4ff", "w": "#e9ebef", "g": "#707783"}


def save(name, cols, rows, cells):
    """cells maps (column, row from the top) to a color key."""
    box = lambda c, r: f"M{c*STEP+.8:g} {r*STEP+.8:g}h{SIZE}v{SIZE}h-{SIZE}z"
    blank = "".join(box(c, r) for c in range(cols) for r in range(rows))
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {cols*STEP} {rows*STEP}">',
           "<style>@media (prefers-reduced-motion:no-preference){g path{animation:a .35s both}}"
           "@keyframes a{from{opacity:0}}</style>",
           f'<path fill="#17191d" d="{blank}"/><g>']
    for c in range(cols):
        for key, color in COLORS.items():
            d = "".join(box(c, r) for r in range(rows) if cells.get((c, r)) == key)
            if d:
                out.append(f'<path fill="{color}" style="animation-delay:{c*.6/cols:.2f}s" d="{d}"/>')
    open(f"images/{name}.svg", "w").write("".join(out) + "</g></svg>\n")


def hotel():
    # One row is $10,000, from +$200,000 at the top to -$150,000 at the bottom.
    page = open("projects/hotel-fpa/index.html").read()
    steps = re.findall(r'<li class="(\w+)">.*?--from:(-?\d+);--to:(-?\d+)', page, re.S)
    assert len(steps) == 7
    cells = {}
    for i, (kind, a, b) in enumerate(steps):
        low, high = sorted((int(a), int(b)))
        for r in range(35):
            if low <= 200000 - (r + .5) * 10000 <= high:
                for c in range(4):
                    cells[2 + i * 5 + c, r] = {"total": "w", "loss": "b", "gain": "g"}[kind]
    save("hotel", 38, 35, cells)


def underwriting():
    # Each block is one case; one filled square is one percentage point of return.
    page = open("projects/underwriting-sample.html").read()
    grid = page.split("<table class='grid'>")[1].split("</table>")[0]
    cases = re.findall(r"<td class='n (no|ok)'>([\d.]+)%", grid)
    assert len(cases) == 20
    cells = {}
    for i, (verdict, value) in enumerate(cases):
        row, col = divmod(i, 5)
        for n in range(round(float(value))):
            cells[1 + col * 7 + n % 6, 2 + row * 8 + 4 - n // 6] = "b" if verdict == "ok" else "g"
    save("underwriting", 36, 33, cells)


def options():
    # Illustration: Black-Scholes call value with zero interest (white) over the payoff at expiry (blue).
    cdf = lambda z: .5 * (1 + math.erf(z / math.sqrt(2)))
    cells, strike, vol = {}, 18, .45
    for c in range(38):
        price = c + .5
        d = (math.log(price / strike) + vol * vol / 2) / vol
        value = price * cdf(d) - strike * cdf(d - vol)
        cells[c, 30 - round(max(price - strike, 0))] = "b"
        top = 28 - round(value)
        if (c, top) not in cells:
            cells[c, top] = "w"
    save("options", 38, 35, cells)


def filings():
    # One bar is one supermarket chain, highest to lowest; one row is 0.4 points of operating margin.
    margins = []
    for c in json.load(open("projects/filings/data.json"))["companies"]:
        if c["general"]:
            continue
        i = next(i for i, e in enumerate(c["years"]) if "2025-07" <= e < "2026-07")
        margins.append((c["values"]["opinc"][i] / c["values"]["revenue"][i] * 100, c["id"]))
    assert len(margins) == 9
    cells = {}
    for i, (margin, name) in enumerate(sorted(margins, reverse=True)):
        for n in range(max(1, round(abs(margin) / .4))):
            for c in range(3):
                cells[1 + i * 4 + c, 20 - n if margin > 0 else 21 + n] = "b" if name == "KR" else "w"
    save("filings", 37, 34, cells)


def micron():
    # One row is $2 billion of quarterly revenue.
    cells = {}
    data = list(csv.DictReader(open("data/micron-quarterly-revenue.csv")))
    for i, q in enumerate(data):
        for n in range(max(1, round(float(q["revenue_usd_billions"]) / 2))):
            for c in range(2):
                cells[i * 3 + c, 32 - n] = "b" if q["quarter_end"] > "2025-11" else "w"
    save("micron", len(data) * 3 - 1, 33, cells)


for draw in (hotel, underwriting, options, filings, micron):
    draw()
