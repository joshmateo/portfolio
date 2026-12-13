<a href="https://joshmateo.com">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="media/readme/header-ink.svg">
    <source media="(prefers-color-scheme: light)" srcset="media/readme/header-paper.svg">
    <img alt="Josh Mateo — Portfolio & Design System" src="media/readme/header-ink.svg" width="100%">
  </picture>
</a>

<p align="left">
  <a href="https://joshmateo.com">joshmateo.com</a> &nbsp;//&nbsp;
  <a href="https://joshmateo.com/about">about</a> &nbsp;//&nbsp;
  <a href="https://joshmateo.com/spotify">spotify</a> &nbsp;//&nbsp;
  <a href="https://joshmateo.com/square">square</a> &nbsp;//&nbsp;
  <a href="https://joshmateo.com/amplify">amplify</a> &nbsp;//&nbsp;
  <a href="https://joshmateo.com/llms.txt">llms.txt</a>
</p>

---

### `01 / OVERVIEW`

Hey, I'm Josh—a **Product Design Leader** leading **Design Intelligence at Netflix**, where my team turns product decisions into the shared architecture, standards, and evidence that power the consumer experience across TV, mobile, and web.

This repository is the source for **[joshmateo.com](https://joshmateo.com)**, engineered like a lightweight design system with zero runtime dependencies, strict CSS cascade layers, automated WCAG 2.2 AA contrast validation, and AI-readable indexes.

---

### `02 / TOKEN SYSTEM`

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="media/readme/tokens-ink.svg">
  <source media="(prefers-color-scheme: light)" srcset="media/readme/tokens-paper.svg">
  <img alt="Ink & Paper Design Token Specimen" src="media/readme/tokens-ink.svg" width="100%">
</picture>

```text
@layer tokens, base, layout, components, utilities;
```

All colors, typography (`IBM Plex Sans` / `Serif` / `Mono`), layout measures, and vertical rhythm live in [`src/tokens.json`](src/tokens.json). Raw hex or `rgba()` values inside `src/styles/` fail the build.

---

### `03 / ARCHITECTURE & GUARDRAILS`

| Layer | Source | Role |
|---|---|---|
| **Tokens** | [`src/tokens.json`](src/tokens.json) | Two-tier `primitives` → semantic `ink` & `paper` themes |
| **Styles** | [`src/styles/`](src/styles) | Layered CSS compiled into content-hashed `styles/main.css` |
| **Data** | [`src/data/site.json`](src/data/site.json) | Routes, case studies, writing, SEO, Open Graph & JSON-LD |
| **Templates** | [`src/pages/`](src/pages) | Semantic HTML composed with build-time `<ui-*>` components |
| **Runtime** | [`scripts/site.js`](scripts/site.js) | Ink/Paper theme switcher, hover plates, scroll choreography |
| **Compiler** | [`build.mjs`](build.mjs) | Zero-dependency Node.js compiler, linter & WCAG 2.2 AA validator |

<details>
<summary><strong>View automated CI &amp; build guardrails</strong></summary>
<br>

Every local build (`npm run build`) and GitHub Actions deploy ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)) enforces:

- **Token Discipline** — Rejects unresolved `{primitive}` references and hardcoded hex/`rgb()` colors in `src/styles/`.
- **WCAG 2.2 AA Contrast** — Computes relative luminance across both `ink` and `paper` themes (`≥ 4.5:1` text & filled interactive states; `≥ 3.0:1` focus rings).
- **Asset & Layout Integrity** — Verifies every internal route, media file on disk, `alt` attribute, and image `width`/`height` for zero CLS.
- **Unique Social & SEO Attribution** — Enforces unique titles, descriptions, and Open Graph preview cards per page, plus page-specific Schema.org `JSON-LD`.
- **AI / LLM Readability** — Generates [`llms.txt`](https://joshmateo.com/llms.txt), [`llms-full.txt`](https://joshmateo.com/llms-full.txt), [`sitemap.xml`](https://joshmateo.com/sitemap.xml), and [`robots.txt`](https://joshmateo.com/robots.txt).

</details>

---

### `04 / WORKFLOW`

```bash
npm run build   # compiles styles, pages, sitemap, and llms.txt
npm run serve   # local preview at http://localhost:8000
```

Pushing to `main` validates the full design system via GitHub Actions and deploys automatically to **https://joshmateo.com**.

---

<sub>`JOSH MATEO` &nbsp;·&nbsp; Seattle, WA &nbsp;·&nbsp; <a href="https://joshmateo.com">Portfolio</a> &nbsp;·&nbsp; <a href="https://www.linkedin.com/in/joshmateo/">LinkedIn</a> &nbsp;·&nbsp; <a href="https://www.threads.net/@joshmateo">Threads</a></sub>
