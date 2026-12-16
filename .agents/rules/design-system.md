---
trigger: always_on
---

# Portfolio Design System Guardrails

Follow `AGENTS.md` at the repository root as the authoritative spec for `joshmateo.com`. Key non-negotiables:

1. **Source-Only Edits:** Edit `src/`, `scripts/site.js`, and `build.mjs` — never hand-edit compiled HTML, `styles/main.css`, `sitemap.xml`, `llms.txt`, or `llms-full.txt`. Always run `node build.mjs` to validate all gates.
2. **Component-First HTML:** Use `<ui-*>` components (`<ui-layout>`, `<ui-spread>`, `<ui-media>`, `<ui-media-grid>`, `<ui-index-grid>`, `<ui-writing-card>`, `<ui-career-quote>`, `<ui-cs-token>`, `<ui-cs-gate>`, etc.) instead of duplicating raw markup across `src/pages/`.
3. **Token Purity & Contrast:** Zero raw hex/`rgb()` values in `src/styles/*.css`; use `var(--...)` and `color-mix(in srgb, ...)`. Keep eyebrows in `var(--ink-muted)`.
4. **Mid-Word Wrap Protection:** Any inline word split by inner `<span>`/`<i>` elements MUST declare `white-space: nowrap` in CSS (enforced by `build.mjs`).
5. **Mobile Carousel Contract:** Every mobile horizontal snap rail MUST declare `data-carousel="rail"` (enforced by `build.mjs`). Keep Prev/Next chevron controls physically coupled right above the scrollable strip (`.carousel-eyebrow-row` with `01 / N` counter), only docking into a header (`data-carousel-dock`) when there is zero intervening copy. Auto-hide controls on desktop when not scrollable.
6. **Copy & UI Polish:** Use **Article** (never "Essay") in user-facing copy, zero em-dashes (`—`) outside locked articles, synchronized `280ms` theme cross-fades (no nested `color` transition lag on inline wrappers), and fixed-width `tabular-nums` readouts (`min-width: 7ch`, `.toFixed(1)`) beside range sliders.
7. **Connect the Dots (Keep Docs & Surfaces Synced):** Whenever you add or change components, guardrails, routes, or runtime behavior, update connected surfaces in the same change (`README.md`, `.github/masthead-*.svg`, `#architecture`, `AGENTS.md`, and this rule file) so docs never drift from code.
8. **Deploy Discipline:** Never merge to `main` or push to `origin/main` unless the user explicitly says `deploy`.
