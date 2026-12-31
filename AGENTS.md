# Portfolio Design System & Engineering Rules (`joshmateo.com`)

This repository is the source of truth for **joshmateo.com**. Never edit compiled files inside `dist/` (gitignored build output) directly — edit source files under `src/`, `public/`, `compiler/`, and `build.mjs`, then run `node build.mjs` (which compiles all HTML pages, folder-based articles and labs, paginated `/writing/` and `/labs/` indexes, legacy redirects, `styles/main.css` plus route-scoped `styles/{home,about,case,article}.css`, `rss.xml`, `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`, and per-article `/writing/<slug>.md`, plus copies `public/` (`CNAME`, `media/`, `fonts/`) and `src/scripts/` into `dist/`).

---

## 1. Authoritative Source Files
- **Tokens:** `src/tokens.json` (33 primitive colors, 3 font stacks, typography/space/motion primitives, Ink/Paper polarity themes, 23 WCAG 2.2 AA contrast pairs per theme).
- **Site Metadata:** `src/data/site.json` (core routes, `nav`/`footerNav`, case studies, external talks, default writing OG card, `legacyFrom` redirect maps).
- **Folder-Based Writing:** `src/content/writing/<slug>/index.html` (single source of truth via frontmatter — metadata, `verbatimSha256` lock, tags, featured order — compiled to `/writing/<slug>.html`, `/writing/<slug>.md`, `/rss.xml`, and paginated `/writing/`).
- **Isolated Labs:** `src/labs/<slug>/` (`index.html` with frontmatter + optional `lab.css` wrapped in `@layer labs` + optional route-scoped ES module `lab.js`, compiled to `/labs/<slug>/` with `/labs/index.html` compiling its isolated `labs-home.css` + `labs-home.js`).
- **Styles:** Core `src/styles/{base,layout,components,utilities}.css` compiled into `styles/main.css?v=<hash>` (`<= 95 KB`), plus route-scoped `src/styles/routes/{home,about,case,article}.css` compiled into `styles/{home,about,case,article}.css?v=<hash>` (`<= 180 KB` combined per route), all strictly layered under `@layer opal, tokens, base, layout, components, utilities, labs;` (`opal` is `opal/structural.css`, lowest precedence).
- **Page Templates:** `src/pages/**/*.html` using build-time `<ui-*>` components via the `compiler/components.mjs` barrel.
- **Runtime:** `src/scripts/` (`core.js` shared everywhere + route-scoped `home.js`, `about.js`, `case.js`, copied to `dist/scripts/`).
- **Static Assets:** `public/` (`CNAME`, `public/media/`, `public/fonts/`, copied verbatim to `dist/`).
- **Opal (headless core):** `opal/` (`OPAL.md` generated from `manifest.json`, `contract.json`, `structural.css`, `primitives/<name>/`, `tools/`, `test/`) plus `.agents/scope.json` role globs. See §5.
- **Compiler:** `build.mjs` orchestrating `compiler/` (`tokens.mjs`, `content.mjs`, `components.mjs` barrel over `components/{parser,shell,editorial,specimens}.mjs`, `condenser.mjs`, `gates.mjs`, `seo.mjs`, `utils.mjs`).

---

## 2. Design System Components (`<ui-*>`)
Always reuse or extend `<ui-*>` components in `compiler/components/` (re-exported by `compiler/components.mjs`) instead of copying raw HTML blocks across pages.

### Page & Layout
- `<ui-layout page="..." mode="custom|case|article" active="...">` — page shell, `<head>`, JSON-LD, masthead (`site.json` `nav`), route-scoped CSS/JS links, and footer (`site.json` `footerNav`).
- `<ui-overview>` / `<ui-heading>` / `<ui-split>` / `<ui-col>` / `<ui-rail>` — broadsheet chapter headers and 12-column editorial grids.

### Editorial & Media
- `<ui-spread align="left|right" num="..." kicker="..." heading="...">` with `<ui-spread-text>` and `<ui-spread-media>` — case study and About spreads (auto-condenses multi-paragraph prose for mobile).
- `<ui-media>` — figure plate with explicit `width`/`height`, `loading`/`fetchpriority`, optional scroll viewport, and mobile asset curation.
- `<ui-media-grid cols="2|3" inline="true|false">` — responsive gallery that automatically emits `data-carousel="rail"` on mobile (unless reduced to a single visible asset via `.mobile-single-media`).
- `<ui-index-grid cols="2|3|4" variant="principles">` + `<ui-index-item>` — key takeaways, principles, and structured index grids (`cols="4"` and `variant="principles"` automatically emit `data-carousel="rail"`).
- `<ui-quote variant="career">` / `<ui-career-quote kicker="...">` / `<ui-arrow-list>` — editorial pull quotes, career reflections, and arrow lists.
- `<ui-square-editor>` / `<ui-square-flow>` — interactive case study specimens.

