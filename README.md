# Umbral

One-page site for Umbral, a bespoke travel concept (Columbia Business School, 2026).
Fully static: open `index.html` through any web server, or publish with GitHub Pages.

- `index.html`, `css/style.css`
- `js/globe.js`: D3 orthographic globe (scene I and V), land from `data/` (world-atlas)
- `js/reel.js`: photo reel (scene III) and the horseshoe-arch geometry
- `js/main.js`: smooth scroll, scenes, presentation keys, cursor, inquiry form
- `scripts/optimize.sh`: converts `img/*` to `img/webp/*` (max 2400px, ~300KB) and builds `img/og.jpg`

## Presenting
Right arrow or space: next scene. Left arrow: previous. Inside the reel the arrows change photo,
and space (or `S`) jumps straight to the next section.

## Settings (top of `js/main.js`)
- `CONTACT_EMAIL`: where the mailto inquiry goes
- `FORMSPREE_ENDPOINT`: set to a Formspree URL to submit without a mail app
- `HERO_VIDEO`: `'video/hero.mp4'` to use a video in the arrival arch

## Preview locally
    python -m http.server 8000
