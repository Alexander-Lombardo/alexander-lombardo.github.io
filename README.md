# Portfolio Website

Personal portfolio for Alexander Lombardo — master's student in quantitative finance
focused on financial analysis, reporting automation, underwriting, and options research.

Live at <https://alexanderhlombardo.com/>

## Structure

- `index.html`: home page (projects, writing, career, contact)
- `writing/`: article list, articles, and `_template.html`
- `projects/hotel-fpa/`: hotel profit case study, PDF report and Excel model
- `projects/filings/`: interactive comparison of 12 grocery chains; `tools/filings.py` refreshes the data from the SEC
- `projects/options/`: option strategy calculator
- `projects/underwriting-sample.html`: sample underwriting report
- `stylesheets/styles.css`: styles shared by the home page, case study and writing
- `brand/`: emblem, small logo, browser icon and share image, drawn by `tools/emblem.py`
- `images/`: small-square charts, drawn by `tools/draw.py` from `data/` and the project pages
- `public/`: published resume (HTML and PDF)

## Add an article

1. Copy `writing/_template.html` to `writing/your-article-slug.html` and replace the text in capitals.
2. Put its charts in `writing/images/`.
3. Add it to the top of the list in `writing/index.html`.
4. Update the featured article in `index.html` and add the address to `sitemap.xml`.

Static HTML, no build step. GitHub Pages serves branch `main` from the repository root.

Note: `assets/` is gitignored (private documents) — anything the site needs to load
must live outside it.

## Local preview

    python3 -m http.server 8000

Then open <http://localhost:8000/>
