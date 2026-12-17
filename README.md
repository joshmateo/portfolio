<a href="https://joshmateo.com">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/masthead-ink.svg">
    <source media="(prefers-color-scheme: light)" srcset="./.github/masthead-paper.svg">
    <img alt="joshmateo.com · Crafting the architecture behind the craft, encoding taste into how teams scale their best work." src="./.github/masthead-ink.svg" width="100%">
  </picture>
</a>

<p align="right">
  <a href="https://joshmateo.com"><kbd>joshmateo.com ↗</kbd></a>&nbsp;
  <a href="https://joshmateo.com/llms.txt"><kbd>llms.txt ↗</kbd></a>&nbsp;
  <a href="https://joshmateo.com/llms-full.txt"><kbd>llms-full.txt ↗</kbd></a>
</p>

---

<sub><samp>01 / OVERVIEW</samp></sub>

Source repository for **[joshmateo.com](https://joshmateo.com)**, the portfolio of **Josh Mateo** (Senior Manager, Product Design leading **Design Intelligence** at **Netflix**; previously created **Hawkins** at Netflix and **Encore** at Spotify).

Colors, themes, surfaces, and mobile copy edits all build from two source files (`tokens.json` and `site.json`) with **no frameworks or npm dependencies**, layered CSS, and six automated checks that block a deploy if anything breaks.

<table width="100%">
  <tr>
    <td width="33%" valign="top">
      <sub><samp>STAGE 01 · SOURCE FILES</samp></sub><br>
      <strong>Single Source of Truth</strong><br>
      <sub><a href="src/tokens.json"><code>src/tokens.json</code></a>, <a href="src/data/site.json"><code>src/data/site.json</code></a>, <code>&lt;ui-*&gt;</code> page templates, and token-only CSS.</sub>
    </td>
    <td width="34%" valign="top">
      <sub><samp>STAGE 02 · BUILD SCRIPT</samp></sub><br>
      <strong>Automated Build Pipeline</strong><br>
      <sub><a href="build.mjs"><code>build.mjs</code></a> + <a href="compiler"><code>compiler/</code></a> compile pages into <code>dist/</code>, trim mobile copy, version CSS/JS, and run 6 quality checks before writing files.</sub>
    </td>
    <td width="33%" valign="top">
      <sub><samp>STAGE 03 · PEOPLE &amp; AGENTS</samp></sub><br>
      <strong>Dual Output</strong><br>
      <sub>9 HTML pages, versioned <code>styles/main.css</code>, Schema.org metadata, <a href="https://joshmateo.com/llms.txt"><code>llms.txt</code></a>, and <a href="https://joshmateo.com/llms-full.txt"><code>llms-full.txt</code></a>.</sub>
    </td>
  </tr>
</table>

---

<sub><samp>02 / AUTOMATED QUALITY CHECKS</samp></sub>

Standards only hold up when they are enforced. Every local build (`npm run build`) and GitHub Actions deploy ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)) fails if any of these six checks break:

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <sub><samp>CHECK 01 · TOKENS</samp></sub><br>
      <strong>No Hardcoded Colors</strong><br>
      <sub>Blocks raw hex or <code>rgb()</code> colors in <code>src/styles/*.css</code> so everything pulls from <code>tokens.json</code>.</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>CHECK 02 · ACCESSIBILITY</samp></sub><br>
      <strong>WCAG 2.2 AA Contrast</strong><br>
      <sub>Tests 23 color pairs per theme (text, focus rings <code>&gt;= 3.0:1</code>, and brand buttons <code>&gt;= 4.5:1</code>) in both Ink and Paper.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <sub><samp>CHECK 03 · ARTICLES</samp></sub><br>
      <strong>Published Copy Lock</strong><br>
      <sub>Checks article text against a saved SHA-256 fingerprint in <code>site.json</code> so layout updates never alter published writing.</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>CHECK 04 · MOBILE</samp></sub><br>
      <strong>Mobile Copy Trimmer</strong><br>
      <sub>Picks clear summary sentences at build time, flags awkward openers, and hides wide desktop diagrams on phones.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <sub><samp>CHECK 05 · LINKS &amp; UI CONTRACTS</samp></sub><br>
      <strong>Routes, Media &amp; Layout Lint</strong><br>
      <sub>Verifies internal links, image dimensions, unique social cards, zero em-dashes in UI copy, mid-word wrap protection, play-once hover motion, and mobile carousel controls.</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>CHECK 06 · AI READABILITY</samp></sub><br>
      <strong>Plain-Text Site Index</strong><br>
      <sub>Generates <code>llms.txt</code> and <code>llms-full.txt</code> straight from the built HTML so AI tools read the exact same content as people.</sub>
    </td>
  </tr>
</table>

---

<sub><samp>03 / HOW IT'S ORGANIZED</samp></sub>

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <sub><samp>01 · </samp><a href="src/tokens.json"><code>src/tokens.json</code></a></sub><br>
      <strong>Tokens</strong><br>
      <sub>33 primitive colors and 3 fonts (<code>IBM Plex Sans</code>, <code>Serif</code>, and <code>Mono</code>) mapped to dark (<code>ink</code>) and light (<code>paper</code>) themes.</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>02 · </samp><a href="src/styles"><code>src/styles/</code></a></sub><br>
      <strong>Styles</strong><br>
      <sub>Layered CSS (<code>tokens</code>, <code>base</code>, <code>layout</code>, <code>components</code>, <code>utilities</code>) compiled into one versioned <code>styles/main.css</code> file.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <sub><samp>03 · </samp><a href="src/data/site.json"><code>src/data/site.json</code></a></sub><br>
      <strong>Content &amp; Metadata</strong><br>
      <sub>Central config for routes, case studies, writing metadata, social cards, article locks, redirects, and Schema.org data.</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>04 · </samp><a href="src/pages"><code>src/pages/</code></a></sub><br>
      <strong>Page Templates</strong><br>
      <sub>HTML pages built with reusable <code>&lt;ui-*&gt;</code> spread, media, quote, card, and illustration components.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <sub><samp>05 · </samp><a href="src/scripts/site.js"><code>src/scripts/site.js</code></a></sub><br>
      <strong>Interactions</strong><br>
      <sub>Vanilla JS for synchronized dark/light theme transitions, accessible mobile carousels, procedural linework canvases, and the architecture modal.</sub>
    </td>
    <td width="50%" valign="top">
      <sub><samp>06 · </samp><a href="build.mjs"><code>build.mjs</code></a> &amp; <a href="compiler"><code>compiler/</code></a></sub><br>
      <strong>Build Pipeline</strong><br>
      <sub>Modular Node.js compiler (<code>tokens</code>, <code>components</code>, <code>condenser</code>, <code>gates</code>, <code>seo</code>) that compiles pages into <code>dist/</code> and writes <code>llms.txt</code>.</sub>
    </td>
  </tr>
</table>

<details>
<summary><sub><samp>VIEW TOKEN &amp; SURFACE DETAILS ↘</samp></sub></summary>
<br>

- **Case Study Brand Colors:** Each case study swaps in its own brand accent (Netflix `#e50914`, Spotify `#1db954`, Square `#0064f0`, Amplify `#f37321`, Personal Plum `#c7568d`) with accessible dark and light theme pairs.
- **Light Frosted Glass:** Elevated cards use a light `blur(2.5px) saturate(1.3)` tint (`48%` fill) instead of heavy blur so background linework stays crisp underneath.
- **12-Column Grid:** Scales up to `1920px` wide, pairing a 3-column index rail with a 9-column reading spine (`60–66ch` line length).
- **Codified Agent Rules:** Design system contracts, component catalogs, and guardrails are documented in [`AGENTS.md`](AGENTS.md) and [`.agents/rules/design-system.md`](.agents/rules/design-system.md) so AI collaborators follow the same standards.

</details>

---

<sub><samp>04 / WORKFLOW</samp></sub>

```bash
npm run build   # compiles pages, styles, redirects, sitemap, and llms.txt into dist/ + runs all 6 checks
npm run serve   # previews dist/ locally at http://localhost:8000
```

Pushing to `main` runs all 6 checks via GitHub Actions and deploys automatically to **[joshmateo.com](https://joshmateo.com)**.

---

<p align="right">
  <sub><samp>ED. DEC 26 · </samp><a href="https://joshmateo.com">Portfolio</a> · <a href="https://github.com/joshmateo">GitHub Profile</a> · <a href="https://www.linkedin.com/in/joshmateo/">LinkedIn</a> · <a href="https://www.threads.net/@joshmateo">Threads</a></sub>
</p>
