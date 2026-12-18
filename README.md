# Portfolio Website

Personal portfolio for Alexander Lombardo — master's student in quantitative finance
focused on financial analysis, reporting automation, underwriting, and options research.

Live at <https://alexander-lombardo.github.io/>

## Structure

- `index.html` — the whole site (single page, section anchors)
- `stylesheets/styles.css` — hand-written styles, inspired by [Minimal](https://github.com/orderedlist/minimal)
- `javascripts/scale.fix.js` — mobile viewport scaling fix
- `public/` — published resume (HTML and PDF)

Static HTML, no build step. GitHub Pages serves branch `main` from the repository root.

Note: `assets/` is gitignored (private documents) — anything the site needs to load
must live outside it.

## Local preview

    python3 -m http.server 8000

Then open <http://localhost:8000/>
