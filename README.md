# alfredshingai.github.io — Alfred Shingai's portfolio

One canonical site: portfolio, case studies, and writing. Built as static HTML/CSS/JS — no framework, no build step. Deployed via GitHub Pages.

## Structure

```
index.html            Home — "noise in, signal out": a particle hero, about,
                      the cleaning pipeline, work ledger, dashboard gallery,
                      numbers, story, writing, contact, a terminal
style.css             Design tokens + shared chrome (colours, type, nav, buttons;
                      dark and light themes live in :root here)
assets/
  home.css            Homepage layout
  site.css            Subpages: build stories and the 404
  fonts/              Self-hosted woff2 + fonts.css (DM Sans, Instrument Serif,
                      Space Mono) with their OFL licences
  main.js             Shared JS: theme wipe, mobile menu, scroll progress, reveals,
                      scrollspy, Harare clock, copy buttons, terminal (/)
  backdrop.js         The hero scene (raw WebGL2, no library): the monogram drawn in
                      3,200 points, which break into real market prices and settle
                      on a least-squares trend as you scroll; plus the digit-rain
                      page transition (2D canvas)
  hero-monogram.js    The monogram as point coordinates
  hero-prices.js      Maize-meal prices (WFP Food Prices for Zimbabwe, via HDX)
  data/africa.js      Africa outline + country dots (Natural Earth)
  pipeline.css/.js    The cleaning demo: nine raw rows through trim, type, dedupe, chart
  graphics.js         The small SVG drawings beside each project in the ledger
  motion.js           GSAP choreography: counters, timeline draw, gallery pan
  vendor/             GSAP + ScrollTrigger (gsap.com/standard-license)
  cv/                 CV PDF
work/                 Case-study pages
  statlab-zim.html    StatLab Zim — build story
  sokodata.html       SokoData — build story
  who-builds-africa.html  Who Builds Africa — build story
  bank-churn.html     Bank churn — case study
  bike-sales.html     Bike sales — case study
  flight-status.html  Flight dashboard — case study
  cocacola-retail.html    Coca-Cola — case study
  kevin-cookie.html   Kevin Cookie — case study
blog posts live on Substack (https://alfredshingai.substack.com) — the site links there only.
404.html              Not-found page, written as a Python traceback
robots.txt, sitemap.xml
images/               Project screenshots; monogram.webp (the still mark)
```

## Editing

- **Colours:** all tokens are CSS variables in `:root` at the top of `style.css`. Dark and light themes are defined side by side; the canvas scene reads the same tokens.
- **New case study:** copy any file in `work/`, update the content, add a row to the work ledger in `index.html` (and a slide to the gallery if it has a screenshot), and add the URL to `sitemap.xml`.
- **New post:** write and publish on Substack ([Learning as I Go](https://alfredshingai.substack.com)). No blog lives on this site — every writing link points to Substack. Nothing to update here when you publish.
- Every page needs: the inline `js`/theme snippet in `<head>`, `assets/fonts/fonts.css`, `style.css` (+ `assets/site.css` on subpages, `assets/home.css` on the homepage), and `assets/main.js` before `</body>`. Subpages adjust relative paths (`../`).
- **Hero scene:** `assets/backdrop.js` exits under `prefers-reduced-motion` and without WebGL2 (the still mark stays). Phones draw fewer points at a lower resolution, in the band under the words. To debug, set `sessionStorage.setItem('bg-force','1')` and reload: it logs to the console and exposes `window.__scene.stats()` (points, frames, morph, GL error) and `window.__scene.set(0|1|2)` to jump to the mark, the noise or the trend.
- **Data in the hero:** real records — WFP Food Prices for Zimbabwe (maize meal, USD per kg, retail), via HDX, CC BY-IGO. `assets/hero-prices.js` is a snapshot; rebuild it from HDX when the prices need refreshing. The map outline is Natural Earth 1:110m (public domain). The pipeline demo and the StatLab histogram are illustrative and say so.

## Go live on a custom domain (.dev recommended)

1. In this repo: **Settings → Pages → Custom domain** → enter `alfredshingai.dev` (or your chosen domain) → Save. This creates a `CNAME` file in the repo — commit it.
2. At your registrar, add DNS records:
   - `A` records for the apex, pointing to GitHub Pages:
     - `185.199.108.153`
     - `185.199.109.153`
     - `185.199.110.153`
     - `185.199.111.153`
   - `CNAME` record for `www` → `alfredshingai.github.io`.
3. Wait for DNS to propagate (minutes to a few hours), then in **Settings → Pages** tick **Enforce HTTPS**.
4. Update every `https://alfredshingai.github.io/...` canonical/OG/sitemap URL to the new domain (search the repo for `alfredshingai.github.io`).
5. Point the old `alfred619.github.io` repo at this one: either unpublish it, or replace its index with a redirect page to the canonical site (and add `<link rel="canonical">` pointing here if it must stay up).

## Writing elsewhere

- Substack — https://alfredshingai.substack.com (essays; subscribe link: `/subscribe`)

## Live products linked from this site

- StatLab Zim — https://statlab-zim.streamlit.app
- SokoData — https://sokodata.onrender.com (docs at `/docs`)
- Crisis Baseline Kit — https://alfredshingai.dev/crisis-baseline-kit (live map; code at github.com/alfredshingai/crisis-baseline-kit)
- Who Builds Africa — https://who-builds-africa.vercel.app
