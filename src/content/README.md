# Content Authoring Guide (`src/content/`)

Every piece of copy, metadata, case study narrative, and article across **joshmateo.com** lives in plain Markdown files inside this folder. You can edit any file directly in GitHub Web (Desktop or iPad), Obsidian, iA Writer, or VS Code without touching HTML, SVGs, or AI credits.

---

## 1. Where Everything Lives

| File | Controls |
|---|---|
| [`site.md`](./site.md) | Global bio, SEO defaults, top nav, footer links, `/writing/` header, and external talks |
| [`home.md`](./home.md) | Home hero, `01 / Approach` cards, `Hawkins` NDA row, and the `#architecture` ("Under the Hood") modal |
| [`about.md`](./about.md) | About hero, 4 career stats, `01 / Experience` intro, Career timeline & reflections, and `02 / Elsewhere` |
| [`labs.md`](./labs.md) | `/labs/` archive metadata, 3 interactive study dossiers (`Sculpt`, `Glitch`, `Optics`), and Z.03 Study Notes |
| [`404.md`](./404.md) | `/404.html` headline, subhead, and recovery links |
| [`work/*.md`](./work) | Case studies (`spotify-encore.md`, `square-online-store.md`, `amplify-market.md`) — SEO, Home poster row, and full story |
| [`writing/<slug>/index.md`](./writing) | Articles — frontmatter, Markdown prose, figures, pull-quotes, playlists, and diagrams |

---

## 2. Everyday Editing Syntax

### Inline Formatting
- `*italic*` renders italic emphasis (automatically styled with `IBM Plex Serif` on Home/About heroes & `#architecture`, callout tint on Approach headlines, and editorial italic in case studies/articles).
- `**bold**` renders bold text.
- `[Link label](https://...)` renders an external link (automatically adding `target="_blank" rel="noopener noreferrer"`).
- `[Link label](/work/spotify-encore.html)` renders an internal link.
- Avoid em-dashes (`—`) in site UI copy (use commas, colons, periods, or en-dashes `–` for date ranges like `2019–Present`). Syndicated articles are exempt.

### Images (Auto-Sized)
Drop images under `public/media/...` and reference them with standard Markdown — pixel `width` and `height` are read automatically from the image file on disk:

```markdown
![Descriptive alt text](/media/folder/image.webp)
```

Optional modifiers inside `{...}`:
- Articles: `![Alt text](/media/writing/slug/hero.webp "Optional visible caption"){wide hero}`
- Case studies / About: `![Alt text](/media/square/01.webp){fig="FIG. 01" scroll=560 paper}` or `{bleed}`

### Mobile Copy Overrides (`Mobile:`)
Multi-paragraph spreads, About roles, and `#architecture` chapters automatically pick a clean 1-sentence summary for phones (and never fail CI if you write casual or short sentences). To hand-write the exact mobile summary for any block, add a `Mobile:` line:

```markdown
### Spread: Home & Pace {align=left}
Heading: Rooted in Seattle: loud mornings, grey skies, and longing for summer.
Mobile: Life in Seattle with my wife, our daughters, and our Bernese Mountain Dog, Frankie.

First desktop paragraph...

Second desktop paragraph...
```

---

## 3. Case Study Blocks (`work/*.md`)

```markdown
## 00 / Overview
Lead: Opening chapter lead with *italic* emphasis.

Left overview column paragraph.

Right overview column paragraph.

## 01 / Context
Lead: Chapter lead sentence with *italic* emphasis.

### Spread: Kicker Label {align=left}
Heading: Spread headline.
Paragraph one.

Paragraph two.

![Alt text](/media/example.webp){fig="FIG. 02"}

> “Editorial pull quote.”

### Index: Key Takeaways {cols=4}
- **01 / Label**: Takeaway description.
- **02 / Label**: Takeaway description.

### Gallery: Optional Kicker {cols=3}
Intro: Optional gallery intro sentence.
![Alt one](/media/one.webp){fig="FIG. 03A"}
![Alt two](/media/two.webp){fig="FIG. 03B"}
```

---

## 4. Writing Articles (`writing/<slug>/index.md`)

- **New article:** Create `src/content/writing/<your-slug>/index.md` with YAML frontmatter (`title`, `datePublished`, `summary`, `hook`, `featured: true|false`) and write standard Markdown (`## Section Heading`, paragraphs, `1. Ordered list`, `> Pull quote`, `![Alt](/media/... "Caption")`).
- **Special embeds:**
  - Attribution note: `::note[Note: Originally published on [Medium ↗](https://...).]`
  - Spotify playlist: `::playlist[Playlist Title](https://open.spotify.com/embed/playlist/...)`
  - Interactive diagram: `::diagram[paradox-contribute]{caption="..." label="..."}`
- **Opt-in `verbatimSha256`:** Leave `verbatimSha256` out of frontmatter to edit freely. On syndicated articles that include `verbatimSha256`, editing prose prints a non-blocking warning instead of failing deploys; remove `verbatimSha256` to unlock permanently or run `npm run content:rehash` locally to refresh the hash.
- **Renaming a published URL:** Add the old path (without leading slash) to `legacyFrom:` in frontmatter so `build.mjs` emits a permanent redirect automatically.
