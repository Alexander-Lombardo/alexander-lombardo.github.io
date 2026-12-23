Hotel payment reconciliation | Local practice project

Open index.html in a browser. Compare November 30 with December 1. Find the $180 item that clears. Explain why five differences remain even though the net has switched signs.

The data is fictional. The original starter files used no real hotel or guest information. The report is a draft for review, created with AI assistance.

To reproduce the analysis, run python3 build.py in this directory. It uses Python's built-in SQLite engine. The script reads hotel.csv and processor.csv, runs reconcile.sql and creates exceptions.csv and index.html. Monetary columns in the CSV files use whole cents. Filter exceptions.csv by as_of to avoid counting the same issue twice across dates. The checks are specific to this case.

To run only the SQL in a terminal, start sqlite3 in this folder and enter these lines.
.import --csv hotel.csv hotel
.import --csv processor.csv processor
.headers on
.read reconcile.sql

Before sharing, verify the conclusions, rewrite the note in your own voice and be ready to explain why grouping settlements before joining matters.
