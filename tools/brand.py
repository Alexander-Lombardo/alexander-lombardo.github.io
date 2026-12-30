"""Draws everything in brand/ and favicon.ico: the AL mark, the browser icons and the share image.

The upright stroke is both the right leg of the A and the stem of the L.
Run from the repository root: python3 tools/brand.py
The PNG files are rendered with headless Google Chrome (macOS path below).
"""
import pathlib, struct, subprocess, tempfile

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
INK, ACCENT, WHITE = "#16212e", "#1d4f9e", "#ffffff"
MARK = "M0 60 28 4H40V52H64V60H32V48H15.4L9.4 60ZM19.4 40H32V16.4Z"
# The icon version sits on whole pixels at 16px, so it stays sharp in a browser tab.
ICON = "M6 52 29 12H40V44H58V52H32V42H21.75L16 52ZM25.2 36H32V24.2Z"

root = pathlib.Path(__file__).resolve().parent.parent
brand = root / "brand"


def svg(path, fill, tile=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">{tile}'
            f'<path fill="{fill}" fill-rule="evenodd" d="{path}"/></svg>\n')


def tile(radius):
    return f'<rect width="64" height="64" rx="{radius}" fill="{ACCENT}"/>'


def png(html, width, height):
    """Returns the PNG bytes of a page, with a transparent background where the page has none."""
    with tempfile.TemporaryDirectory() as tmp:
        page, out = pathlib.Path(tmp, "page.html"), pathlib.Path(tmp, "out.png")
        page.write_text(html)
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                        "--allow-file-access-from-files", "--default-background-color=00000000",
                        f"--user-data-dir={tmp}/profile", f"--window-size={width},{height}",
                        "--virtual-time-budget=2000", f"--screenshot={out}", page.as_uri()],
                       check=True, capture_output=True)
        return out.read_bytes()


def icon(size, radius=6):
    return png(f"<style>body{{margin:0}}svg{{display:block;width:{size}px;height:{size}px}}</style>"
               f"{svg(ICON, WHITE, tile(radius))}", size, size)


def ico(images):
    """Packs PNG images, given as {size: bytes}, into one .ico file."""
    head, body, offset = struct.pack("<HHH", 0, 1, len(images)), b"", 6 + 16 * len(images)
    for size, data in images.items():
        head += struct.pack("<BBBBHHII", size, size, 0, 0, 1, 32, len(data), offset + len(body))
        body += data
    return head + body


(brand / "logo.svg").write_text(svg(MARK, INK))
(brand / "logo-light.svg").write_text(svg(MARK, WHITE))
(brand / "icon.svg").write_text(svg(ICON, WHITE, tile(6)))

icons = {size: icon(size) for size in (16, 32, 48)}
(root / "favicon.ico").write_bytes(ico(icons))
(brand / "icon-32.png").write_bytes(icons[32])
(brand / "icon-48.png").write_bytes(icons[48])
(brand / "apple-touch-icon.png").write_bytes(icon(180, 0))

(brand / "share-card.png").write_bytes(png(f"""<!doctype html><meta charset="utf-8"><style>
@font-face{{font-family:PS;src:url({(root / "stylesheets/fonts/public-sans.woff2").as_uri()});font-weight:100 900}}
body{{box-sizing:border-box;width:1200px;height:630px;margin:0;padding:68px 76px;display:flex;flex-direction:column;
justify-content:space-between;background:{INK};color:#fff;font:400 32px/1.4 PS}}
.name{{display:flex;align-items:center;gap:20px;font-size:34px;font-weight:600;letter-spacing:-.01em}}.name svg{{width:62px}}
h1{{margin:0 0 0 -5px;font-size:80px;font-weight:600;line-height:1.08;letter-spacing:-.032em;text-wrap:balance}}
p{{margin:0;padding-top:28px;border-top:2px solid #7f8a98;color:#d8dee5}}</style>
<div class="name">{svg(MARK, WHITE)}Alexander Lombardo</div>
<h1>Finance graduate focused on budgeting, valuation and reconciliation</h1>
<p>alexanderhlombardo.com</p>""", 1200, 630))
