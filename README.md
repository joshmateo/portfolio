<a href="https://joshmateo.com">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/masthead-ink.svg">
    <source media="(prefers-color-scheme: light)" srcset="./.github/masthead-paper.svg">
    <img alt="joshmateo.com · Shaping the architecture for quality." src="./.github/masthead-ink.svg" width="100%">
  </picture>
</a>

<p align="right">
  <a href="https://joshmateo.com"><kbd>joshmateo.com ↗</kbd></a>&nbsp;
  <a href="https://joshmateo.com/rss.xml"><kbd>rss.xml ↗</kbd></a>&nbsp;
  <a href="https://joshmateo.com/llms.txt"><kbd>llms.txt ↗</kbd></a>&nbsp;
  <a href="https://joshmateo.com/llms-full.txt"><kbd>llms-full.txt ↗</kbd></a>
</p>

---

<sub><samp>01 / OVERVIEW</samp></sub>

Source repository for **[joshmateo.com](https://joshmateo.com)**, the portfolio of **Josh Mateo** (Senior Manager, Product Design leading **Design Intelligence** at **Netflix**; previously created **Hawkins** at Netflix and **Encore** at Spotify).

Colors, themes, surfaces, folder-based writing, isolated labs, and mobile copy edits all compile through a **zero-dependency Node.js static compiler** ([`build.mjs`](build.mjs) + [`compiler/`](compiler)) with layered CSS and automated quality gates that block deploys if anything breaks.

<table width="100%">
  <tr>
    <td width="33%" valign="top">
      <sub><samp>STAGE 01 · SOURCE FILES</samp></sub><br>
      <strong>Single Source of Truth</strong><br>
      <sub><a href="src/tokens.json"><code>src/tokens.json</code></a>, <a href="src/content"><code>src/content/*.md</code></a> (full-site Markdown CMS), <a href="src/labs"><code>src/labs/</code></a>, <code>&lt;ui-*&gt;</code> templates, and token-only CSS.</sub>
    </td>
    <td width="34%" valign="top">
      <sub><samp>STAGE 02 · BUILD PIPELINE</samp></sub><br>
      <strong>Atomic Compiler (~0.65s)</strong><br>
      <sub><a href="build.mjs"><code>build.mjs</code></a> stages assets and HTML into <code>dist-next</code>, runs all build-time quality gates, and swaps atomically into <code>dist/</code>.</sub>
    </td>
    <td width="33%" valign="top">
      <sub><samp>STAGE 03 · PEOPLE &amp; AGENTS</samp></sub><br>
      <strong>Multi-Surface Output</strong><br>
      <sub>Static HTML, paginated <code>/writing/</code> and <code>/labs/</code>, per-article <code>.md</code> siblings, <a href="https://joshmateo.com/rss.xml"><code>rss.xml</code></a>, Schema.org metadata, <a href="https://joshmateo.com/llms.txt"><code>llms.txt</code></a>, and bounded <a href="https://joshmateo.com/llms-full.txt"><code>llms-full.txt</code></a>.</sub>
    </td>
  </tr>
</table>

---

<sub><samp>02 / BUILD PIPELINE &amp; PERFORMANCE</samp></sub>

- **Atomic Builds ([`build.mjs`](build.mjs)):** Zero-dependency Node.js compiler (~0.65s full build) that stages all copied assets and rendered outputs into `dist-next` before swapping atomically into `dist/`, preventing partial builds or stale preview states.
- **Route-Scoped CSS Bundles:** Core tokens, base rules, and shared `<ui-*>` layout live in `main.css`, while heavy page-specific styles split cleanly into content-hashed route bundles (`?v=<hash>`) wrapped strictly in `@layer layout` / `@layer components`:
  - `main.css` (`50.9 KB` / `95.0 KB` budget): Semantic tokens, Opal structural layer, typography, masthead, footer, and shared editorial primitives (all routes).
  - `home.css` (`56.3 KB`, `107.2 KB` combined): Hero doorway, Approach illustrations, Selected Work posters, and `#architecture` chamber (`/` only).
  - `about.css` (`23.9 KB`, `74.8 KB` combined): About stepped hero, skull trigger, experience spine, and coda (`/about.html` only).
  - `case.css` (`27.1 KB`, `78.0 KB` combined): Case study hero monograph, principles grid, and Square interactive specimens (`/work/*` only).
  - `article.css` (`14.8 KB`, `65.7 KB` combined): Long-form article layout, diagrams, and playlist chrome (`/writing/*` articles only).
- **Route-Scoped JS Bundles:** Client JavaScript is split by route and content-hashed (`?v=<hash>`) so reading pages never download interactive canvas or editor engines:
  - `core.js` (`23.5 KB` / `45.0 KB` budget): Theme polarity bootstrap, nav blur, shared utilities, and Opal primitive adapters (all routes).
  - `home.js` (`137.8 KB`): Hero contour canvas and `#architecture` causal stack (`/` only).
  - `about.js` (`53.0 KB`): Extruded hero canvas and skull trigger (`/about.html` only).
  - `case.js` (`7.0 KB`): Case-study editors and media rails (`/work/*` only).
- **Self-Hosted Typography:** Four latin `.woff2` subsets (`IBM Plex Sans` variable 400-500, `IBM Plex Serif` 400i, `IBM Plex Mono` 400/500; `74.5 KB` total) served from [`public/fonts/`](public/fonts) with `<link rel="preload">` hints and metric-matched `@font-face` fallbacks. Zero third-party font requests and zero hero layout shift.

---

<sub><samp>03 / CONTENT, SYNDICATION &amp; ISOLATED LABS</samp></sub>

- **Zero-Dependency Markdown CMS ([`src/content/`](src/content)):** All human-authored copy, metadata, case studies ([`src/content/work/*.md`](src/content/work)), and articles ([`src/content/writing/<slug>/index.md`](src/content/writing)) live in plain Markdown files with YAML frontmatter, automatic binary image dimension detection, optional `Mobile:` summary overrides, and opt-in `verbatimSha256` warning locks (see [`src/content/README.md`](src/content/README.md)). Auto-populates Home's top 4 featured cards (`<ui-featured-writing limit="4" />`) and generates paginated `/writing/index.html` (12 items per page). Non-featured articles fall back to `site.defaultWritingOg` while keeping titles and descriptions unique.
- **Syndication &amp; AI Endpoints ([`compiler/seo.mjs`](compiler/seo.mjs)):** Emits `/rss.xml` (linked in `<head>`), `<lastmod>` in `sitemap.xml`, and per-article `/writing/<slug>.md` endpoints linked from `llms.txt` (disallowed for `Googlebot` in `robots.txt` while kept open for AI crawlers). Caps `llms-full.txt` to core pages, case studies, and the top 5 featured/recent articles.
- **Isolated Labs ([`src/labs/<slug>/`](src/labs)):** Each experiment holds its own `index.html`, optional `lab.css` (compiled into `@layer labs` as a separate hashed stylesheet outside `main.css`), and optional `lab.js` (loaded strictly as `<script type="module">`), while `/labs/index.html` compiles its own isolated archive landing (`labs-home.css` + `labs-home.js` hydrated from [`src/content/labs.md`](src/content/labs.md)). Core portfolio pages (`/`, `/about.html`, `/work/*`, `/writing/*`) load zero lab CSS or JS (asserted at build time). Internal `_`-prefixed starter directories (such as `_template/`) are skipped at build time. Labs (and explicit `[data-unmanaged]` subtrees) are exempt from the strict token color linter and `infinite` hover-loop ban, while still enforcing undefined `var(--*)` checks, balanced CSS syntax, `prefers-reduced-motion`, `alt`, `width`/`height`, `rel="noopener noreferrer"`, root-relative asset paths, and broken-link checks.

---

<sub><samp>04 / TESTING &amp; QUALITY GATES</samp></sub>

Every local build and GitHub Actions run ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)) verifies the site across three layers:

1. **Build-Time Quality Gates ([`build.mjs`](build.mjs), [`compiler/gates.mjs`](compiler/gates.mjs), [`compiler/tokens.mjs`](compiler/tokens.mjs)):**
   - Token purity and undefined `var(--*)` linting across `src/styles/**/*.css` (with strict `@layer layout` / `@layer components` checks on route CSS and explicit `[data-unmanaged]` escape-hatch scoping), WCAG 2.2 AA contrast verification (23 pairs per theme across Ink and Paper), CSS brace/parenthesis balance checks, internal route and root-relative asset path checks, unreplaced `<!--SLOT:*-->` content checks, content-hashed `<script type="importmap">` + per-route `<link rel="modulepreload">` verification for Opal primitives (`toggle-group`, `carousel-rail`, `dialog`, `theme-toggle`), opt-in `verbatimSha256` article warnings, zero em-dashes in UI copy, mid-word wrap protection, play-once hover (all non-lab routes) and carousel contracts, and hard byte budgets (`main.css` <= `95 KB`, combined route CSS <= `180 KB`, `core.js` <= `45 KB`, plus media size reporting).
2. **Compiler Unit Tests (`npm test`):**
   - Zero-dependency `node --test` suite in [`tests/compiler.test.mjs`](tests/compiler.test.mjs) covering composable `<ui-*>` registry components, Markdown/frontmatter/image-dimension compilation, token resolution, WCAG contrast math, CSS minification, undefined `var(--*)` linting, route-scoped CSS guardrails, `[data-unmanaged]` escape-hatch rules, Opal importmap/modulepreload ordering, verbatim article extraction & opt-in warnings, RSS/sitemap generation, `llms-full.txt` article cap, relative path validation, Labs gate exemptions, and agent catalog sync (Opal's own 36 unit + Playwright/Axe fixture tests run upstream in [`joshmateo/opal`](https://github.com/joshmateo/opal)).
3. **Visual Regression &amp; Accessibility (`@playwright/test` + `@axe-core/playwright`):**
   - 51 Chromium site tests covering **15 deterministic visual snapshots** ([`tests/visual/snapshots.spec.mjs`](tests/visual/snapshots.spec.mjs): Ink/Paper, desktop `1440x900` and mobile `375x812`, frozen clock, `reducedMotion: 'reduce'`, stubbed third-party hosts) and **36 smoke, multi-viewport collision, keyboard, and Axe checks** ([`tests/visual/a11y-smoke.spec.mjs`](tests/visual/a11y-smoke.spec.mjs): zero console/page errors, zero overlaps/clipping/overflow across all 10 `CRITICAL_VIEWPORTS` from `1440x900` down to `320x568` including compact laptop `1280x720`, iPad landscape `1180x700` / `1024x660`, iPad portrait `820x1180` / `768x1024`, and `1025px`/`680px` breakpoint seams, `#architecture` native `<dialog>` Tab containment and multi-viewport stage checks, masthead `theme-toggle` polarity checks, `/labs/` List + Grid view checks, and zero critical or serious WCAG 2.2 AA violations across all 10 core routes; `npm run test:a11y` and `npm run opal:check` run in CI).

---

<sub><samp>05 / REPOSITORY MAP</samp></sub>

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <sub><samp>01 · </samp><a href="src/tokens.json"><code>src/tokens.json</code></a></sub><br>
      <strong>Design Tokens</strong><br>
      <sub>33 primitive colors, 3 fonts (<code>IBM Plex Sans</code>, <code>Serif</code>, <code>Mono</code>), and type/space/motion primitives mapped to dark (<code>ink</code>) and light (<code>paper</code>) themes.</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>02 · </samp><a href="src/styles"><code>src/styles/</code></a></sub><br>
      <strong>Layered &amp; Route-Scoped Styles</strong><br>
      <sub>Core <code>base</code>/<code>layout</code>/<code>components</code>/<code>utilities</code> (<code>main.css</code>) plus <code>routes/{home,about,case,article}.css</code> compiled under <code>@layer opal, tokens, base, layout, components, utilities, labs;</code>.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <sub><samp>03 · </samp><a href="src/content"><code>src/content/</code></a></sub><br>
      <strong>Markdown Content CMS</strong><br>
      <sub>Plain Markdown files (<a href="src/content/site.md"><code>site.md</code></a>, <a href="src/content/home.md"><code>home.md</code></a>, <a href="src/content/about.md"><code>about.md</code></a>, <a href="src/content/labs.md"><code>labs.md</code></a>, <a href="src/content/404.md"><code>404.md</code></a>, <a href="src/content/work"><code>work/*.md</code></a>, and <a href="src/content/writing"><code>writing/*/index.md</code></a>).</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>04 · </samp><a href="src/labs"><code>src/labs/</code></a></sub><br>
      <strong>Isolated Labs</strong><br>
      <sub>Isolated JS/CSS experiments auto-discovered at build time and hydrated with dossier notes from <code>src/content/labs.md</code>.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <sub><samp>05 · </samp><a href="src/pages"><code>src/pages/</code></a> &amp; <a href="src/scripts"><code>src/scripts/</code></a></sub><br>
      <strong>Structural Shells &amp; Route Scripts</strong><br>
      <sub>SVG/canvas page shells (<code>index.html</code>, <code>about.html</code>) paired with route-scoped vanilla JS (<code>core.js</code>, <code>home.js</code>, <code>about.js</code>, <code>case.js</code>).</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>06 · </samp><a href="build.mjs"><code>build.mjs</code></a>, <a href="compiler"><code>compiler/</code></a> &amp; <a href="tests"><code>tests/</code></a></sub><br>
      <strong>Compiler, Agents &amp; Tests</strong><br>
      <sub>Modular compiler (<code>tokens</code>, <code>content</code>, <code>markdown</code>, <code>rehash-content</code>, <code>components/{parser,shell,editorial,specimens}</code>, <code>condenser</code>, <code>gates</code>, <code>seo</code>), <code>.agents/</code> profile model + auto-synced catalog, and unit/Playwright suites.</sub>
    </td>
  </tr>
</table>

<details>
<summary><sub><samp>VIEW TOKEN &amp; SURFACE DETAILS ↘</samp></sub></summary>
<br>

- **Case Study Brand Colors:** Each case study swaps in its own brand accent (Netflix `#e50914`, Spotify `#1db954`, Square `#0064f0`, Amplify `#f37321`, Personal Plum `#c7568d`) with accessible dark and light theme pairs.
- **Light Frosted Glass:** Elevated cards use a light `blur(2.5px) saturate(1.3)` tint (`48%` fill) instead of heavy blur so background linework stays crisp underneath.
- **12-Column Grid:** Scales up to `1920px` wide, pairing a 3-column index rail with a 9-column reading spine (`60-66ch` line length).
- **Codified Agent Rules:** Design system contracts, role-based agent profiles (`.agents/agents/`), an auto-synced agent-only catalog (`.agents/skills/portfolio-design-system/`), and guardrails live in [`AGENTS.md`](AGENTS.md) and [`.agents/rules/design-system.md`](.agents/rules/design-system.md) so AI collaborators follow the same standards.

</details>

---

<sub><samp>06 / COMMANDS</samp></sub>

| Command | Purpose |
|---|---|
| `node build.mjs` | Compile `dist/`, run all build-time quality gates, and print byte budgets (alias: `npm run build`) |
| `npm run serve` | Preview `dist/` locally at `http://localhost:8000` |
| `npm test` | Run zero-dependency compiler unit tests (`tests/compiler.test.mjs`) |
| `npm run test:a11y` | Run 36 Playwright smoke, multi-viewport collision, keyboard, and Axe checks (runs in CI) |
| `npm run opal:check` | Verify `@joshmateo/opal` headless lint and strict contract against `dist/styles/main.css` |
| `npm run audit` | Deterministic audit: build gates, unit tests, Learned Constraints cap, `@joshmateo/opal` lint/contract, and catalog parity (also runs weekly in `health.yml`) |
| `npm run parity` | Pixel-diffs the working tree against `main` (override with `-- --base=<ref>`) across 11 routes, 4 viewports, Ink/Paper. For refactors that must not change a pixel; builds twice, takes a few minutes. Supports `--route= --vp= --theme=`. Pairs that differ from themselves are reported as UNSTABLE noise, not failures |
| `npm run test:visual` | Run the full 51-test Playwright visual snapshot and a11y suite locally |
| `npm run test:visual:update` | Regenerate local Playwright visual baselines |

Pushing to `main` runs compiler unit tests, all build-time quality gates, and Playwright smoke/Axe checks via GitHub Actions before deploying automatically to **[joshmateo.com](https://joshmateo.com)**.

---

<p align="right">
  <sub><samp>ED. DEC 26 · </samp><a href="https://joshmateo.com">Portfolio</a> · <a href="https://github.com/joshmateo">GitHub Profile</a> · <a href="https://www.linkedin.com/in/joshmateo/">LinkedIn</a> · <a href="https://www.threads.net/@joshmateo">Threads</a></sub>
</p>