### Home, Writing & Architecture Modal
- `<ui-writing-card num="..." meta="..." glyph="..." title="..." hook="..." href="..." action="..." external="true|false" />` & `<ui-featured-writing limit="4" />` — publication & keynote cards.
- `<ui-brand-glyph name="netflix|spotify|square|amplify|barbarian|home" />` — shared Swiss brand emblems for case study heroes, Home hover plates, and About spine nodes.
- `<ui-writing-glyph name="..." />` — geometric writing emblems.
- `<ui-article-section>` / `<ui-article-figure>` / `<ui-article-quote>` / `<ui-article-playlist>` / `<ui-article-diagram>` — syndicated article layouts (prose is SHA-256 locked).
- `<ui-cs-token token="--..." well="..." label="..." />` & `<ui-cs-gate num="..." label="..." />` — `#architecture` modal token chips and guardrail switches.

---

## 3. Creative Direction, Motion & Visual Craft Rules
1. **Swiss Broadsheet Restraint & Sharp Geometry:** 12-column architectural grid (`max-width: 1920px`), `3/9` rail-and-spine rhythm, `60–66ch` reading measure, unified cool obsidian Ink surfaces (`#0c0d0f` → `#101215` → `#131518` with translucent editorial plates so `body::before` film grain stays continuous), hairline borders (`var(--line)`), crisp `0–3px` corner radii (only dots use `50%`, scrollbars `999px`, embedded Spotify iframe `6px`), and calibrated light frosted glass (`blur(2.5px) saturate(1.3)` at `48%` fill) so background procedural linework stays crisp underneath rather than turning into flat mud.
2. **Typography & Focal Accents:** Pair `IBM Plex Sans` (structure/body), `IBM Plex Serif` italic (conceptual/emotional emphasis), and `IBM Plex Mono` (indices, metadata, controls). Italic callouts sit calm and neutral (`var(--ink)`) at rest and tint to accent only on hover/focus.
3. **Standard Eyebrows:** Section and chapter eyebrows use `var(--ink-muted)` — never brand accent color unless inside a brand-scoped specimen.
4. **Scoped Brand Expression:** Portfolio chrome stays neutral Ink/Paper + Personal Plum (`--accent-plum`). Brand colors (Netflix `#e50914`, Spotify `#1db954`, Square `#0064f0`, Amplify `#f37321`) enter strictly inside their own case study pages, hover plates, and the `#architecture` impacted stack layers (`03 -> 04 -> 06` + upstream conduits + Chapter 03 preview) — never global modal chrome.
5. **Rest Flat, Transform on Hover (`01 / Approach` Illustrations):** Geometric editorial illustrations MUST sit completely flat, connected, and quiet at rest (no resting 3D bevels, no disconnected `stroke-dashoffset` line stubs, no idle CPU loops). On hover, all three cards morph their angular solid focal core into a Personal Plum (`--accent-plum`) circle (`01.1 Trust`: 5×5 grid with dynamic extruded ripple → flat resolve; `01.2 Transparency`: 6 outer isometric cubes with subtle outward rotation around a flat hexagon→circle morph; `01.3 Curiosity`: variable-spaced concentric radial rings with PI-SLICES radial fin extrusion wave + 12 extruded erupting shapes resolving smoothly back to flat stillness).
6. **Play-Once Hover Choreography & `infinite` Boundary:** Editorial card/glyph hover animations (`.approach-row`, `.publication-card`, `.about-spine-item`, `.next-card`, `.case-mono-right`, `.editorial-index-item`) MUST play once and settle cleanly (`transition` or `animation: ... 1 forwards`) — NEVER loop `infinite` on hover (enforced by `build.mjs` Gate 5). `infinite` animations are strictly reserved for ambient data-flow/physics signals (`#architecture` conduits, article diagram flow, scroll-cue nudge, and the About skull easter-egg rattle). Every animation must honor `@media (prefers-reduced-motion: reduce)`.
7. **Zero-Idle-CPU Canvases:** Procedural contour canvases pause off-screen and on hidden tabs (`IntersectionObserver` + `document.hidden`) and render a single static frame under `prefers-reduced-motion: reduce`.
8. **Live Code Specimens Over Static Screenshots:** Interactive product concepts (`<ui-square-editor>`, `<ui-square-flow>`, `#architecture` causal stack) are authored as responsive, token-driven HTML/SVG/CSS components rather than static raster screenshots.
9. **Case Study & Mobile Curation Grammar:** Desktop case study headers integrate metadata in the right rail beside the brand contour canvas (reflowing cleanly on mobile), followed by `3/9` chapters, alternating `left`/`right` `<ui-spread>`s, and a brand-tinted Next Case Study card. Mobile (`<= 680px`) preserves textures, canvases, and poster emblems while condensing prose, hiding wide desktop-only diagrams (`.mobile-asset-hide`), and collapsing single-asset grids into `.mobile-single-media`.
10. **Subtle, Earned Easter Eggs & Takeover Modals:** Entry points (`architecture` proportional italic-Serif Specimen Cell-Flash + `CAP`/`X`/`BASE` metric guides + 9-column fluted contour prism on Home's `Col 1 → Col 5 → Col 4` stepped Swiss hero; wireframe skull with 3-band horizontal rest slice flicker + fluted contour prism on About's `Col 1 → Col 4` stepped hero) blend naturally into typography at rest with no badges or underlines. Full-screen takeover modals (`#architecture`) never auto-reopen on reload, mark background DOM `inert`, use an icon-only `×` close button, dock view controls inside the visual stage, use pooled SVG `380ms` view-morph transitions, and dynamically collapse visual layers `01–04` in `LLMS.TXT` mode (`01 · Guardrails` + `02 · Surfaces`).
11. **Synchronized Theme Transitions:** Ink ↔ Paper toggles cross-fade all surfaces, ink, borders, and SVG paths in unison over `280ms cubic-bezier(0.22, 1, 0.36, 1)` via `.theme-transitioning`, explicitly excluding inherited inline wrappers (`.hero-arch-link`, `.serif-em`, `.spec-serif-layer`, `.spec-serif-ch`, `.spec-glyph-serif`, `.rad-mono`, `em`) from nested transitions so headings and inline accents move in lockstep.

