"""Run with python3 build.py. Standard library only. All data is fictional."""
from pathlib import Path
from html import escape
import csv
import sqlite3

base = Path(__file__).resolve().parent
db = sqlite3.connect(':memory:')
db.row_factory = sqlite3.Row
db.executescript("""
CREATE TABLE hotel(reference TEXT PRIMARY KEY, posted TEXT, kind TEXT, amount_cents INTEGER);
CREATE TABLE processor(settlement_id TEXT PRIMARY KEY, reference TEXT, settled TEXT, amount_cents INTEGER);
""")
for table in ['hotel', 'processor']:
    with (base / (table + '.csv')).open(newline='') as f:
        rows = csv.reader(f)
        assert next(rows) == [row[1] for row in db.execute('PRAGMA table_info(' + table + ')')]
        db.executemany('INSERT INTO ' + table + ' VALUES (?,?,?,?)', rows)
    assert not db.execute("SELECT * FROM " + table + " WHERE typeof(amount_cents) <> 'integer' OR reference = ''").fetchone()

query = (base / 'reconcile.sql').read_text()
results = [dict(row) for row in db.execute(query)]
CLOSE, NEXT = '2026-11-30', '2026-12-01'

# reference: (what happened, who to ask, next check, why it ranks here), in the order I would chase them
review = {
    'TX0035': ('One sale, settled twice', 'Payments team', 'Compare both settlement IDs with the signed receipt.',
               'The guest may have paid twice, and a duplicate charge can turn into a dispute. Match both settlements, S2035 and S2036, to the signed receipt before refunding one.'),
    'TX0106': ('Refund never settled', 'Guest services', 'Verify the refund status before issuing a second credit.',
               'A guest may still be waiting for this money. Confirm the status with the processor before anyone issues a second refund.'),
    'TX0510': ('Settlement with no hotel entry', 'Accounting', 'Find the guest and stay behind the charge, or a mistyped reference.',
               'A card was charged $45 and the hotel has no record of why. It may be a mistyped reference, or a guest charged by mistake. Find the stay behind it before posting it to revenue.'),
    'TX0210': ('Sale never settled', 'Night auditor', 'Check capture status and later settlement batches.',
               'The sale was nine days old at close, so this is not a normal overnight delay. Check whether the charge was ever captured. If it was not, the hotel has not been paid.'),
    'TX0079': ('Settled for less than the sale', 'Front desk', 'Compare receipt, authorization and final capture.',
               'The hotel posted $215 and the card settled $155. The receipt will show which side is wrong.'),
    'TX0300': ('Sale settled on December 1', 'Night auditor', 'Confirm it settles in the next batch.', ''),
}


def money(cents, sign=False):
    prefix = '−' if cents < 0 else '+' if sign and cents > 0 else ''
    return f'{prefix}${abs(cents) // 100:,}.{abs(cents) % 100:02}'


def whole(cents, sign=False):
    assert cents % 100 == 0
    return money(cents, sign)[:-3]


def batch(as_of):
    """Totals and open items at one date, after proving that they agree."""
    rows = [x for x in results if x['as_of'] == as_of]
    items = {x['reference']: x for x in rows if x['finding'] != 'Matched'}
    book = db.execute('SELECT sum(amount_cents) FROM hotel WHERE posted <= ?', (as_of,)).fetchone()[0]
    card = db.execute('SELECT sum(amount_cents) FROM processor WHERE settled <= ?', (as_of,)).fetchone()[0]
    gap, gross = card - book, sum(abs(x['gap_cents']) for x in items.values())
    assert sum(x['gap_cents'] for x in items.values()) == gap
    assert sum(x['book_cents'] or 0 for x in rows) == book
    assert sum(x['card_cents'] or 0 for x in rows) == card
    # These checks guard the written case study against changes to its inputs.
    assert (gap, len(items), gross) == {CLOSE: (-10000, 6, 63000), NEXT: (8000, 5, 45000)}[as_of]
    print(as_of, 'book', money(book), 'settled', money(card), 'gap', money(gap), 'open', len(items), 'gross', money(gross))
    return book, card, gap, gross, items


book, card, gap, gross, items = batch(CLOSE)
book2, card2, gap2, gross2, items2 = batch(NEXT)
assert set(items) == set(review) and set(items) - set(items2) == {'TX0300'} and book == book2

