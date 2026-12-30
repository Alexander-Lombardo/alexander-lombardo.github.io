# Portfolio website

Alexander Lombardo's portfolio: independent finance projects in budgeting, valuation and reconciliation.
Live at <https://alexanderhlombardo.com/>

Static HTML and CSS, no build step. GitHub Pages serves branch `main` from the repository root.

## Structure

- `index.html`: home page (projects, other work, writing, career, education, skills, contact)
- `projects/hotel-fpa/`: why a hotel missed its monthly profit budget, with report and Excel model
- `projects/underwriting-sample.html`: maximum price for a two-family house
- `projects/hotel-reconciliation/`: card settlement reconciliation in SQL, simulated data
- `projects/filings/`: three retailers compared from their SEC annual reports
- `projects/options/`: option break-even calculator
- `writing/`: article list, articles and `_template.html`
- `public/`: resume (HTML and PDF)
- `stylesheets/styles.css`: every page except the resume, which uses `documents.css`
- `stylesheets/fonts/`: Public Sans, with its SIL Open Font License
- `brand/`: AL mark (`logo.svg` on light, `logo-light.svg` on dark), browser icons and share image (`share-card.png`). `tools/brand.py` draws them and `favicon.ico`
- `404.html`: shown for any address that does not exist
- `_config.yml`: keeps this file, `tools/` and build templates off the live site

## Add an article

1. Copy `writing/_template.html` to `writing/your-article-slug.html` and replace the text in capitals.
2. Put its charts in `writing/images/`.
3. Add it to the top of the list in `writing/index.html`.
4. Update the writing list in `index.html` and add the address to `sitemap.xml`.

`assets/` is ignored by git (private documents). Anything the site needs to load must live outside it.

## Local preview

    python3 -m http.server 8000

Then open <http://localhost:8000/>