---

## 4. Enforced Engineering, Layout & Accessibility Rules
1. **Token Purity, Undefined-Var & Labs Isolation:** Never write raw hex or `rgb()`/`rgba()` literals or undefined `var(--*)` properties (without fallback) in `src/styles/**/*.css` — use tokens from `src/tokens.json` and `color-mix(in srgb, ...)`. Route files under `src/styles/routes/*.css` must wrap every rule inside `@layer layout { ... }` or `@layer components { ... }`. Enforced by `build.mjs` Gate 1 (`compiler/tokens.mjs`). Experiments in `src/labs/<slug>/lab.css` (scoped inside `@layer labs`) and explicit `[data-unmanaged]` subtrees are exempt from literal-color and `infinite` hover-loop bans while still enforcing undefined `var(--*)`, `alt`, `noopener`, broken-link, and `@media (prefers-reduced-motion: reduce)` checks.
2. **WCAG 2.2 AA Contrast:** All 23 pairs per theme (16 text tokens, 1 focus ring `>= 3:1`, 6 brand fills `>= 4.5:1`) must pass in both Ink and Paper. Enforced by Gate 2.
3. **No Mid-Word Line Breaks:** Any inline word split by inner `<span>`/`<i>` tags (e.g., `arch<span class="arch-i">i</span>tecture`) MUST have `white-space: nowrap` in CSS. Enforced by `build.mjs` Gate 5.
4. **Mobile Horizontal Carousel Contract (`data-carousel="rail"`):**
   - Every mobile horizontal snap rail (`<= 680px`, excluding `.mobile-single-media`) MUST declare `data-carousel="rail"`. Enforced by `build.mjs` Gate 5.
   - Opal's `carousel-rail` primitive (`opal/primitives/carousel-rail/`, loaded by `src/scripts/core.js`) creates the accessible Prev/Next buttons with `aria-label`, `disabled` boundary states, and the counter as `[data-opal-part]` elements; `src/styles/components.css` owns their look (chevrons are CSS masks).
   - **Spatial Coupling:** Controls MUST sit immediately above the scrollable strip (`[data-opal-part="row"]` with `01 / N` counter), EXCEPT when a section header sits directly above with zero intervening copy (`data-carousel-dock="<selector>"`, e.g., `02 / Selected Work`).
   - Controls MUST auto-hide (`hidden`) whenever the rail does not horizontally overflow (desktop).