# Chart: every difference on one scale, largest first, the late settlement in grey
bars = ''.join(
    f"""<li{' class="focus"' if ref in items2 else ''}><span>{ref}<small>{review[ref][0]}</small></span><span class="track" style="--from:0;--to:{x['gap_cents'] // 100}" aria-hidden="true"></span><strong>{whole(x['gap_cents'], True)}</strong></li>
        """ for ref, x in sorted(items.items(), key=lambda i: -abs(i[1]['gap_cents'])))
ticks = ''.join(f'<span style="--at:{v}">{whole(v * 100)}</span>' for v in (-200, 0, 200))
chart = f"""<figure class="chart">
        <figcaption>Six differences worth {whole(gross)} netted to a $100 gap<span>Card settlements less hotel ledger at the November 30 close, US dollars</span></figcaption>
        <ol class="hbars" style="--min:-200;--max:200;--label:230px;--amount:64px;--row:54px;--pad:15px">
        {bars}<li class="scale" aria-hidden="true"><span></span><span class="track">{ticks}</span></li>
        </ol>
        <p class="source">Grey cleared on December 1. Blue was still open. Simulated data.</p>
      </figure>"""


def line(ref):
    x, later = items[ref], items2.get(ref)
    side = lambda cents: 'none' if cents is None else money(cents)
    return f"""<tr><th scope="row">{ref}, {review[ref][0][0].lower() + review[ref][0][1:]}<small>Hotel {side(x['book_cents'])}, card {side(x['card_cents'])}</small></th><td>{money(x['gap_cents'], True)}</td><td>{money(later['gap_cents'], True) if later else 'cleared'}</td></tr>
            """


def ruled(label, a, b, sign=False):
    return f'<tr class="total"><th scope="row">{label}</th><td>{money(a, sign)}</td><td>{money(b, sign)}</td></tr>\n            '


statement = f"""<div class="table-scroll" tabindex="0" role="region" aria-label="Reconciliation of the hotel ledger to card settlements">
        <table class="data">
          <thead><tr><th scope="col">US dollars</th><th scope="col">Nov 30 close</th><th scope="col">Dec 1</th></tr></thead>
          <tbody>
            {ruled('Hotel ledger', book, book2)}<tr class="group"><th scope="rowgroup" colspan="3">Timing</th></tr>
            {line('TX0300')}<tr class="group"><th scope="rowgroup" colspan="3">Open items to investigate</th></tr>
            {''.join(line(ref) for ref in review if ref in items2)}{ruled('Card settlements', card, card2)}{ruled('Net difference', gap, gap2, True)}
          </tbody>
        </table>
      </div>"""
proof = f'Check: the six differences at close add up to <span class="nb">{whole(gap)}</span>, and to {whole(gross)} ignoring signs. The five left on December 1 add up to <span class="nb">{whole(gap2, True)}</span>, and to {whole(gross2)} ignoring signs.'
actions = '\n        '.join(
    f"<li><strong>{ref}, {whole(abs(items2[ref]['gap_cents']))}. {what}.</strong> {why}<br><span class=\"note\">Ask: {owner.lower()}</span></li>"
    for ref, (what, owner, _, why) in review.items() if ref in items2)


def between(start, end):
    a = query.index(start)
    return query[a:query.index(end, a) + len(end)]


excerpt = '\n'.join([between('book AS (', '),'), between('card AS (', '),'), '-- ...', between('    CASE', 'END AS finding')])

with (base / 'exceptions.csv').open('w', newline='') as f:
    writer = csv.writer(f, lineterminator="\n")
    writer.writerow([*results[0].keys(), 'owner', 'next_check'])
    for row in results:
        if row['finding'] != 'Matched':
            writer.writerow([*row.values(), *review[row['reference']][1:3]])
html = (base / 'template.html').read_text()
for mark, text in {'CHART': chart, 'STATEMENT': statement, 'PROOF': proof, 'ACTIONS': actions,
                   'EXCERPT': escape(excerpt), 'QUERY': escape(query)}.items():
    assert html.count(f'<!--{mark}-->') == 1
    html = html.replace(f'<!--{mark}-->', text)
(base / 'index.html').write_text(html)
