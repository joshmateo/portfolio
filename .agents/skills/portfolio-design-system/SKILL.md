---
name: portfolio-design-system
description: >-
  On-demand lookup skill for the joshmateo.com auto-generated design system catalog
  (primitive/semantic tokens, Ink/Paper values, WCAG 2.2 AA roles, active <ui-*>
  attributes, authoring skeletons, and CSS layer sizes) plus verbatimSha256 safety
  contracts. Use when inspecting or modifying tokens, styles, or <ui-*> templates.
---

# Portfolio Design System Catalog (Lookup Skill)

Follow `AGENTS.md` at the repo root for global guardrails. This skill exists strictly for progressive-disclosure lookups so the live 12 KB inventory stays out of the always-on rule budget.

- **Live Inventory:** Read [references/catalog.md](./references/catalog.md) for exact primitive values, Ink vs. Paper semantic tokens, WCAG 2.2 AA contrast roles, active `<ui-*>` attributes (compiled via `compiler/components/{parser,shell,editorial,specimens}.mjs`), Case Study / Article skeletons, and `src/styles/` (including `src/styles/routes/*.css`) file sizes.
- **Keep Synced:** After changing `src/tokens.json`, `src/styles/` (or `src/styles/routes/*.css`), or `<ui-*>` components in `compiler/components/`, run:
  ```bash
  node .agents/skills/portfolio-design-system/scripts/sync-catalog.mjs
  node .agents/skills/portfolio-design-system/scripts/sync-catalog.mjs --check
  ```
  `npm test` enforces zero drift between the source files and `references/catalog.md`.

## Verbatim Article Hash Safety (`compiler/gates.mjs`)

Syndicated articles lock prose via `verbatimSha256` frontmatter. When refactoring `<ui-article-*>` components or `extractArticleCopyText`:

- Keep `<article class="article-body">` scoping intact.
- Preserve exact stripped chrome selectors:
  - `<aside class="article-hero-meta">` (no nested `<aside>`)
  - `<p class="article-note">`
  - `<p class="article-section-num">`
  - `<span class="editorial-plate-fig">` (no nested `<span>`)
  - `<span class="article-quote-mark">`
  - `<div class="article-diagram-bar">` (no nested `<div>`)
  - `<div class="article-playlist-band">` with **exact 3 closing `</div>` tags**
- Do not prefix `<figcaption>` text or emit unhandled HTML entities (stick to entities decoded in `compiler/gates.mjs`).