5. **Single-Seam Adjacent Sections (Zero Dead-Space Strips):** Never leave empty negative-space bands trapped between two parallel horizontal rules (e.g., an outgoing section's `border-bottom` plus `padding-bottom` stacked above `.next-section`'s `border-top` or `footer`). Adjacent sections must combine cleanly with **one single horizontal hairline divider** separating them.
6. **Stable Range Sliders:** Any numeric readout placed before an `<input type="range">` must use fixed decimal formatting (`.toFixed(1)`) and a fixed `min-width` (`>= 7ch`) with `font-variant-numeric: tabular-nums` so the slider never shifts horizontally under pointer drag.
7. **Copy & Voice Standards:**
   - Write in Josh's warm, plain-English voice — grounded in craft and people, never compiler or whitepaper jargon.
   - Use **Article** (never "Essay") in all user-facing copy and metadata.
   - Zero em-dashes (`—`) in site UI copy (exempts verbatim SHA-256 locked syndicated articles). Enforced by Gate 5.
   - Mobile copy summaries on `about.html`, case studies, and `#architecture` must pass the deterministic grammar linter in `build.mjs`.
8. **Canonical URLs, Permanent Redirect Registry & Robots Discipline:** Canonical case study slugs are `/work/spotify-encore.html`, `/work/square-online-store.html`, and `/work/amplify-market.html`, and articles live under `/writing/*.html`. Never delete or rename a previously published URL without adding its old path to `legacyFrom` (array of historical paths) in `src/data/site.json` so `build.mjs` emits a static permanent redirect (`<link rel="canonical">` + `meta http-equiv="refresh" content="0"` + `window.location.replace`, **never** combined with `noindex` — enforced by `build.mjs`). Keep `robots.txt` open to AI crawlers (`User-agent: *`) while disallowing `/llms.txt`, `/llms-full.txt`, `/writing/*.md`, and `/rss.xml` for `User-agent: Googlebot` so machine-readable dumps and XML feeds do not trigger Search Console indexing warnings.
9. **Multi-Viewport Collision Prevention & Fixed/Sticky Stage Rules (`CRITICAL_VIEWPORTS`):** Use `100dvh` with `100vh` fallbacks on full-viewport stages so iPadOS/iOS browser chrome never clips bottom controls; pair JS layout mode switches with `window.matchMedia(...)` (never raw `clientWidth` against CSS breakpoints, which diverges across `scrollbar-gutter: stable`); constrain sticky lab stages and right-rail stacks on short-landscape heights (`max-height: 860px` / `600px`) with `minmax(0, 1fr)` grid tracks rather than fixed `min-height` inflation; and keep every route clean across all 10 `CRITICAL_VIEWPORTS` in `tests/visual/helpers.mjs` (`1440×900`, `1280×720`, `1180×700`, `1025×660`, `1024×660`, `820×1180`, `768×1024`, `680×900`, `375×812`, `320×568`), enforced by `npm run test:a11y` in CI.

---

