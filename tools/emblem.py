"""Draws the emblem in brand/ (bell curve into an option payoff). Run from the repository root."""
import math

BASE, STRIKE = 652, 576
THEMES = {
    "dark": dict(ink="#eef1f6", mid="#a3b0c2", grid="#2b323d", teal="#4fb8a6", slate="#8794ad", orange="#e8833a", pale=".10", op=".42"),
    "light": dict(ink="#14233a", mid="#5b6b80", grid="#c3ccd6", teal="#2f9484", slate="#5b6b86", orange="#b05e1c", pale=".09", op=".42"),
}


def bell():
    pts = []
    for i in range(121):
        x = 226 + (STRIKE - 226) * i / 120
        y = BASE - 238 * math.exp(-.5 * ((x - 416) / 62.6) ** 2)
        y += 9 * max(0, (x - 500) / 76) ** 3      # settle exactly on the strike
        pts.append(f"{x:.1f} {min(y, BASE):.1f}")
    return "M" + "L".join(pts)


def ticks(step, inner, skip=0):
    out = ""
    for deg in range(0, 360, step):
        if skip and deg % skip == 0:
            continue
        s, c = math.sin(math.radians(deg)), math.cos(math.radians(deg))
        out += f"M{512+380*s:.1f} {512-380*c:.1f}L{512+inner*s:.1f} {512-inner*c:.1f}"
    return out


def draw(theme, small=False):
    t = THEMES[theme]

    line = lambda d, w, c="ink", x="": f'<path d="{d}" stroke="{t[c]}" stroke-width="{w}" {x}/>'
    ring = lambda x, y, r, w, c="ink": f'<circle cx="{x}" cy="{y}" r="{r}" stroke="{t[c]}" stroke-width="{w}"/>'
    dot = lambda x, y, r, c="ink": f'<circle cx="{x}" cy="{y}" r="{r}" fill="{t[c]}"/>'
    fan = lambda y: f"M240 650C380 650 440 {y} 567 {y}"
    under = lambda y: fan(y) + f"L600 {y}V{BASE}H240Z"
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{"108 108 808 808" if small else "84 84 856 856"}" fill="none">',
         f'<clipPath id="b"><path d="{bell()}L226 {BASE}Z"/></clipPath><clipPath id="c"><circle cx="512" cy="512" r="319"/></clipPath>']
    if not small:
        g = "".join(f"M{512+64.3*i:.1f} 190V834M190 {512+64.1*i:.1f}H834" for i in range(-4, 5))
        o.append(line(g, 1.2, "grid", 'clip-path="url(#c)"'))
    # shaded areas under the curve
    o.append(f'<g clip-path="url(#b)"><path d="M226 400H580V{BASE}H226Z" fill="{t["mid"]}" opacity="{t["pale"]}"/>'
             f'<path d="M226 400H351V{BASE}H226Z" fill="{t["teal"]}" opacity="{t["op"]}"/>'
             f'<path d="{under(490)}" fill="{t["teal"]}" opacity=".2"/>'
             f'<path d="{under(553.5)}" fill="{t["slate"]}" opacity=".32"/>'
             f'<path d="M480 400H580V{BASE}H480Z" fill="{t["slate"]}" opacity=".34"/></g>')
    if small:
        o += [ring(512, 512, 385, 26), line(ticks(30, 322), 15), line(f"M226 {BASE}H777M{STRIKE} 360V728", 10),
              line(bell() + "L770 423", 27, x='stroke-linejoin="round"'),
              ring(STRIKE, BASE, 46, 13, "teal"), dot(STRIKE, BASE, 27, "orange")]
        return "".join(o) + "</svg>\n"
    o += [ring(512, 512, 395, 2.6), ring(512, 512, 380, 3), ring(512, 512, 330, 3), ring(512, 512, 319, 2),
          line(ticks(2, 367, 10), 1.7), line(ticks(10, 346, 30), 2.2), line(ticks(30, 342), 3.4),
          line("M512 92V117M512 907V932M92 512H117M907 512H932", 2.4)]
    o.append(line("M240 650C370 650 410 530 472 492", 1.4, "mid"))
    for y, end in ((490, 723.5), (521.5, 685), (553.5, 647)):
        o.append(line(fan(y) + f"A{end-567} {BASE-y} 0 0 1 {end} {BASE}", 1.4, "mid"))
    o.append(line(fan(584.5) + "Q596 584.5 616 602", 1.4, "mid"))
    o.append(line("M351 461V652M416 366V652M480 461V652", 1.8, "mid"))
    o.append(line("M667 518.5L756 414M752 410.500L760 417.500M635 608.500L780 437M776 433.500L784 440.500M631 602L639 612", 1.4, "mid"))
    o.append(line(f"M226 {BASE}H777M{STRIKE} 360V728", 2.4))
    o.append(line(bell() + "L770 423", 5, x='stroke-linejoin="round"') + line("M770 423L787 403", 2.2))
    o += [dot(351, 461, 3.4, "mid"), dot(416, 366, 3.4, "mid"), dot(480, 461, 3.4, "mid"), dot(787, 403, 3.4),
          dot(351, 512, 6), dot(416, 414, 6), dot(480, 512, 6), dot(770, 423, 6),
          ring(STRIKE, BASE, 32, 2, "orange"), ring(STRIKE, BASE, 16, 2.4, "teal"), dot(STRIKE, BASE, 8.5), dot(STRIKE, BASE, 6.4, "orange")]
    return "".join(o) + "</svg>\n"


for theme in THEMES:
    open(f"brand/emblem-{theme}.svg", "w").write(draw(theme))
open("brand/logo-light.svg", "w").write(draw("dark", small=True))
open("brand/logo.svg", "w").write(draw("light", small=True))
small = draw("dark", small=True)
inner = small[small.index(">") + 1:small.rindex("</svg>")]
open("brand/icon.svg", "w").write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="108 108 808 808" fill="none">'
                                  '<circle cx="512" cy="512" r="400" fill="#0a0b0d"/>' + inner + "</svg>\n")
