# Dominique Juliette — Portfolio Website

The portfolio site of **Dominique Juliette**, a francophone artist, maker and designer working across costume design, sewing, millinery, snow and sand sculpture, illustration and festival management.

This repository replaces the old Squarespace site at dominiquejuliette.com. It's a plain static site (HTML, CSS and a small JavaScript file). There's no build step and nothing to install, and it's hosted free on **GitHub Pages**.

---

## Site map

```
Home  /
 ├─ Hero: DOMINIQUE JULIETTE · Artist, Maker, Designer
 ├─ Bio + portrait
 └─ Portfolio grid  ──► Work pages
Work  /work/
 ├─ Costume Design        /work/costumes/   (includes Fascinators & Veils)
 ├─ Snow Sculpture        /work/snow-sculpture/
 ├─ Events                /work/events/
 └─ Re | fashioned        /work/refashioned/
CV       /cv/
Contact  /contact/
```

**Navigation:** the header has three items: **Work** (a dropdown with the four disciplines), **CV** and **Contact**. On phones they're in a full-screen menu. Each work page has a strip for switching between disciplines at the top, jump links to its sections, and a "Next →" link at the bottom.

The old Squarespace addresses (`/costumes-copia`, `/snow-sculpting`, `/botanicals`, `/work/fascinators-veils`, `/cv-copy`, `/contact01`, `/portfolio-copy`, `/events`, `/refashioned`) are kept as small redirect pages, so old links and search results still work.

## Folder structure

```
index.html                 Home page
work/<discipline>/index.html
cv/index.html
contact/index.html
404.html                   "Page not found"
assets/
  css/site.css             All styles (colours and fonts are set at the top)
  js/site.js               Mobile menu, Work dropdown, photo lightbox
  fonts/                   Bebas Neue + Montserrat (self-hosted, SIL Open Font License)
  img/<section>/           Photos, each in two sizes: -800.webp and -1600.webp
favicon.svg
.nojekyll                  Tells GitHub Pages to serve the files as-is
```

## Design system

| | |
|---|---|
| Display font | **Bebas Neue** (the header title font) for names, headings, labels and buttons |
| Text font | **Montserrat** for body copy |
| Teal | `#28c8b3` |
| Pink | `#f52c9b` |
| Background | `#02211b` (deep green) |

All of these are CSS variables at the top of `assets/css/site.css`.

### Ivy animation

`assets/js/vines.js` draws hand-drawn ivy in a stop-motion style (12 frames a second, with "boiling" lines):

- On the home page, two strands of ivy coil around her name: in front of the letters (with a soft shadow) on the way down, behind them on the way up.
- Vines grow behind the other big headings (PORTFOLIO, page titles, "Extraordinary.") as they scroll into view, and climb up behind the letters.
- Visitors who have "reduce motion" turned on see the vines already grown, without animation.

Settings such as speed and colours are at the top of the file.

**Editing CSS or JavaScript by hand:** each page links its CSS and JS with a version tag (`site.css?v=…`) so browsers fetch fresh copies after an update. If you edit one of those files directly, change its `?v=` value in the pages too, or visitors may see the old version for up to 10 minutes. To turn it off, delete the `vines.js` `<script>` line from each page's `<head>`.

---

## Publishing on GitHub Pages (one-time setup)

1. On GitHub, open this repository, then go to **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Choose branch **`main`** and folder **`/ (root)`**, then click **Save**.
4. After a minute or two the site will be live at
   **https://themartinromeo.github.io/dominiquejuliette/**

All links in the site are relative, so it works both at that address and on the custom domain.

### Pointing dominiquejuliette.com at GitHub Pages

Only do this once you're happy with the new site, because it switches the live domain away from Squarespace.

1. In **Settings → Pages → Custom domain**, enter `www.dominiquejuliette.com` and save. GitHub adds a `CNAME` file to the repo.
2. At the domain registrar (or in Squarespace → Domains if the domain is registered there), set these DNS records:
   - `CNAME` record: host `www` → `themartinromeo.github.io`
   - `A` records for the bare domain (`@`): `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
3. Once the DNS check passes, tick **Enforce HTTPS**.
4. Cancel the Squarespace website plan (keep the domain registration if it's held there).

DNS changes can take a few hours to spread.

---

## Common edits

### Preview locally

From the repository folder, run:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

### Change text

Open the page's `index.html` and edit the text directly. The home page bio is in `index.html` inside `<section class="about">`.

The header and footer are repeated in every page. If you change a menu item, update it in each `index.html` (search and replace works well).

### Add a photo to a gallery

1. Export two WebP versions of the photo: one about **800 px** on the long side, one about **1600 px**. You can use [Squoosh](https://squoosh.app) at quality ~78. Name them `my-photo-800.webp` and `my-photo-1600.webp`.
2. Put both files in the matching `assets/img/<section>/` folder.
3. In the page, copy an existing `<figure>…</figure>` inside the right `<div class="gallery">`, then update the file names, `width`/`height` (the 1600 version's size) and `alt` text.

### Turn on the contact form

The old Squarespace form doesn't work off Squarespace. The new form is on the Contact page but isn't connected yet: until it is, pressing Send shows a "not connected yet" note. To connect it:

1. Create a free form at [formspree.io](https://formspree.io) using Dominique's email address.
2. In `contact/index.html`, paste the Formspree URL (e.g. `https://formspree.io/f/abcd1234`) into `action=""` on the `<form …>` tag.

Messages then go to her inbox, and the visitor sees a thank-you note on the page.

## Credits

Process photography (Minuit la Mère, Rouge, Benjamin Backbite, Mad Men Twist): Pénélope St-Cyr Robitaille. Fonts: Bebas Neue and Montserrat, SIL Open Font License (see `assets/fonts/`).