## 5. Workflow, Fast-Path Loop & Deployment Safety
- **Connect the Dots (Zero Drift):** Applies only to architectural, component, route, guardrail, token, or rule changes (never minor CSS spacing/sizing or copy tweaks). When those structural surfaces change, update connected docs (`README.md`, `AGENTS.md`, `.agents/rules/design-system.md`, and `#architecture` when relevant) in the same PR.
- **Fast-Path Inner Loop vs. Pre-PR Gate:**
  - **Inner loop (minor CSS, layout, or copy edits):** Rely on `node build.mjs` (or `npm run dev` watch mode) only and confirm all 6 build gates pass. Do **not** run `npm run test:visual` or `npm run test:a11y` on every minor tweak unless explicitly requested or touching JS/compiler/architecture.
  - **Pixel-neutral refactors (opal extractions, CSS moves):** also run `npm run parity` (diffs against `main` across routes, viewports, and themes; `UNSTABLE` rows are noise, `DIFF` rows are regressions).
  - **Pre-commit / Pre-PR gate:** Run `node build.mjs`, `npm test`, and `npm run test:visual` once before opening or updating a PR.
  - **Environment-First Path Selection & Automatic Live Preview Gate (Standing User Rule):** Before picking any preview, server, browser, or UI delivery path, always check the **execution host** (`uname -s` and `test -d /opt/antigravity`) and the **client surface** (`Desktop`, `iPad`, `iPhone`). Never assume a Remote session is on Desktop — ask once up front (`ask_question`: `Desktop` / `iPad` / `iPhone`) when a workflow choice genuinely depends on the client device and it is not clear from the prompt or attachments. Whenever visual, CSS, token, `<ui-*>`, template, lab, or copy changes are ready for review — and **always before opening or updating a PR** — automatically deliver a preview and pause for visual sign-off unless explicitly asked to open the PR immediately:
    - *Local Desktop (no `/opt/antigravity`):* start/reuse `npm run dev` (`http://127.0.0.1:8000/`); shares `*-darwin.png` baselines.
    - *Remote Cloud VM (`/opt/antigravity`, whether client is `Desktop`, `iPad`, or `iPhone`):* VM `localhost` is never reachable on the client device, so never emit `http://localhost:<PORT>` `.url.json` cards (`https://...` cards like GitHub PRs work everywhere). Keep `DEV_AUTHOR=0 node dev.mjs` (`IsDaemon: true`) running inside the VM, render fresh 2x Retina Chromium preview plates of affected routes (Desktop + Mobile, Ink + Paper; prioritize mobile plates on `iPhone`) into the Artifact Directory, and surface a `visual_preview.md` carousel artifact (`UserFacing: true`).
- **Automatic Agent Routing & Profile Model (`.agents/agents/`, three roles):**
  - **Continual Leader Default:** Any primary agent entering this repo operates as **`lead`** ([`.agents/agents/lead.md`](.agents/agents/lead.md), `pro`). In a default chat session, read `lead.md` once before orchestrating sub-agents.
  - **Standing Model Authorization (User Rule):** `lead` is pre-authorized to pass `Model: "flash"` for `builder` and deep `auditor` tasks, and `Model: "flash_lite"` for fast `auditor` sweeps. The user never needs to name roles or model tiers.
  - **Roles:** **`lead`** (small and medium edits inline, routing, graduation decisions, preview gate, Tomorrow Test); **`builder`** ([`builder.md`](.agents/agents/builder.md)) with path-locked modes `opal` (owns `opal/**`) and `site` (owns `src/**`, `public/`, `compiler/`, `tests/`, docs); **`auditor`** ([`auditor.md`](.agents/agents/auditor.md), read-only, starts with `npm run audit`). Owned globs live in `.agents/scope.json` and are enforced by `node opal/tools/scope-guard.mjs <opal|site|lead>`. Editorial rules (verbatim lock, em-dash ban, `legacyFrom`) are enforced by gates and live in the `builder` site-mode guardrails.
  - **Routing:** quick or medium change → `lead` inline + `node build.mjs`. Evaluate, audit, debug, pre-PR check → `auditor`. Headless behavior, primitives, contract → `builder:opal`. Design system, CSS, `<ui-*>`, labs, templates, copy, SEO → `builder:site`. Graduating a site pattern into opal → `builder:opal` first, then `builder:site` rewires and deletes the local copy. Cross-cutting → `lead` locks contracts, disjoint parallel `builder` waves, `lead` builds, `auditor` (`flash_lite`) sweeps.
