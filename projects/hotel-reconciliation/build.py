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
results = list(db.execute(query))
review = {
    'Sale missing': ('Night auditor', 'Check capture status and the next settlement batch.'),
    'Refund missing': ('Guest services', 'Verify the refund status before issuing a second credit.'),
    'Multiple settlements': ('Payments team', 'Compare both settlement IDs with the signed receipt.'),
    'Amount mismatch': ('Front desk', 'Compare receipt, authorization and final capture.'),
    'Processor only': ('Accounting', 'Search for a missing or mistyped hotel reference.'),
}

def money(cents, sign=False):
    if cents is None:
        return '—'
    prefix = '−' if cents < 0 else '+' if sign and cents > 0 else ''
    return f'{prefix}${abs(cents) // 100:,}.{abs(cents) % 100:02}'

def panel(as_of, title):
    batch = [x for x in results if x['as_of'] == as_of]
    issues = [x for x in batch if x['finding'] != 'Matched']
    book = db.execute('SELECT sum(amount_cents) FROM hotel WHERE posted <= ?', (as_of,)).fetchone()[0]
    settled = db.execute('SELECT sum(amount_cents) FROM processor WHERE settled <= ?', (as_of,)).fetchone()[0]
    gap = settled - book
    absolute = sum(abs(x['gap_cents']) for x in issues)
    assert sum(x['gap_cents'] for x in issues) == gap
    assert sum(x['book_cents'] or 0 for x in batch) == book
    assert sum(x['card_cents'] or 0 for x in batch) == settled
    # These checks guard the written case study against changes to its inputs.
    assert (gap, len(issues), absolute) == {'2026-11-30':(-10000,6,63000), '2026-12-01':(8000,5,45000)}[as_of]
    print(as_of, 'book', money(book), 'settled', money(settled), 'gap', money(gap), 'open',len(issues))
    rows = []
    for x in issues:
        owner, action = review[x['finding']]
        delta = x['gap_cents']
        tone = 'pos' if delta > 0 else 'neg'
        ref = escape(x['reference'])
        label = escape(x['finding'])
        rows.append(f"""<tr><td><b>{ref}</b><small>{label}</small></td>
        <td>{money(x['book_cents'])}</td><td>{money(x['card_cents'])}</td>
        <td class="{tone}">{money(delta, True)}</td>
        <td><b>{owner}</b><small>{action}</small></td></tr>""")
    return f"""<section><h2>{title}</h2>
    <div class="numbers"><div>Processor<strong>{money(settled)}</strong></div>
    <div>Hotel ledger<strong>{money(book)}</strong></div>
    <div>Net difference<strong>{money(gap, True)}</strong></div>
    <div>Open items<strong>{len(issues)}</strong></div></div>
    <table><caption>Open items in USD · A dash means the reference is absent.</caption>
    <thead><tr><th>Reference</th><th>Hotel</th><th>Processor</th><th>Gap</th><th>Owner and next check</th></tr></thead>
    <tbody>{''.join(rows)}</tbody></table>
    <p class="check">✓ The rows add up to {money(gap,True)}. Their absolute differences total {money(absolute)}.</p></section>"""

with (base / 'exceptions.csv').open('w',newline='') as f:
    writer = csv.writer(f, lineterminator="\n")
    writer.writerow([*results[0].keys(), 'owner', 'next_check'])
    for row in results:
        if row['finding'] != 'Matched':
            writer.writerow([*row, *review[row['finding']]])
html = (base / 'template.html').read_text()
html = html.replace('<!--NOV-->',panel('2026-11-30','November 30 · Month-end close'))
html = html.replace('<!--DEC-->',panel('2026-12-01','December 1 · After the next batch'))
html = html.replace('<!--QUERY-->',escape(query))
(base / 'index.html').write_text(html)
