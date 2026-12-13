# Josh Mateo — Portfolio & Design System

A zero-dependency static portfolio built on a two-tier design token architecture, CSS cascade layers, and a custom Node.js static compiler.

## Architecture

- **`src/tokens.json`** — Two-tier token system:
  - `primitives` — Color scales, IBM Plex font stacks (`sans`, `serif`, `mono`), layout geometry, fluid type scale, and vertical rhythm.
  - `themes.ink` / `themes.paper` — Semantic surface, ink, border, contour, shadow, scrim, and WCAG-adaptive brand accent tokens.
- **`src/styles/`** — Layered CSS compiled into a single content-hashed `styles/main.css` in strict cascade order:
  `@layer tokens, base, layout, components, utilities;`
- **`src/data/site.json`** — Navigation, footer links, SEO/JSON-LD metadata, ordered project registry, and per-page configuration.
- **`src/pages/`** — Source HTML templates composed with build-time `<ui-*>` components (`<ui-layout>`, `<ui-chapter>`, `<ui-media>`, `<ui-principles>`, etc.).
- **`scripts/site.js`** — Lightweight client interactions (Ink/Paper theme toggle, hover plates, scroll choreography).
- **`build.mjs`** — Zero-dependency compiler (Node built-ins only) that:
  1. Resolves primitive references and compiles `styles/main.css` with a SHA-256 content hash.
  2. Enforces token discipline (flags hardcoded hex/rgb colors in `src/styles/`).
  3. Renders all 7 root `.html` pages and verifies every page imports the hashed stylesheet, script, valid internal routes, existing media files, and image `width`/`height` attributes.
  4. Generates `sitemap.xml`, `robots.txt`, `llms.txt`, and `llms-full.txt` (AI/LLM-readable portfolio index and full-text export).
- **`media/`** — WebP-optimized portfolio imagery, brand SVGs, and resume PDF.

## Workflow

Edit files inside `src/` or `scripts/`, then rebuild:

```bash
node build.mjs
```

Preview locally:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.