- **Opal (headless core, [`opal/OPAL.md`](opal/OPAL.md)):** Vendored from [`joshmateo/opal`](https://github.com/joshmateo/opal) (pinned in `opal/.upstream.json`; bump via `npm run opal:sync -- <tag>` and never edit `opal/` locally in this repo — edit upstream in `joshmateo/opal`, tag a release, and re-sync). Behavioral primitives (`toggle-group`, `carousel-rail`, `dialog`, `theme-toggle`; `data-opal` hooks, ARIA, keyboard, focus), structural-only CSS in `@layer opal`, and a token floor (`opal/contract.json`) ship via content-hashed `<script type="importmap">` + per-route `<link rel="modulepreload">` links in `shell.mjs`. Opal has no theme and no accent; this site owns all visual expression. Read `opal/OPAL.md` before touching interactive behavior, and verify sync/lint/contract with `npm run opal:check` (`npm run audit` is the deterministic auditor entry point via `compiler/audit.mjs`).
- **Agent-Only Design System Catalog (`.agents/skills/portfolio-design-system/SKILL.md`):** Live token, theme, CSS layer, and `<ui-*>` prop inventory lives in `.agents/skills/portfolio-design-system/references/catalog.md` (auto-synced via `node .agents/skills/portfolio-design-system/scripts/sync-catalog.mjs`; verify with `--check` whenever tokens, styles, or `<ui-*>` components change).
- Keep work on a local feature branch (e.g., `feat/*`, `fix/*`, `perf/*`); **never merge to `main` or push to `origin/main` unless the user explicitly asks to deploy**.

---

## 6. Self-Healing & Compound Learning Loop
Surprises, undocumented couplings, and backtracking discovered during green builds must be baked back into the repo instead of evaporating in chat history. Promote each durable discovery using the highest reliable tier:
1. **Tier 1 (`[Gate]` — Preferred):** If it can be caught statically (regex, DOM check, token/layer violation, missing attribute, budget), add a rule to `compiler/gates.mjs` or a regression test in `tests/compiler.test.mjs` (via `builder`, site mode).
2. **Tier 2 (`[Catalog]`):** If a token, CSS layer, or `<ui-*>` prop changed, run `node .agents/skills/portfolio-design-system/scripts/sync-catalog.mjs` and verify with `--check`.
3. **Tier 3 (`[Rule]` — Fallback):** Only if no static gate can catch it (e.g., browser rendering quirk, focus-trap timing, Remote VM preview gotcha), append a single dated bullet (`- [YYYY-MM-DD] ...`) under `### Learned Constraints` below (or under `### Learned Visual Constraints` in `.agents/rules/design-system.md` if purely visual).

**Applies even to green builds:** a passing build does not mean nothing was learned. Capture backtracking, false assumptions, and workarounds before wrap-up (see `lead` Wrap-Up Gate).

**Hygiene Cap:** `### Learned Constraints` plus `### Learned Visual Constraints` hold at most **15 bullets combined** (hard-enforced by `tests/compiler.test.mjs`; `node build.mjs` prints a non-failing warning from 12 bullets or on malformed bullets).

**Escalation to a hard build gate:** promote the cap check into `build.mjs` as a failing gate only if (a) the cap is breached on a branch that passed the inner loop twice, (b) a PR reaches review with `npm test` skipped or red on this check, or (c) `Learned Constraints` bullets start going undated or unpruned across PRs. Until then the warning plus the test is enough. When adding past the cap, graduate recurring patterns into Tier 1 or prune rules already enforced by code.

### Where a discovery lives (Rule of Two)
Statically catchable → a gate (`opal/tools/` for primitive, contract, or generic a11y/structure; `compiler/gates.mjs` otherwise). Mentions site classes, routes, copy, or brand → this file. Otherwise default site-local and promote to opal on the second occurrence or second consuming site. `labs/` and `[data-unmanaged]` exemptions never become Learned Constraints.

### Learned Constraints
<!-- Tier 3 only. One dated line per bullet, max 15. Format: - [YYYY-MM-DD] constraint and why. -->
- [2026-12-28] Hover-only motion needs touch parity: every `:hover` illustration must also fire on mobile tap (JS-driven), or phones get a dead card (9508f9f, 026e582).
- [2026-12-29] Functions handed to `registerCanvas` as `draw`/`tick` run every frame, so the no-`getBoundingClientRect`-per-frame rule applies to them too; the gate only sees explicit `requestAnimationFrame` loops.
- [2026-12-28] Sticky mobile lab stages must sit inside `(max-width: 1080px) and (min-height: 560px)`; in landscape they swallow the viewport (3b87da8).
- [2026-12-28] View Transitions: use `animation-duration: 0s`, not `animation: none`, on UA pseudo-elements (`none` drops group transforms), and skip stage morphs when `scrollY >= 16` (a6ba1e8).
- [2026-12-30] Playwright `setViewportSize` updates `window.innerHeight` before Chromium commits CSS `100dvh`/`@media` layout; with `page.clock` paused, always resize via `setViewportStable` (`helpers.mjs`) rather than `waitForFunction` (`raf` polling hangs) or sub-ms `MessageChannel` spins.
