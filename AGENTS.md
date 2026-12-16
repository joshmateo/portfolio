# Portfolio Design System & Engineering Rules (`joshmateo.com`)

This repository is the source of truth for **joshmateo.com**. Never edit compiled root HTML files (`index.html`, `about.html`, `work/*.html`, `writing/*.html`), `styles/main.css`, `sitemap.xml`, `llms.txt`, or `llms-full.txt` directly — edit source files under `src/` and `scripts/site.js`, then run `node build.mjs`.

---

## 1. Authoritative Source Files
- **Tokens:** `src/tokens.json` (33 primitive colors, 3 font stacks, Ink/Paper polarity themes, 23 WCAG 2.2 AA contrast pairs per theme).
- **Site Metadata:** `src/data/site.json` (routes, case studies, writing metadata, Open Graph cards, `verbatimSha256` article locks, `legacyFrom` redirect maps).
- **Styles:** `src/styles/*.css` compiled into strict `@layer tokens, base, layout, components, utilities;` inside `styles/main.css?v=<hash>`.
- **Page Templates:** `src/pages/**/*.html` using build-time `<ui-*>` components compiled by `build.mjs`.
- **Runtime:** `scripts/site.js` (zero-dependency vanilla JS).

---

## 2. Design System Components (`<ui-*>`)
Always reuse or extend `<ui-*>` components in `build.mjs` instead of copying raw HTML blocks across pages.

### Page & Layout
- `<ui-layout page="..." mode="custom|case|article" active="...">` — page shell, `<head>`, JSON-LD, masthead, and footer.
- `<ui-overview>` / `<ui-heading>` / `<ui-split>` / `<ui-col>` / `<ui-rail>` — broadsheet chapter headers and 12-column editorial grids.

### Editorial & Media
- `<ui-spread align="left|right" num="..." kicker="..." heading="...">` with `<ui-spread-text>` and `<ui-spread-media>` — case study and About spreads (auto-condenses multi-paragraph prose for mobile).
- `<ui-media>` — figure plate with explicit `width`/`height`, `loading`/`fetchpriority`, optional scroll viewport, and mobile asset curation.
- `<ui-media-grid cols="2|3" inline="true|false">` — responsive gallery that automatically emits `data-carousel="rail"` on mobile (unless reduced to a single visible asset via `.mobile-single-media`).
- `<ui-index-grid cols="2|3|4" variant="principles">` + `<ui-index-item>` — key takeaways, principles, and structured index grids (`cols="4"` and `variant="principles"` automatically emit `data-carousel="rail"`).
- `<ui-quote>` / `<ui-career-quote kicker="...">` / `<ui-arrow-list>` — editorial pull quotes, career reflections, and arrow lists.
- `<ui-square-editor>` / `<ui-square-flow>` — interactive case study specimens.

### Home, Writing & Architecture Modal
- `<ui-writing-card num="..." meta="..." glyph="..." title="..." hook="..." href="..." action="..." external="true|false" />` — publication & keynote cards.
- `<ui-writing-glyph name="..." />` — geometric writing emblems.
- `<ui-article-section>` / `<ui-article-figure>` / `<ui-article-quote>` / `<ui-article-playlist>` / `<ui-article-diagram>` — syndicated article layouts (prose is SHA-256 locked).
- `<ui-cs-token token="--..." well="..." label="..." />` & `<ui-cs-gate num="..." label="..." />` — `#architecture` modal token chips and guardrail switches.

---

## 3. Enforced UI, Layout & Accessibility Rules
1. **Token Purity:** Never write raw hex or `rgb()`/`rgba()` literals in `src/styles/*.css` — use `var(--...)` and `color-mix(in srgb, ...)`. Enforced by `build.mjs` Gate 1.
2. **WCAG 2.2 AA Contrast:** All 23 pairs per theme (16 text tokens, 1 focus ring `>= 3:1`, 6 brand fills `>= 4.5:1`) must pass in both Ink and Paper. Enforced by Gate 2.
3. **Standard Eyebrows:** Section and chapter eyebrows use `var(--ink-muted)` (never brand accent color unless inside a brand-scoped specimen).
4. **Scoped Brand Expression:** In `#architecture`, brand accent overrides (`--cs-brand-accent`) apply strictly to impacted stack layers (`03 -> 04 -> 06` and upstream conduits) and the Chapter 03 preview — never to global modal chrome.
5. **No Mid-Word Line Breaks:** Any inline word split by inner `<span>`/`<i>` tags (e.g., `arch<span class="arch-i">i</span>tecture`) MUST have `white-space: nowrap` in CSS. Enforced by `build.mjs` Gate 5.
6. **Mobile Horizontal Carousel Contract (`data-carousel="rail"`):**
   - Every mobile horizontal snap rail (`<= 680px`, excluding `.mobile-single-media`) MUST declare `data-carousel="rail"`. Enforced by `build.mjs` Gate 5.
   - `scripts/site.js` (`initMobileCarousels`) attaches accessible Prev/Next chevron icon buttons (`‹` / `›`) with `aria-label`, `disabled` boundary states, and keyboard focus rings.
   - **Spatial Coupling:** Controls MUST sit immediately above the scrollable strip (`.carousel-eyebrow-row` with `01 / N` counter), EXCEPT when a section header sits directly above with zero intervening copy (`data-carousel-dock="<selector>"`, e.g., `02 / Selected Work`).
   - Controls MUST auto-hide (`hidden`) whenever the rail does not horizontally overflow (desktop).
7. **Stable Range Sliders:** Any numeric readout placed before an `<input type="range">` must use fixed decimal formatting (`.toFixed(1)`) and a fixed `min-width` (`>= 7ch`) with `font-variant-numeric: tabular-nums` so the slider never shifts horizontally under pointer drag.
8. **Copy & Voice Standards:**
   - Use **Article** (never "Essay") in all user-facing copy and metadata.
   - Zero em-dashes (`—`) in site UI copy (exempts verbatim SHA-256 locked syndicated articles). Enforced by Gate 5.
   - Mobile copy summaries on `about.html`, case studies, and `#architecture` must pass the deterministic grammar linter in `build.mjs`.
9. **Case Study URLs & Redirects:** Canonical slugs are `/work/spotify-encore.html`, `/work/square-online-store.html`, and `/work/amplify-market.html`. Any renamed route keeps a `legacyFrom` entry in `site.json` so `build.mjs` emits a `noindex` canonical redirect stub.

---

## 4. Workflow, Sync & Deployment Safety
- **Connect the Dots (Zero Drift):** Whenever you add or change routes, `<ui-*>` components, build-time guardrails, tokens, or interactive behaviors, proactively update every connected documentation and showcase surface in the same change: `README.md`, `.github/masthead-*.svg`, `#architecture` (`src/pages/index.html` / `scripts/site.js`), `AGENTS.md`, and `.agents/rules/design-system.md`.
- **Synchronized Theme Transitions:** Ink ↔ Paper toggles use `.theme-transitioning` (`280ms cubic-bezier(0.22, 1, 0.36, 1)`) while excluding inherited inline text wrappers (`.hero-arch-link`, `.serif-em`, `.arch-i`, `.arch-i-stem`, `em`) from nested transitions so headings and inline accents cross-fade in lockstep.
- Always run `node build.mjs` after edits and confirm all gates pass.
- Keep work on a local feature branch (e.g., `feat/*`); **never merge to `main` or push to `origin/main` unless the user explicitly asks to deploy**.
