#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveThemeValue } from '../../../../compiler/tokens.mjs';
import { createRegistry } from '../../../../compiler/components.mjs';
import { loadSiteContent } from '../../../../compiler/content.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../../..');
const CATALOG_PATH = path.join(
  ROOT,
  '.agents/skills/portfolio-design-system/references/catalog.md'
);

function walkCssFiles(dir, base = dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkCssFiles(full, base));
    } else if (entry.name.endsWith('.css')) {
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.length === 0 ? 0 : content.split(/\r?\n/).length;
      const bytes = Buffer.byteLength(content, 'utf8');
      out.push({
        rel: `src/styles/${path.relative(base, full).split(path.sep).join('/')}`,
        lines,
        bytes,
      });
    }
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

function escapeCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function formatTokenValue(raw, resolved) {
  if (raw === undefined) return '*(inherited)*';
  const rawStr = String(raw).trim();
  const resStr = String(resolved).trim();
  if (rawStr === resStr) return `\`${escapeCell(resStr)}\``;
  return `\`${escapeCell(rawStr)}\` → \`${escapeCell(resStr)}\``;
}

function inspectComponentHandler(fn) {
  const src = fn.toString();
  // Match function parameter list to check if handler declares a `slot` parameter
  const headerMatch = src.match(/^[^(]*\(([^)]*)\)/);
  const params = headerMatch ? headerMatch[1].trim() : '';
  const acceptsSlot = /\bslot\b/.test(params);

  const attrs = new Set();
  const attrRe = /\battrs(?:\.([a-zA-Z0-9_]+)|\[['"]([a-zA-Z0-9_-]+)['"]\])/g;
  let m;
  while ((m = attrRe.exec(src)) !== null) {
    attrs.add(m[1] || m[2]);
  }
  return {
    acceptsSlot,
    attrs: [...attrs].sort((a, b) => a.localeCompare(b)),
  };
}

function buildContrastRoles(contrast = {}) {
  const roles = new Map();
  const addRole = (token, role) => {
    const list = roles.get(token) || [];
    if (!list.includes(role)) list.push(role);
    roles.set(token, list);
  };

  for (const key of contrast.text || []) {
    addRole(key, 'text `>= 4.5:1`');
  }
  if (contrast.focus) {
    addRole(contrast.focus, 'focus `>= 3:1`');
  }
  for (const pair of contrast.fills || []) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const [fillKey, inkKey] = pair;
    addRole(fillKey, `fill bg w/ \`--${inkKey}\` \`>= 4.5:1\``);
    addRole(inkKey, `fill ink on \`--${fillKey}\` \`>= 4.5:1\``);
  }
  return roles;
}

function buildSystemCatalog(root = ROOT) {
  const tokens = JSON.parse(fs.readFileSync(path.join(root, 'src/tokens.json'), 'utf8'));
  const { rawSiteData: siteData } = loadSiteContent(path.join(root, 'src'));

  const { primitives = {}, themes = {}, contrast = {} } = tokens;
  const inkTheme = themes.ink || {};
  const rawPaperTheme = themes.paper || {};
  const paperTheme = { ...inkTheme, ...rawPaperTheme };
  const contrastRoles = buildContrastRoles(contrast);

  // 1. Primitive foundations
  const colorEntries = Object.entries(primitives.color || {});
  const nonColorGroups = Object.entries(primitives).filter(([group]) => group !== 'color');

  const nonColorSections = nonColorGroups.map(([group, map]) => {
    const prefix = group === 'font' || group === 'type' ? `${group}-` : '';
    const rows = Object.entries(map || {}).map(([k, v]) => {
      const cssVar = `--${prefix}${k}`;
      return `| \`${cssVar}\` | \`${escapeCell(v)}\` |`;
    });
    return `### \`primitives.${group}\`\n\n| CSS Variable | Value |\n|---|---|\n${rows.join('\n')}`;
  });

  const colorList = colorEntries
    .map(([k, v]) => `\`${k}\` (\`${v}\`)`)
    .join(', ');

  // 2. Semantic theme tokens (ink vs. paper)
  const semanticKeys = [...new Set([...Object.keys(inkTheme), ...Object.keys(rawPaperTheme)])];
  const themeRows = semanticKeys.map((key) => {
    const inkRaw = inkTheme[key];
    const inkRes = key in inkTheme ? resolveThemeValue(key, inkTheme, primitives) : '';
    const paperRaw = rawPaperTheme[key];
    const paperRes = key in paperTheme ? resolveThemeValue(key, paperTheme, primitives) : '';
    const inkCell = formatTokenValue(inkRaw, inkRes);
    const paperCell = key in rawPaperTheme
      ? formatTokenValue(paperRaw, paperRes)
      : `*(inherits \`ink\`: \`${escapeCell(paperRes)}\`)*`;
    const roleCell = (contrastRoles.get(key) || ['surface/chrome']).join('; ');
    return `| \`--${key}\` | ${inkCell} | ${paperCell} | ${roleCell} |`;
  });

  // 3. Composable <ui-*> component directory
  const registry = createRegistry(siteData, '00000000', {
    core: '00000000',
    home: '00000000',
    about: '00000000',
    case: '00000000',
  });
  const componentRows = Object.entries(registry)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, handler]) => {
      const { acceptsSlot, attrs } = inspectComponentHandler(handler);
      const slotLabel = acceptsSlot ? 'slot' : 'self-closing';
      const attrLabel = attrs.length > 0 ? attrs.map((a) => `\`${a}\``).join(', ') : '*(none)*';
      return `| \`<ui-${name}>\` | ${slotLabel} | ${attrLabel} |`;
    });

  // 4. Stylesheet footprint
  const cssFiles = walkCssFiles(path.join(root, 'src/styles'));
  const totalLines = cssFiles.reduce((sum, f) => sum + f.lines, 0);
  const totalBytes = cssFiles.reduce((sum, f) => sum + f.bytes, 0);
  const cssRows = cssFiles.map(
    (f) => `| \`${f.rel}\` | ${f.lines} | ${(f.bytes / 1024).toFixed(1)} KB |`
  );
  cssRows.push(`| **Total** | **${totalLines}** | **${(totalBytes / 1024).toFixed(1)} KB** |`);

  return `<!-- GENERATED BY .agents/skills/portfolio-design-system/scripts/sync-catalog.mjs — DO NOT EDIT BY HAND -->
# Portfolio Design System Catalog (Agent-Only)

Deterministic inventory generated directly from \`src/tokens.json\`, \`compiler/components.mjs\`, and \`src/styles/\`. Regenerate with:

\`\`\`bash
node .agents/skills/portfolio-design-system/scripts/sync-catalog.mjs
\`\`\`

## 1. Primitive Foundations

${nonColorSections.join('\n\n')}

### \`primitives.color\` (${colorEntries.length} primitives)

${colorList}

## 2. Semantic Theme Tokens (\`ink\` vs. \`paper\`)

\`themes.ink\` emits on \`:root\`; \`themes.paper\` emits on \`[data-theme="paper"]\` and inherits omitted keys from \`ink\`.

| Token | \`ink\` (default) | \`paper\` | WCAG 2.2 AA Role |
|---|---|---|---|
${themeRows.join('\n')}

## 3. Composable \`<ui-*>\` Component Directory

| Component | Content | Active Attributes Read |
|---|---|---|
${componentRows.join('\n')}

### Case Study Template Skeleton

\`\`\`markdown
---
slug: "<slug>"
output: "work/<slug>.html"
url: "/work/<slug>.html"
tag: "Brand"
figure: "04"
years: "2024–2026"
role: "Product Design Lead"
responsibilities: "Strategy · Design Systems"
scope: "Web · Mobile"
headline: "Case study headline."
title: "Case Study Title | Josh Mateo"
ogDescription: "Concise OG summary."
ogImage: "/media/cover.png"
ogImageAlt: "Alt text for OG image"
---
## 00 / Overview
Lead: Short overview lead with *emphasis*.

Left column paragraph.

Right column paragraph.

## 01 / Context
Lead: Chapter lead statement.

### Spread: Topic {align=left}
Heading: Spread heading.
Mobile: Optional explicit 1-sentence mobile summary.

Desktop paragraph one.

Desktop paragraph two.

![Descriptive alt text](/media/...){fig="FIG. 01"}

### Gallery: Explorations {cols=2}
Intro: Optional intro copy.
![First plate](/media/...){fig="FIG. 02A"}
![Second plate](/media/...){fig="FIG. 02B"}

### Index: Key Takeaways {cols=4}
- **01 / Label**: Takeaway summary.

> “Pull quote text.”
\`\`\`

### Article Markdown Skeleton (\`src/content/writing/<slug>/index.md\`)

\`\`\`markdown
---
title: "Article Title"
pageTitle: "Article Title | Josh Mateo"
category: "Article"
publication: "Publication Name"
cardMeta: "Publication Name · 2026"
datePublished: "2026-01-15"
dateLabel: "January 15, 2026"
readTime: "5 min read"
hook: "Short card hook."
summary: "Card summary copy."
description: "Unique meta description."
ogTitle: "Article Title | Josh Mateo"
ogDescription: "Unique OG description."
ogImage: "/media/cover.png"
ogImageAlt: "Alt text for OG image"
---
![Hero illustration alt text](/media/... "Optional visible caption"){wide hero}

Opening paragraph.

> Highlighted callout.

## Section Heading

Body paragraph.
\`\`\`

## 4. Stylesheet Layer & Source Footprint

Compilation order: \`@layer opal, tokens, base, layout, components, utilities, labs;\`.

| File | Lines | Raw Size |
|---|---|---|
${cssRows.join('\n')}
`;
}

const isMain =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  const checkMode = process.argv.includes('--check');
  const next = buildSystemCatalog(ROOT);
  if (checkMode) {
    const existing = fs.existsSync(CATALOG_PATH)
      ? fs.readFileSync(CATALOG_PATH, 'utf8')
      : null;
    if (existing !== next) {
      console.error(
        'Design system catalog is out of sync. Run: node .agents/skills/portfolio-design-system/scripts/sync-catalog.mjs'
      );
      process.exit(1);
    }
    console.log('Design system catalog is in sync.');
  } else {
    fs.mkdirSync(path.dirname(CATALOG_PATH), { recursive: true });
    fs.writeFileSync(CATALOG_PATH, next, 'utf8');
    const relOut = path.relative(ROOT, CATALOG_PATH).split(path.sep).join('/');
    console.log(`Synced ${relOut} (${Buffer.byteLength(next, 'utf8')} bytes).`);
  }
}

export { CATALOG_PATH, buildSystemCatalog };
