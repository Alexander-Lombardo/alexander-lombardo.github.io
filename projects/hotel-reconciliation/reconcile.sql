-- Reconcile the two reports at each cutoff. A positive gap means more
-- settled than the hotel recorded. Refunds already have a negative sign.
WITH cutoffs(as_of) AS (
    VALUES ('2026-11-30'), ('2026-12-01')
),
-- Keep the ledgers separate until both have one row per reference.
-- Otherwise two settlements would also duplicate the hotel's sale.
book AS (
    SELECT as_of, reference, count(*) AS entries, sum(amount_cents) AS book_cents
    FROM cutoffs JOIN hotel ON posted <= as_of
    GROUP BY as_of, reference
),
card AS (
    SELECT as_of, reference, count(*) AS payments, sum(amount_cents) AS card_cents
    FROM cutoffs JOIN processor ON settled <= as_of
    GROUP BY as_of, reference
),
-- Include a key even if it only exists on the processor's side.
all_keys AS (
    SELECT as_of, reference FROM book
    UNION
    SELECT as_of, reference FROM card
),
matched AS (
    SELECT as_of, reference, coalesce(entries,0) AS entries,
           coalesce(payments,0) AS payments, book_cents, card_cents,
           coalesce(card_cents,0) - coalesce(book_cents,0) AS gap_cents
    FROM all_keys
    LEFT JOIN book USING (as_of, reference)
    LEFT JOIN card USING (as_of, reference)
)
SELECT *,
    CASE
        WHEN entries = 0 THEN 'Processor only'
        WHEN payments = 0 AND book_cents < 0 THEN 'Refund missing'
        WHEN payments = 0 THEN 'Sale missing'
        WHEN payments > 1 THEN 'Multiple settlements'
        WHEN gap_cents <> 0 THEN 'Amount mismatch'
        ELSE 'Matched'
    END AS finding
FROM matched
ORDER BY as_of, abs(gap_cents) DESC, reference;
