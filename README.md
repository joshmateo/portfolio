```text
┌────────────────────────────────────────────────────────────────────────────┐
│  JOSH MATEO  ·  DESIGN INTELLIGENCE  ·  JOSHMATEO.COM          [ 00 / DS ] │
├────────────────────────────────────────────────────────────────────────────┤
│                                                                            │
│      +──────────────────────────────────────────────────────────────+      │
│      │   PRIMITIVES        ──▶   SEMANTIC THEMES    ──▶   OUTPUT    │      │
│      │   tokens.json             ink  /  paper            static    │      │
│      │   ────────────            ──────────────           ──────    │      │
│      │   #0C0D0F  ink-950        --bg / --ink             /         │      │
│      │   #EAE8E1  paper-150      --surface-card           /about    │      │
│      │   #EC3E51  rose           --kw-rose                /spotify  │      │
│      │   #CFB175  brass          --kw-brass  [focus]      /square   │      │
│      │   #73849C  slate          --kw-slate               /amplify  │      │
│      │   #C44D87  plum           --kw-plum                llms.txt  │      │
│      +──────────────────────────────────────────────────────────────+      │
│                                                                            │
│  ◎ ZERO DEPENDENCIES   ◎ WCAG 2.2 AA   ◎ INK / PAPER   ◎ AUTO-DEPLOY       │
└────────────────────────────────────────────────────────────────────────────┘
```

<div align="left">

`JOSH MATEO` &nbsp;·&nbsp; `PORTFOLIO & DESIGN SYSTEM` &nbsp;·&nbsp; **[joshmateo.com ↗](https://joshmateo.com)**

# Improve quality at scale through *craft* and *intelligence*.

> Leading Design Intelligence at Netflix—turning product decisions into the shared architecture, standards, and evidence powering TV, mobile, and web.

`ZERO DEPENDENCIES` &nbsp;/&nbsp; `TWO-TIER TOKENS` &nbsp;/&nbsp; `WCAG 2.2 AA` &nbsp;/&nbsp; `INK & PAPER` &nbsp;/&nbsp; `LLM-READY`

</div>

---

### `01 / ARCHITECTURE`

A static portfolio engineered like a design system—built on a custom zero-dependency Node.js compiler (`build.mjs`), strict CSS cascade layers, and automated accessibility and metadata guardrails.

```text
@layer tokens, base, layout, components, utilities;
```

| Layer | Source | Role |
|---|---|---|
| **Tokens** | `src/tokens.json` | Two-tier `primitives` → semantic `ink` & `paper` themes |
| **Styles** | `src/styles/*.css` | Layered CSS compiled into content-hashed `styles/main.css` |
| **Data** | `src/data/site.json` | Single source of truth for routes, projects, writing, SEO, and JSON-LD |
| **Templates** | `src/pages/*.html` | Semantic markup composed with build-time `<ui-*>` components |
| **Runtime** | `scripts/site.js` | Ink/Paper theme switcher, hover plates, and scroll choreography |
| **Compiler** | `build.mjs` | Validates tokens, WCAG 2.2 AA contrast, routes, assets, and AI indexes |

---

### `02 / TOKEN SYSTEM`

All colors, typography (`IBM Plex Sans` / `Serif` / `Mono`), layout measures, and vertical rhythm live in `src/tokens.json`. Raw hex or `rgba()` literals inside `src/styles/` fail the build.

#### Themes & Chroma Key

| Token | Ink (Default) | Paper | Purpose |
|---|---|---|---|
| `--bg` | `#0C0D0F` | `#EAE8E1` | Primary page canvas |
| `--surface-card` | `#111111` | `#E3E1DA` | Elevated editorial plates & cards |
| `--ink` | `#F5F3EE` | `#0C0D0F` | Primary display & body typography |
| `--kw-rose` | `#EC3E51` | `#C9253A` | Tenet `01.1` / primary editorial accent |
| `--kw-brass` | `#CFB175` | `#765A20` | Focus ring, publication accents & chrome |
| `--kw-slate` | `#73849C` | `#4C607A` | Tenet `01.3` / structural accent |
| `--kw-plum` | `#C44D87` | `#852152` | Registration chroma key |

#### Brand Accents (WCAG-Adaptive)

| Case Study | Route | Ink Accent | Paper Accent |
|---|---|---|---|
| **Spotify Central Design** | [`/spotify`](https://joshmateo.com/spotify) | `#1DB954` | `#0F7A35` |
| **Square Online Store** | [`/square`](https://joshmateo.com/square) | `#0064F0` | `#0064F0` |
| **Amplify Market** | [`/amplify`](https://joshmateo.com/amplify) | `#F37321` | `#B54A0B` |

---

### `03 / BUILD GUARDRAILS & MACHINE READABILITY`

Every local build and GitHub Actions run enforces the following gates before deployment:

- **Token Discipline** — Rejects unresolved `{primitive}` references and hardcoded hex/`rgb()` colors in `src/styles/`.
- **WCAG 2.2 AA Contrast** — Computes relative luminance across both `ink` and `paper` themes (`≥ 4.5:1` for text and filled interactive states; `≥ 3.0:1` for focus rings).
- **Asset & Layout Integrity** — Verifies every internal route, media file on disk, `alt` attribute, and image `width`/`height` for zero CLS.
- **Unique Social & SEO Attribution** — Enforces unique titles, descriptions, and Open Graph preview cards across every public page, plus page-specific Schema.org `JSON-LD`.
- **AI / LLM Indexes** — Generates [`llms.txt`](https://joshmateo.com/llms.txt), [`llms-full.txt`](https://joshmateo.com/llms-full.txt), [`sitemap.xml`](https://joshmateo.com/sitemap.xml), and [`robots.txt`](https://joshmateo.com/robots.txt).

---

### `04 / WORKFLOW`

Edit files in `src/` or `scripts/`, then compile and preview locally:

```bash
npm run build   # compiles styles, pages, sitemap, and llms.txt
npm run serve   # local preview at http://localhost:8000
```

Pushing to `main` triggers [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which validates the full design system and deploys directly to **https://joshmateo.com**.

---

<sub>`JOSH MATEO` &nbsp;·&nbsp; Seattle, WA &nbsp;·&nbsp; <a href="https://joshmateo.com">Portfolio</a> &nbsp;·&nbsp; <a href="https://www.linkedin.com/in/joshmateo/">LinkedIn</a> &nbsp;·&nbsp; <a href="https://www.threads.net/@joshmateo">Threads</a></sub>
