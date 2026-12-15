<a href="https://joshmateo.com/system.html">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/masthead-ink.svg">
    <source media="(prefers-color-scheme: light)" srcset="./.github/masthead-paper.svg">
    <img alt="joshmateo.com · A living system where craft is enforced at build time across one authoritative token graph." src="./.github/masthead-ink.svg" width="100%">
  </picture>
</a>

<p align="right">
  <a href="https://joshmateo.com"><kbd>joshmateo.com ↗</kbd></a>&nbsp;
  <a href="https://joshmateo.com/system.html"><kbd>Interactive System Spec ↗</kbd></a>&nbsp;
  <a href="https://joshmateo.com/llms.txt"><kbd>llms.txt ↗</kbd></a>&nbsp;
  <a href="https://joshmateo.com/llms-full.txt"><kbd>llms-full.txt ↗</kbd></a>
</p>

---

<sub><samp>01 / OVERVIEW</samp></sub>

Source repository for **[joshmateo.com](https://joshmateo.com)**, the portfolio and writing monograph of **Josh Mateo** (Senior Manager, Product Design leading **Design Intelligence** at **Netflix**; built **Hawkins** at Netflix and **Encore** at Spotify).

Every color, typographic step, frosted surface, and mobile narrative edit compiles atomically from a single token and metadata graph with **zero runtime dependencies**, strict CSS `@layer` discipline, and six automated build-time quality gates.

<table width="100%">
  <tr>
    <td width="33%" valign="top">
      <sub><samp>STAGE 01 · INPUT GRAPH</samp></sub><br>
      <strong>Single Source of Truth</strong><br>
      <sub><a href="src/tokens.json"><code>src/tokens.json</code></a>, <a href="src/data/site.json"><code>src/data/site.json</code></a>, semantic <code>&lt;ui-*&gt;</code> templates, and token-only CSS layers.</sub>
    </td>
    <td width="34%" valign="top">
      <sub><samp>STAGE 02 · COMPILER</samp></sub><br>
      <strong>Atomic Node Pipeline</strong><br>
      <sub><a href="build.mjs"><code>build.mjs</code></a> compiles in memory, hashes assets, condenses mobile narratives, and runs 6 quality gates before writing to disk.</sub>
    </td>
    <td width="33%" valign="top">
      <sub><samp>STAGE 03 · DUAL OUTPUT</samp></sub><br>
      <strong>Human + Agent Surfaces</strong><br>
      <sub>10 static HTML routes, cache-busted <code>styles/main.css</code>, Schema.org <code>JSON-LD</code>, <a href="https://joshmateo.com/llms.txt"><code>llms.txt</code></a>, and <a href="https://joshmateo.com/llms-full.txt"><code>llms-full.txt</code></a>.</sub>
    </td>
  </tr>
</table>

---

<sub><samp>02 / BUILD-TIME DESIGN INTELLIGENCE</samp></sub>

Standards only scale when they are enforceable. Every local build (`npm run build`) and GitHub Actions run ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)) blocks deployment unless all six gates pass:

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <sub><samp>GATE 01 · ENFORCED</samp></sub><br>
      <strong>Token Purity Linter</strong><br>
      <sub>Rejects unresolved <code>{primitive}</code> references and raw hex or <code>rgb()</code> color literals in <code>src/styles/*.css</code> outside <code>tokens.json</code>.</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>GATE 02 · 23/23 PASS</samp></sub><br>
      <strong>WCAG 2.2 AA Contrast Audit</strong><br>
      <sub>Computes relative luminance across 16 semantic text tokens, focus rings (<code>&gt;= 3.0:1</code>), and 6 brand fill pairs (<code>&gt;= 4.5:1</code>) in both Ink and Paper themes.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <sub><samp>GATE 03 · SHA-256</samp></sub><br>
      <strong>Verbatim Essay Lock</strong><br>
      <sub>Hashes syndicated article prose against locked <code>verbatimSha256</code> digests in <code>site.json</code> so layout templates evolve without altering published words.</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>GATE 04 · DETERMINISTIC</samp></sub><br>
      <strong>Mobile Narrative Condenser</strong><br>
      <sub>Selects high-signal lead sentences at build time, prevents orphan openers, and curates wide desktop diagrams for narrow viewports.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <sub><samp>GATE 05 · STRICT</samp></sub><br>
      <strong>Route, Media &amp; Punctuation Lint</strong><br>
      <sub>Verifies every internal route, on-disk asset, explicit image <code>width</code>/<code>height</code> for zero CLS, unique Open Graph cards, and zero em-dashes in site copy.</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>GATE 06 · SYNCED</samp></sub><br>
      <strong>Agent Context Compiler</strong><br>
      <sub>Synthesizes <code>llms.txt</code> and <code>llms-full.txt</code> directly from compiled HTML so AI tools read the exact same source of truth as browsers.</sub>
    </td>
  </tr>
</table>

---

<sub><samp>03 / SYSTEM ARCHITECTURE</samp></sub>

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <sub><samp>LAYER 01 · </samp><a href="src/tokens.json"><code>src/tokens.json</code></a></sub><br>
      <strong>Tokens</strong><br>
      <sub>Two-tier <code>primitives</code> (33 colors, <code>IBM Plex Sans</code>, <code>Serif</code>, and <code>Mono</code>) mapped cleanly into semantic <code>ink</code> and <code>paper</code> polarity themes.</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>LAYER 02 · </samp><a href="src/styles"><code>src/styles/</code></a></sub><br>
      <strong>Cascade</strong><br>
      <sub>Strict <code>@layer tokens, base, layout, components, utilities</code> cascade compiled into a single content-hashed <code>styles/main.css</code> bundle.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <sub><samp>LAYER 03 · </samp><a href="src/data/site.json"><code>src/data/site.json</code></a></sub><br>
      <strong>Metadata</strong><br>
      <sub>Authoritative graph for routes, case studies, writing metadata, Open Graph cards, <code>SHA-256</code> digests, and Schema.org <code>JSON-LD</code>.</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>LAYER 04 · </samp><a href="src/pages"><code>src/pages/</code></a></sub><br>
      <strong>Templates</strong><br>
      <sub>Semantic HTML pages composed with build-time <code>&lt;ui-*&gt;</code> editorial spreads, interactive plates, and responsive media grids.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <sub><samp>LAYER 05 · </samp><a href="scripts/site.js"><code>scripts/site.js</code></a></sub><br>
      <strong>Runtime</strong><br>
      <sub>Zero-dependency progressive enhancement for Ink/Paper theme polarity, 12-column X-ray grid overlay, and scroll choreography.</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>LAYER 06 · </samp><a href="build.mjs"><code>build.mjs</code></a></sub><br>
      <strong>Compiler</strong><br>
      <sub>Atomic Node.js compiler, mobile narrative condenser, WCAG 2.2 AA contrast auditor, route linter, and <code>llms.txt</code> generator.</sub>
    </td>
  </tr>
</table>

<details>
<summary><sub><samp>VIEW TOKEN &amp; SURFACE CRAFT DETAILS ↘</samp></sub></summary>
<br>

- **Scoped Brand Polarity:** Case studies dynamically scope brand accents (Netflix Hawkins `#e50914`, Spotify Encore `#1db954`, Square `#0064f0`, Amplify `#f37321`, Personal Plum `#c7568d`) with theme-adaptive WCAG AA pairs across `[data-theme="ink"]` and `[data-theme="paper"]`.
- **Calibrated Frosted Refraction:** Rather than heavy `16px+` blur that washes fine `1px` vector hairlines into flat mud, elevated glass cards calibrate to `blur(2.5px) saturate(1.3)` at `48%` fill so underlying procedural contour arcs refract cleanly.
- **12-Column Swiss Broadsheet Grid:** Fluid `max-width: 1920px` architectural grid pairing 3-column index rails with 9-column narrative spines (`60–66ch` reading measure).

</details>

---

<sub><samp>04 / WORKFLOW</samp></sub>

```bash
npm run build   # compiles tokens, pages, sitemap, and llms.txt + runs all 6 gates
npm run serve   # local preview at http://localhost:8000
```

Pushing to `main` validates the full design system via GitHub Actions and deploys automatically to **[joshmateo.com](https://joshmateo.com)**.

---

<p align="right">
  <sub><samp>SPEC. 001 · </samp><a href="https://joshmateo.com">Portfolio</a> · <a href="https://joshmateo.com/system.html">Living System</a> · <a href="https://github.com/joshmateo">GitHub Profile</a> · <a href="https://www.linkedin.com/in/joshmateo/">LinkedIn</a> · <a href="https://www.threads.net/@joshmateo">Threads</a></sub>
</p>
