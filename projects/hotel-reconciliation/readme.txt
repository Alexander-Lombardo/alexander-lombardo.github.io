Hotel payment reconciliation | Alexander Lombardo

The November 30 comparison shows six open items and a $100 shortfall. A $180 payment settled on December 1. Five items still need review, even though the net difference is now a positive $80.

This case study was created with AI assistance. All transactions are simulated. The files contain no real hotel or guest records.

Download hotel.csv, processor.csv, reconcile.sql, build.py and template.html from the project directory on GitHub.
https://github.com/Alexander-Lombardo/alexander-lombardo.github.io/tree/main/projects/hotel-reconciliation

Save those five files in one directory and run python3 build.py there. The script uses Python's built-in SQLite engine. It reads both CSV files, runs reconcile.sql and creates exceptions.csv and index.html. Open index.html in a browser to compare the two dates. The page uses the site's stylesheet, so a copy on your own computer opens without styling.

Monetary columns in the CSV files use whole cents. Filter exceptions.csv by as_of to avoid counting the same issue twice across dates. The checks in build.py are specific to this case.

To run only the SQL in a terminal, start sqlite3 in this folder and enter these lines.
.import --csv hotel.csv hotel
.import --csv processor.csv processor
.headers on
.read reconcile.sql

The query groups each file by transaction reference before joining. This keeps the two settlement rows for TX0035 from doubling the hotel charge. A positive gap means the processor settled more than the hotel recorded.
