---
trigger: always_on
---

# Portfolio Design System & Creative Guardrails

Follow `AGENTS.md` at the repository root as the authoritative spec for `joshmateo.com`. Key non-negotiables:

1. **Source-Only Repo (`dist/` Build Output):** Edit `src/`, `public/`, `compiler/`, and `build.mjs` — never edit or commit compiled output in `dist/`. Always run `node build.mjs` to compile into `dist/` and validate all 6 gates.
2. **Component-First HTML:** Use `<ui-*>` components (`<ui-layout>`, `<ui-spread>`, `<ui-media>`, `<ui-media-grid>`, `<ui-index-grid>`, `<ui-writing-card>`, `<ui-career-quote>`, `<ui-cs-token>`, `<ui-cs-gate>`, etc.) instead of duplicating raw markup across `src/pages/`.
3. **Token Purity, Contrast & Sharp Geometry:** Zero raw hex/`rgb()` values in `src/styles/*.css`; use `var(--...)` and `color-mix(in srgb, ...)`. Keep eyebrows in `var(--ink-muted)`, corners sharp (`0–3px`), italic callouts neutral at rest, light frosted glass at `blur(2.5px) saturate(1.3)` (`48%` fill), and brand colors strictly scoped to their own case studies / `#architecture` impacted layers (`03 -> 04 -> 06`).
4. **Creative Motion, Specimens & Illustration Rules:**
   - **Rest Flat, Transform on Hover:** Approach illustrations sit completely flat, connected, and quiet at rest (no resting bevels, no idle loops) and on hover morph their angular focal core into a Personal Plum (`--accent-plum`) circle with transient wireframe extrusion (`01.1` 5×5 ripple, `01.2` 6-cube axis rotation, `01.3` variable-spaced PI-SLICES radial ring wave + extruded eruption).
   - **Play Once & Settle (No Infinite Hover Loops):** Editorial card/glyph hover animations (`.approach-row`, `.publication-card`, `.about-spine-item`, `.next-card`, `.case-mono-right`, `.editorial-index-item`) MUST play once and hold (`transition` or `1 forwards`) — never `infinite` on hover (enforced by `build.mjs`). Reserve `infinite` for ambient data-flow/scroll signals & the About skull rattle. Pause off-screen canvases and honor `prefers-reduced-motion: reduce`.
   - **Live Code Specimens & Takeover Modals:** Prefer token-driven HTML/SVG/CSS specimens over static UI screenshots (`<ui-square-editor>`, `<ui-square-flow>`, `#architecture`). Takeover modals never auto-reopen on reload, mark background `inert`, and use an icon-only `×` close button.
   - **Subtle Easter Eggs & Synchronized Theme Cross-Fades:** Entry points (`architecture` proportional Specimen Cell-Flash + metric guides + 9-col fluted contour prism on Home's stepped Swiss hero, About skull) stay quiet in typography at rest; Ink ↔ Paper cross-fades run in lockstep over `280ms` via `.theme-transitioning` with inherited inline wrappers excluded from nested `color` lag.
5. **Mid-Word Wrap Protection:** Any inline word split by inner `<span>`/`<i>` elements MUST declare `white-space: nowrap` in CSS (enforced by `build.mjs`).
6. **Mobile Carousel Contract:** Every mobile horizontal snap rail MUST declare `data-carousel="rail"` (enforced by `build.mjs`). Keep Prev/Next chevron controls physically coupled right above the scrollable strip (`.carousel-eyebrow-row` with `01 / N` counter), only docking into a header (`data-carousel-dock`) when there is zero intervening copy. Auto-hide controls on desktop when not scrollable.
7. **Copy & UI Polish:** Write in Josh's warm, plain-English voice, use **Article** (never "Essay"), zero em-dashes (`—`) outside locked articles, and fixed-width `tabular-nums` readouts (`min-width: 7ch`, `.toFixed(1)`) beside range sliders.
8. **SEO Redirect & Robots Hygiene:** Never rename or remove a published route without recording its old path in `legacyFrom` (array) in `src/data/site.json`. Static redirect stubs must emit `rel="canonical"` + `meta refresh` `0` + `location.replace` **without** `noindex` (enforced by `build.mjs`), and `robots.txt` must disallow `/llms.txt` and `/llms-full.txt` for `Googlebot` while keeping `User-agent: *` open for AI agents.
9. **Connect the Dots (Keep Docs & Surfaces Synced):** Whenever you add or change components, guardrails, routes, creative rules, or runtime behavior, update connected surfaces in the same change (`README.md`, `.github/masthead-*.svg`, `#architecture`, `AGENTS.md`, and this rule file) so docs never drift from code.
10. **Deploy Discipline:** Never merge to `main` or push to `origin/main` unless the user explicitly says `deploy`.
