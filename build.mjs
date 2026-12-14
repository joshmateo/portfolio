#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'src');

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const write = (rel, content) => {
  const outPath = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, content, 'utf8');
};

const escapeHtml = (str = '') =>
  String(str)
    .replace(/&(?!amp;|lt;|gt;|quot;|#)/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

// ---------------------------------------------------------------------------
// 1. Token Compiler (Primitives -> Semantic Themes: Ink default + Paper)
// ---------------------------------------------------------------------------
function resolveTokenValue(value, primitives, keyName, depth = 0) {
  if (typeof value !== 'string') return value;
  if (depth > 8) throw new Error(`Token reference cycle detected while resolving "${keyName}"`);
  const resolved = value.replace(/\{([a-z0-9_-]+)\.([a-z0-9_-]+)\}/gi, (_, group, token) => {
    const hit = primitives?.[group]?.[token];
    if (hit === undefined) {
      throw new Error(`Unknown token reference "{${group}.${token}}" in "${keyName}"`);
    }
    return hit;
  });
  return /\{[a-z0-9_-]+\.[a-z0-9_-]+\}/i.test(resolved)
    ? resolveTokenValue(resolved, primitives, keyName, depth + 1)
    : resolved;
}

// Resolve a theme token to a literal value, following {primitive} refs and var(--x[, fallback]) chains.
function resolveThemeValue(key, theme, primitives, seen = new Set()) {
  if (seen.has(key)) throw new Error(`Token var() cycle: ${[...seen, key].join(' -> ')}`);
  seen.add(key);
  if (!(key in theme)) throw new Error(`Unknown theme token "--${key}"`);
  const value = resolveTokenValue(theme[key], primitives, key);
  const m = typeof value === 'string' && value.trim().match(/^var\(\s*--([a-z0-9_-]+)\s*(?:,\s*(.+))?\)$/i);
  if (!m) return value;
  if (m[1] in theme) return resolveThemeValue(m[1], theme, primitives, seen);
  if (m[2] !== undefined) return m[2].trim();
  throw new Error(`"--${key}" references undefined token "--${m[1]}"`);
}

// Parse a CSS color to opaque sRGB, compositing any alpha over `backdrop`. Throws on anything unparseable.
function parseCssColor(str, backdrop, label = str) {
  const s = String(str).trim();
  let rgba = null;
  const hex = s.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length <= 4) h = [...h].map((c) => c + c).join('');
    rgba = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    rgba.push(h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1);
  } else {
    const fn = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/i);
    if (fn) {
      const alphaRaw = fn[4];
      const alpha = alphaRaw === undefined ? 1 : alphaRaw.endsWith('%') ? Number(alphaRaw.slice(0, -1)) / 100 : Number(alphaRaw);
      rgba = [Number(fn[1]), Number(fn[2]), Number(fn[3]), alpha];
    }
  }
  if (!rgba || rgba.some((n) => !Number.isFinite(n)) || rgba.slice(0, 3).some((n) => n < 0 || n > 255) || rgba[3] < 0 || rgba[3] > 1) {
    throw new Error(`Contrast check cannot parse color "${s}" (${label}). Use hex or rgb()/rgba().`);
  }
  const [r, g, b, a] = rgba;
  if (a === 1) return [r, g, b];
  if (!backdrop) throw new Error(`Translucent color "${s}" (${label}) needs a backdrop to check contrast`);
  return [r, g, b].map((c, i) => Math.round(c * a + backdrop[i] * (1 - a)));
}

function relativeLuminance([r, g, b]) {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function contrastRatio(c1, c2) {
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

// WCAG 2.2 AA contrast, driven by the "contrast" block in src/tokens.json.
function validateWcagContrast(tokens) {
  const { primitives = {}, themes = {}, contrast } = tokens;
  if (!contrast || !Array.isArray(contrast.text) || !contrast.focus || !Array.isArray(contrast.fills)) {
    throw new Error('src/tokens.json must define contrast.text, contrast.focus, and contrast.fills');
  }
  const failures = [];
  const fmt = (n) => n.toFixed(2);

  for (const themeName of ['ink', 'paper']) {
    const theme = { ...themes.ink, ...themes[themeName] };
    const color = (key, backdrop) => parseCssColor(resolveThemeValue(key, theme, primitives), backdrop, `${themeName} --${key}`);
    const surfaces = { bg: color('bg'), 'surface-card': color('surface-card') };

    // 1.4.3 text tokens >= 4.5:1 on every surface
    for (const key of contrast.text) {
      for (const [name, rgb] of Object.entries(surfaces)) {
        const r = contrastRatio(color(key, rgb), rgb);
        if (r < 4.5) failures.push(`${themeName}: --${key} on --${name} is ${fmt(r)}:1 (text requires >= 4.5:1)`);
      }
    }

    // 1.4.11 focus indicator >= 3:1 on every surface
    for (const [name, rgb] of Object.entries(surfaces)) {
      const r = contrastRatio(color(contrast.focus, rgb), rgb);
      if (r < 3) failures.push(`${themeName}: focus ring --${contrast.focus} on --${name} is ${fmt(r)}:1 (requires >= 3:1)`);
    }

    // 1.4.3 text on filled accents >= 4.5:1
    for (const [fillKey, inkKey] of contrast.fills) {
      const fill = color(fillKey, surfaces.bg);
      const r = contrastRatio(color(inkKey, fill), fill);
      if (r < 4.5) failures.push(`${themeName}: --${inkKey} on --${fillKey} is ${fmt(r)}:1 (requires >= 4.5:1)`);
    }
  }

  if (failures.length > 0) {
    throw new Error(`WCAG 2.2 AA contrast validation failed:\n- ${failures.join('\n- ')}`);
  }
}

function buildCss(tokens) {
  const { primitives = {}, themes = {} } = tokens;
  if (!themes.ink || !themes.paper) {
    throw new Error('src/tokens.json must define themes.ink and themes.paper');
  }
  validateWcagContrast(tokens);

  const sharedVars = {
    ...Object.fromEntries(Object.entries(primitives.font || {}).map(([k, v]) => [`font-${k}`, v])),
    ...(primitives.layout || {}),
    ...Object.fromEntries(Object.entries(primitives.type || {}).map(([k, v]) => [`type-${k}`, v])),
    ...(primitives.space || {}),
  };

  const toVars = (obj) =>
    Object.entries(obj)
      .map(([k, v]) => `  --${k}: ${resolveTokenValue(v, primitives, k)};`)
      .join('\n');

  const inkVars = { ...sharedVars, ...themes.ink };
  const tokenCss = `:root {\n${toVars(inkVars)}\n}\n\n[data-theme="paper"] {\n${toVars(themes.paper)}\n}`;

  const layerNames = ['base', 'layout', 'components', 'utilities'];
  const styleErrors = [];
  const layerCss = layerNames.map((name) => {
    const css = read(`src/styles/${name}.css`).trim();

    // Token discipline: no literal colors in declarations (mask/mask-image alpha gradients are exempt).
    // Comments are blanked but their newlines kept so reported line numbers stay accurate.
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
    const literalColor = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\s*\(|\b(?:white|black|red|green|blue|gray|grey|orange|yellow|purple|pink)\b/i;
    const declRe = /(-{0,2}[a-z][a-z0-9-]*)\s*:\s*([^;{}]+)(?=[;}])/gi;
    let decl;
    while ((decl = declRe.exec(stripped)) !== null) {
      const [, prop, value] = decl;
      if (/^(?:-webkit-)?mask(?:-image)?$/i.test(prop)) continue;
      if (literalColor.test(value)) {
        const line = stripped.slice(0, decl.index).split('\n').length;
        styleErrors.push(`src/styles/${name}.css:${line}: hardcoded color in "${prop}: ${value.trim()}" (use a token from src/tokens.json)`);
      }
    }

    const indented = css
      .split('\n')
      .map((line) => (line ? `  ${line}` : ''))
      .join('\n');
    return `@layer ${name} {\n${indented}\n}`;
  });

  if (styleErrors.length > 0) {
    throw new Error(`Design token lint failed:\n- ${styleErrors.join('\n- ')}`);
  }

  const banner = '/* GENERATED BY build.mjs — edit src/tokens.json or src/styles/ instead */\n';
  const compiled = [
    banner,
    '@layer tokens, base, layout, components, utilities;\n',
    `@layer tokens {\n${tokenCss
      .split('\n')
      .map((l) => (l ? `  ${l}` : ''))
      .join('\n')}\n}`,
    ...layerCss,
  ].join('\n\n') + '\n';

  const hash = crypto.createHash('sha256').update(compiled).digest('hex').slice(0, 8);
  return { compiled, hash };
}

// ---------------------------------------------------------------------------
// 2. Balanced Stack Parser for <ui-*> Build-Time Components
// ---------------------------------------------------------------------------
function parseAttributes(attrStr) {
  const attrs = {};
  const re = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while ((m = re.exec(attrStr)) !== null) {
    const [, name, dq, sq, uq] = m;
    attrs[name] = dq ?? sq ?? uq ?? true;
  }
  return attrs;
}

function findNextTag(html, fromIndex) {
  const re = /<(\/?)ui-([a-z0-9-]+)\b/g;
  re.lastIndex = fromIndex;
  const match = re.exec(html);
  if (!match) return null;

  const start = match.index;
  const isClose = match[1] === '/';
  const name = match[2];

  // Scan forward respecting quotes to find closing '>'
  let i = re.lastIndex;
  let quote = null;
  while (i < html.length) {
    const ch = html[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      break;
    }
    i++;
  }
  if (i >= html.length) {
    throw new Error(`Unclosed <ui-${name}> tag at index ${start}`);
  }

  const rawInner = html.slice(re.lastIndex, i);
  const selfClosing = !isClose && rawInner.trimEnd().endsWith('/');
  const attrSlice = selfClosing ? rawInner.trimEnd().slice(0, -1) : rawInner;

  return {
    start,
    end: i + 1,
    isClose,
    selfClosing,
    name,
    attrs: isClose ? {} : parseAttributes(attrSlice),
  };
}

function renderTemplate(html, registry) {
  // Recursively find matching outermost or innermost <ui-*> nodes via stack
  let current = html;
  while (true) {
    const stack = [];
    let pos = 0;
    let resolvedAny = false;

    while (pos < current.length) {
      const tag = findNextTag(current, pos);
      if (!tag) break;

      if (tag.selfClosing) {
        const handler = registry[tag.name];
        if (!handler) throw new Error(`Unknown component <ui-${tag.name}>`);
        const replacement = handler(tag.attrs, '');
        current = current.slice(0, tag.start) + replacement + current.slice(tag.end);
        resolvedAny = true;
        break;
      }

      if (!tag.isClose) {
        stack.push(tag);
        pos = tag.end;
      } else {
        const open = stack.pop();
        if (!open || open.name !== tag.name) {
          throw new Error(
            `Mismatched closing tag </ui-${tag.name}> (expected ${open ? `</ui-${open.name}>` : 'none'})`
          );
        }
        // Only render innermost pairs first (when inner content has no unresolved <ui- tags)
        const inner = current.slice(open.end, tag.start);
        if (!/<\/?ui-[a-z0-9-]+\b/.test(inner)) {
          const handler = registry[open.name];
          if (!handler) throw new Error(`Unknown component <ui-${open.name}>`);
          const replacement = handler(open.attrs, inner);
          current = current.slice(0, open.start) + replacement + current.slice(tag.end);
          resolvedAny = true;
          break;
        }
        pos = tag.end;
      }
    }

    if (stack.length > 0 && !resolvedAny) {
      throw new Error(`Unclosed <ui-${stack[stack.length - 1].name}> tag`);
    }
    if (!resolvedAny) break;
  }
  return current;
}

// ---------------------------------------------------------------------------
// 3. Component Definitions
// ---------------------------------------------------------------------------
function createRegistry(siteData, cssHash, jsHash) {
  const { site, projects, articles = [], writing = [], pages } = siteData;
  const projectMap = Object.fromEntries(projects.map((p) => [p.slug, p]));
  const articleMap = Object.fromEntries(articles.map((a) => [a.slug, a]));

  // Single source of truth for case-study brand glyphs & hover palette
  const brandGlyphBody = {
    'spotify': `<g class="g-base" stroke-width="1.4">
                  <rect x="4" y="4" width="24" height="24"/>
                  <rect x="32" y="4" width="24" height="24"/>
                  <rect x="60" y="4" width="24" height="24"/>
                  <rect x="4" y="32" width="24" height="24"/>
                  <rect x="60" y="32" width="24" height="24"/>
                  <rect x="4" y="60" width="24" height="24"/>
                  <rect x="32" y="60" width="24" height="24"/>
                  <rect x="60" y="60" width="24" height="24"/>
                </g>
                <rect class="g-fill g-accent g-spin" x="32" y="32" width="24" height="24" stroke-width="1.6"/>
                <circle class="g-dot g-pulse" cx="44" cy="44" r="4.5"/>`,
    'square': `<circle class="g-base g-shift" cx="34" cy="54" r="28" stroke-width="1.5"/>
                <circle class="g-accent g-spin" cx="54" cy="34" r="28" stroke-width="1.6"/>
                <circle class="g-fill g-pulse" cx="54" cy="34" r="14"/>
                <circle class="g-dot" cx="54" cy="34" r="4"/>`,
    'amplify': `<rect class="g-base" x="4" y="4" width="80" height="80" stroke-width="1.5"/>
                <path class="g-accent g-spin" d="M12 76 A64 64 0 0 1 76 12" stroke-width="1.8"/>
                <path class="g-fill g-accent g-lift" d="M24 76 A40 40 0 0 1 64 36 L64 76 Z" stroke-width="1.5"/>
                <circle class="g-dot g-pulse" cx="26" cy="26" r="5"/>`
  };

  const renderBrandGlyph = (slug, cls) => {
    const body = brandGlyphBody[slug];
    return body ? `<svg class="${cls}" viewBox="0 0 88 88" fill="none" aria-hidden="true">${body}</svg>` : '';
  };

  const renderNextBanner = (pageKey) => {
    const idx = projects.findIndex((p) => p.slug === pageKey);
    if (idx === -1) return '';
    const next = projects[(idx + 1) % projects.length];
    const nameHtml = next.heroLogo
      ? `<img class="next-brand-logo next-brand-logo--${escapeHtml(next.slug)}" src="${escapeHtml(next.heroLogo)}" width="${escapeHtml(next.heroLogoW)}" height="${escapeHtml(next.heroLogoH)}" loading="lazy" decoding="async" alt="${escapeHtml(next.tag)}">`
      : `<span class="next-brand-text">${escapeHtml(next.tag)}</span>`;

    return `
    <section class="next-section">
      <a class="next-card" href="${escapeHtml(next.href)}" data-brand="${escapeHtml(next.slug)}">
        <div class="next-card-copy">
          <div class="next-card-top">
            ${nameHtml}
            <h2 class="next-card-years">Next Case Study</h2>
          </div>
          <p class="next-card-title">${escapeHtml(next.cardTitle)}</p>
          <div class="next-card-foot">
            <span class="next-card-scope">${escapeHtml(next.scope)}</span>
            <span class="next-card-cta">Read Case Study <span class="next-card-arrow" aria-hidden="true">→</span></span>
          </div>
        </div>
        <div class="next-card-bay" aria-hidden="true">
          <span class="next-bay-cross-h"></span>
          <span class="next-bay-cross-v"></span>
          ${renderBrandGlyph(next.slug, 'next-glyph')}
        </div>
      </a>
    </section>`;
  };

  const renderArticleFooter = (article) => {
    const sourceHtml = article.externalHref
      ? `<div class="article-colophon-block">
            <p class="article-colophon-label">Original Publication</p>
            <p class="article-colophon-copy">Originally published in <strong>${escapeHtml(article.publication || 'Medium')}</strong>${article.externalLabel ? ` on ${escapeHtml(article.externalLabel)}` : ''}.</p>
            <a class="article-source-link" href="${escapeHtml(article.externalHref)}" target="_blank" rel="noopener noreferrer">Read on ${escapeHtml(article.externalLabel || 'Medium')} <span aria-hidden="true">↗</span></a>
          </div>`
      : article.originalSource
        ? `<div class="article-colophon-block">
            <p class="article-colophon-label">Original Publication</p>
            <p class="article-colophon-copy">Originally published on <strong>${escapeHtml(article.originalSource)}</strong>${article.publication && article.publication !== article.originalSource ? ` (${escapeHtml(article.publication)})` : ''}.</p>
          </div>`
        : '';

    const tagsHtml = Array.isArray(article.tags) && article.tags.length > 0
      ? `<div class="article-colophon-block">
            <p class="article-colophon-label">Topics</p>
            <ul class="article-tag-list">${article.tags.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
          </div>`
      : '';

    const otherWriting = writing.filter((w) => w.href !== `/${article.slug}.html` && w.title !== article.title);
    const moreItemsHtml = otherWriting.map((item) => {
      const isExternal = item.href && /^https?:\/\//.test(item.href);
      const summaryHtml = item.summary ? `<p class="article-more-summary">${escapeHtml(item.summary)}</p>` : '';
      if (!item.href) {
        return `<li class="article-more-item article-more-item--static">
            <div class="article-more-copy">
              <span class="article-more-meta">${escapeHtml(item.meta)}</span>
              <span class="article-more-title">${escapeHtml(item.title)}</span>
              ${summaryHtml}
            </div>
          </li>`;
      }
      const targetAttrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
      const arrow = isExternal ? '↗' : '→';
      return `<li class="article-more-item">
            <a class="article-more-link" href="${escapeHtml(item.href)}"${targetAttrs}>
              <div class="article-more-copy">
                <span class="article-more-meta">${escapeHtml(item.meta)}</span>
                <span class="article-more-title">${escapeHtml(item.title)}</span>
                ${summaryHtml}
              </div>
              <span class="article-more-arrow" aria-hidden="true">${arrow}</span>
            </a>
          </li>`;
    }).join('\n          ');

    return `
    <section class="article-colophon" aria-label="Article attribution and further reading">
      <div class="frame grid-12">
        <div class="article-colophon-rail">
          ${sourceHtml}
          ${tagsHtml}
          <a class="article-back-link" href="/#writing">← All Writing</a>
        </div>
        <aside class="article-colophon-main article-more-writing" aria-label="More writing and speaking">
          <p class="article-colophon-label">More Writing &amp; Speaking</p>
          <ul class="article-more-list">
            ${moreItemsHtml}
          </ul>
        </aside>
      </div>
    </section>`;
  };

  return {
    layout(attrs, slot) {
      const pageKey = attrs.page;
      const pageMeta = pages[pageKey];
      if (!pageMeta) throw new Error(`Missing page metadata for "${pageKey}" in site.json`);

      const isCustom = attrs.mode === 'custom';
      const active = attrs.active || '';
      const description = pageMeta.description || pageMeta.ogDescription || site.defaultDescription;
      const canonical = `${site.domain}${pageMeta.url}`;
      const ogImage = `${site.domain}${pageMeta.ogImage}`;
      const ogUrl = `${site.domain}${pageMeta.url}`;
      const proj = projectMap[pageKey];
      const article = articleMap[pageKey];

      const robotsHtml = pageMeta.noindex
        ? `\n  <meta name="robots" content="noindex">`
        : '';
      const canonicalHtml = pageMeta.noindex
        ? ''
        : `\n  <link rel="canonical" href="${escapeHtml(canonical)}">`;

      const subheadHtml = attrs.subhead
        ? `\n          <p class="case-subhead">${escapeHtml(attrs.subhead)}</p>`
        : '';

      const eyebrowLabel = proj
        ? `Case Study / ${proj.tag}`
        : pageKey === '404'
          ? 'Error / 404'
          : 'Dossier';

      const topHref = pageKey === 'index' ? '#hero-stage' : '#top';
      const workHref = pageKey === 'index' ? '#work' : '/#work';
      const writingHref = pageKey === 'index' ? '#writing' : '/#writing';
      const heroGlyphHtml = proj ? renderBrandGlyph(proj.slug, 'case-hero-glyph') : '';

      const navCrumbLogoHtml = proj
        ? (proj.heroLogo
          ? `<img class="mast-crumb-logo mast-crumb-logo--${escapeHtml(proj.slug)}" src="${escapeHtml(proj.heroLogo)}" width="${escapeHtml(proj.heroLogoW)}" height="${escapeHtml(proj.heroLogoH)}" fetchpriority="high" decoding="async" alt="${escapeHtml(proj.tag)}">`
          : `<span class="mast-crumb-tag">${escapeHtml(proj.tag)}</span>`)
        : '';
      const navCrumbHtml = proj
        ? `\n      <div class="mast-case-crumb"><a class="mast-crumb-back" href="/#work">← Selected Work</a><span class="mast-crumb-sep" aria-hidden="true">/</span>${navCrumbLogoHtml}</div>`
        : article
          ? `\n      <div class="mast-case-crumb"><a class="mast-crumb-back" href="/#writing">← Writing</a><span class="mast-crumb-sep" aria-hidden="true">/</span><span class="mast-crumb-tag">${escapeHtml(article.publication || article.category || 'Essay')}</span></div>`
          : '';

      const ogImageAlt = pageMeta.ogImageAlt || pageMeta.ogTitle;
      const mimeMap = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif' };
      const ogExt = path.extname(pageMeta.ogImage).toLowerCase();
      const ogImageType = mimeMap[ogExt];
      if (!ogImageType) throw new Error(`Unsupported ogImage extension "${ogExt}" on "${pageKey}"`);
      const ogImageDimsHtml = pageMeta.ogImageWidth && pageMeta.ogImageHeight
        ? `\n  <meta property="og:image:width" content="${escapeHtml(pageMeta.ogImageWidth)}">\n  <meta property="og:image:height" content="${escapeHtml(pageMeta.ogImageHeight)}">\n  <meta property="og:image:type" content="${ogImageType}">`
        : '';
      const ogType = (proj || article) ? 'article' : pageKey === 'about' ? 'profile' : 'website';
      const articleAuthorHtml = (proj || article)
        ? `\n  <meta property="article:author" content="${escapeHtml(site.author)}">${article?.datePublished ? `\n  <meta property="article:published_time" content="${escapeHtml(article.datePublished)}">` : ''}`
        : '';

      const personNode = {
        ...site.jsonLd,
        '@id': `${site.domain}/#person`,
      };
      delete personNode['@context'];

      let jsonLdGraph = null;
      if (!pageMeta.noindex) {
        if (pageKey === 'index') {
          jsonLdGraph = {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'WebSite',
                '@id': `${site.domain}/#website`,
                url: `${site.domain}/`,
                name: site.name,
                description,
                publisher: { '@id': `${site.domain}/#person` },
              },
              personNode,
            ],
          };
        } else if (pageKey === 'about') {
          jsonLdGraph = {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'ProfilePage',
                '@id': `${canonical}#profile`,
                url: canonical,
                name: pageMeta.title,
                description,
                mainEntity: { '@id': `${site.domain}/#person` },
              },
              personNode,
            ],
          };
        } else if (proj) {
          jsonLdGraph = {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'Article',
                '@id': `${canonical}#article`,
                url: canonical,
                headline: proj.label,
                description,
                image: ogImage,
                author: { '@id': `${site.domain}/#person` },
                publisher: { '@id': `${site.domain}/#person` },
                keywords: proj.scope,
                isPartOf: { '@id': `${site.domain}/#website` },
              },
              {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'Work', item: `${site.domain}/` },
                  { '@type': 'ListItem', position: 2, name: proj.label, item: canonical },
                ],
              },
              personNode,
            ],
          };
        } else if (article) {
          const articleNode = {
            '@type': 'Article',
            '@id': `${canonical}#article`,
            url: canonical,
            headline: article.title,
            description,
            image: ogImage,
            author: { '@id': `${site.domain}/#person` },
            publisher: { '@id': `${site.domain}/#person` },
            isPartOf: { '@id': `${site.domain}/#website` },
          };
          if (article.datePublished) articleNode.datePublished = article.datePublished;
          if (Array.isArray(article.tags) && article.tags.length > 0) articleNode.keywords = article.tags.join(', ');
          if (article.externalHref) {
            articleNode.sameAs = article.externalHref;
            articleNode.isBasedOn = article.externalHref;
          }
          jsonLdGraph = {
            '@context': 'https://schema.org',
            '@graph': [
              articleNode,
              {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'Writing', item: `${site.domain}/#writing` },
                  { '@type': 'ListItem', position: 2, name: article.title, item: canonical },
                ],
              },
              personNode,
            ],
          };
        }
      }

      const jsonLdHtml = jsonLdGraph
        ? `\n  <script type="application/ld+json">\n  ${JSON.stringify(jsonLdGraph).replace(/</g, '\\u003c')}\n  </script>\n`
        : '';

      const renderArticleHero = (art) => {
        const numPrefix = art.figure ? `<span>${escapeHtml(art.figure)}</span>/ ` : '';
        const dekHtml = art.subtitle
          ? `\n          <p class="article-dek">${escapeHtml(art.subtitle)}</p>`
          : '';
        const dateVal = art.dateLabel
          ? (art.datePublished ? `<time datetime="${escapeHtml(art.datePublished)}">${escapeHtml(art.dateLabel)}</time>` : escapeHtml(art.dateLabel))
          : '';
        const metaItems = [
          `<div class="article-meta-item"><span class="article-meta-label">Author</span><span class="article-meta-value">${escapeHtml(art.author || site.author)}</span></div>`,
          dateVal ? `<div class="article-meta-item"><span class="article-meta-label">Published</span><span class="article-meta-value">${dateVal}</span></div>` : '',
          art.readTime ? `<div class="article-meta-item"><span class="article-meta-label">Reading Time</span><span class="article-meta-value">${escapeHtml(art.readTime)}</span></div>` : '',
          art.publication ? `<div class="article-meta-item"><span class="article-meta-label">Publication</span><span class="article-meta-value">${escapeHtml(art.publication)}</span></div>` : '',
          art.externalHref
            ? `<div class="article-meta-item article-meta-item--source"><span class="article-meta-label">Original Source</span><a class="article-meta-link" href="${escapeHtml(art.externalHref)}" target="_blank" rel="noopener noreferrer">Read on ${escapeHtml(art.externalLabel || 'Medium')} <span aria-hidden="true">↗</span></a></div>`
            : art.originalSource
              ? `<div class="article-meta-item article-meta-item--source"><span class="article-meta-label">Original Source</span><span class="article-meta-value">Originally on ${escapeHtml(art.originalSource)}</span></div>`
              : '',
        ].filter(Boolean).join('\n            ');

        return `    <header class="article-hero">
      <div class="frame grid-12 article-hero-grid">
        <div class="article-hero-head">
          <p class="article-eyebrow">${numPrefix}${escapeHtml(art.category || 'Essay')}</p>
          <h1 class="article-title">${escapeHtml(art.title)}</h1>${dekHtml}
        </div>
        <div class="article-hero-meta">
          ${metaItems}
        </div>
      </div>
    </header>`;
      };

      const headerAndMain = isCustom
        ? `  <main id="main">
${slot.trim()}
  </main>`
        : proj
          ? `  <main id="main" data-case="${escapeHtml(proj.slug)}" style="--case-accent:${escapeHtml(proj.accent || 'var(--accent-brass)')}; --case-accent-text:${escapeHtml(proj.accentText || proj.accent || 'var(--accent-brass)')};">
    <header class="case-monograph">
      <div class="frame grid-12 case-mono-grid">
        <div class="case-mono-left">
          <div class="case-mono-title-bay">
            <h1 class="case-mono-statement">${attrs.headline}</h1>${subheadHtml}
          </div>

          <div class="case-mono-bottom-bar">
            <span class="case-stage-role">${escapeHtml(proj.role)}</span>
            <span class="case-stage-meta">${escapeHtml(proj.responsibilities || proj.scope)}</span>
          </div>
        </div>

        <div class="case-mono-right" id="case-stage" data-case="${escapeHtml(proj.slug)}">
          <canvas class="case-stage-canvas" id="case-hero-canvas" data-case="${escapeHtml(proj.slug)}" aria-hidden="true"></canvas>
          ${heroGlyphHtml}
        </div>
      </div>
    </header>
${slot.trim()}${renderNextBanner(pageKey)}
  </main>`
          : article
            ? `  <main id="main" class="article-main" data-article="${escapeHtml(article.slug)}">
${renderArticleHero(article)}
    <article class="article-body">
${slot.trim()}
    </article>${renderArticleFooter(article)}
  </main>`
            : `  <main id="main">
    <header class="case-header">
      <div class="frame grid-12">
        <p class="case-header-eyebrow">${escapeHtml(eyebrowLabel)}</p>
        <div class="case-header-title">
          <h1 class="case-display">${attrs.headline}</h1>${subheadHtml}
        </div>
      </div>
    </header>
${slot.trim()}${renderNextBanner(pageKey)}
  </main>`;

      return `<!DOCTYPE html>
<!-- GENERATED BY build.mjs — edit src/ instead -->
<html lang="en" id="top">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="author" content="${escapeHtml(site.author)}">
  <meta name="description" content="${escapeHtml(description)}">${robotsHtml}${canonicalHtml}
  <link rel="icon" type="image/png" href="${escapeHtml(site.favicon)}">
  <link rel="alternate" type="text/plain" href="/llms.txt" title="LLMs.txt">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500&family=IBM+Plex+Serif:ital,wght@1,400&display=swap" rel="stylesheet">
  <meta name="theme-color" content="#0c0d0f">
  <script>
    (function(){try{if(localStorage.getItem('jm-theme')==='paper'){document.documentElement.setAttribute('data-theme','paper');var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content','#eae8e1');}}catch(e){}})();
  </script>
  <link rel="stylesheet" href="/styles/main.css?v=${cssHash}">${jsonLdHtml}
  <meta property="og:locale" content="en_US">
  <meta property="og:site_name" content="${escapeHtml(site.name)}">
  <meta property="og:title" content="${escapeHtml(pageMeta.ogTitle)}">
  <meta property="og:description" content="${escapeHtml(pageMeta.ogDescription)}">
  <meta property="og:image" content="${escapeHtml(ogImage)}">${ogImageDimsHtml}
  <meta property="og:image:alt" content="${escapeHtml(ogImageAlt)}">
  <meta property="og:url" content="${escapeHtml(ogUrl)}">
  <meta property="og:type" content="${ogType}">${articleAuthorHtml}

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:url" content="${escapeHtml(ogUrl)}">
  <meta name="twitter:title" content="${escapeHtml(pageMeta.ogTitle)}">
  <meta name="twitter:description" content="${escapeHtml(pageMeta.ogDescription)}">
  <meta name="twitter:image" content="${escapeHtml(ogImage)}">
  <meta name="twitter:image:alt" content="${escapeHtml(ogImageAlt)}">

  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(site.gtagId)}"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', ${JSON.stringify(site.gtagId)});
  </script>

  <title>${escapeHtml(pageMeta.title)}</title>
</head>

<body>
  <a class="skip-link" href="#main">Skip to main content</a>

  <div class="nav-blur-stack" aria-hidden="true"></div>

  <header class="masthead">
    <div class="frame grid-12">
      <div class="mast-brand"><a href="/">${escapeHtml(site.name)}</a></div>${navCrumbHtml}
      <div class="mast-actions">
        <nav class="mast-nav" aria-label="Primary">
          <a href="${workHref}"${active === 'work' ? ' aria-current="page"' : ''}>Work</a>
          <a href="${writingHref}"${active === 'writing' || article ? ' aria-current="page"' : ''}>Writing</a>
          <a href="/about.html"${active === 'about' ? ' aria-current="page"' : ''}>About</a>
          <a class="mast-resume-link" href="/media/JoshMateo-Resume.pdf" download="JoshMateo-Resume.pdf">Resume<svg class="mast-dl-icon" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M7 2.2v6.6M4.2 6.4L7 9.2l2.8-2.8M2.5 11.5h9" stroke="currentColor" stroke-width="1.2" stroke-linecap="square" stroke-linejoin="miter"/></svg></a>
        </nav>
        <button class="theme-toggle" id="theme-toggle" type="button" aria-label="Paper theme" title="Switch between Ink and Paper themes" aria-pressed="false">
          <span class="theme-opt theme-opt--ink" aria-hidden="true">
            <svg class="theme-icon" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="4.5" fill="currentColor" stroke="currentColor" stroke-width="1.3"/>
            </svg>
          </span>
          <span class="theme-opt theme-opt--paper" aria-hidden="true">
            <svg class="theme-icon" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="4.5" stroke="currentColor" stroke-width="1.3"/>
            </svg>
          </span>
        </button>
      </div>
    </div>
  </header>

${headerAndMain}

  <footer>
    <div class="footer-texture-clip" aria-hidden="true">
      <canvas class="footer-texture-canvas" id="footer-sculpture"></canvas>
    </div>
    <div class="vinyl-bleed-clip">
      <div class="vinyl-bleed">
        <svg class="vinyl-disc" viewBox="0 0 240 240" role="img" aria-label="Josh Mateo — Copyright ${site.fallbackYear}, Seattle, WA">
          <defs>
            <path id="vinyl-outer-track" d="M 120,120 m -98,0 a 98,98 0 1,1 196,0 a 98,98 0 1,1 -196,0" />
            <path id="vinyl-mid-track" d="M 120,120 m -74,0 a 74,74 0 1,1 148,0 a 74,74 0 1,1 -148,0" />
          </defs>
          <g class="vinyl-ring-outer">
            <text class="vinyl-text-outer">
              <textPath href="#vinyl-outer-track" startOffset="0%" textLength="602" lengthAdjust="spacing">JOSH MATEO · © ${site.fallbackYear} · SEATTLE, WA · JOSH MATEO · © ${site.fallbackYear} ·</textPath>
            </text>
          </g>
          <g class="vinyl-ring-mid">
            <text class="vinyl-text-mid">
              <textPath href="#vinyl-mid-track" startOffset="0%" textLength="452" lengthAdjust="spacing">craft · intelligence · architecture · seattle ·</textPath>
            </text>
          </g>
        </svg>
      </div>
    </div>

    <div class="frame grid-12">
      <div class="footer-col-left">
        <a class="footer-top-link" href="${topHref}">Top ↑</a>
      </div>
      <div class="footer-col-right">
        <ul class="footer-links footer-links--inline">
          <li><a href="https://www.linkedin.com/in/joshmateo/" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a></li>
          <li><a href="https://www.threads.net/@joshmateo" target="_blank" rel="noopener noreferrer">Threads ↗</a></li>
        </ul>
      </div>
    </div>
  </footer>

  <script defer src="/scripts/site.js?v=${jsHash}"></script>
</body>
</html>
`;
    },

    heading(attrs) {
      const numHtml = attrs.num ? `<span class="case-chapter-num">${escapeHtml(attrs.num)}</span>/ ` : '';
      const leadHtml = attrs.lead ? `\n        <p class="case-chapter-lead">${attrs.lead}</p>` : '';
      return `<section class="case-chapter">
      <div class="frame grid-12">
        <div class="case-chapter-rail">
          <h2 class="case-chapter-title">${numHtml}${escapeHtml(attrs.title)}</h2>
        </div>${leadHtml}
      </div>
    </section>`;
    },

    overview(attrs, slot) {
      const label = attrs.label || 'Overview';
      const num = attrs.num || '00';
      const leadHtml = attrs.lead ? `<p class="editorial-lead">${attrs.lead}</p>` : '';
      const cols = [];
      const colRe = /<!--UI_COL-->([\s\S]*?)<!--\/UI_COL-->/g;
      let m;
      while ((m = colRe.exec(slot)) !== null) {
        cols.push(m[1].trim());
      }
      const extraHtml = cols.length
        ? cols.map((c, idx) => `\n        <div class="${idx === 0 ? 'editorial-overview-sub' : 'editorial-overview-sub-2'}">${c}</div>`).join('')
        : (slot.trim() ? `\n        <div class="editorial-overview-lead" style="margin-top:24px;">${slot.trim()}</div>` : '');
      return `<section class="editorial-band">
      <div class="frame grid-12">
        <div class="editorial-overview-rail">
          <p class="editorial-kicker"><span>${escapeHtml(num)}</span>${escapeHtml(label)}</p>
        </div>
        <div class="editorial-overview-lead">
          ${leadHtml}
        </div>${extraHtml}
      </div>
    </section>`;
    },

    col(_, slot) {
      return `<!--UI_COL-->${slot.trim()}<!--/UI_COL-->`;
    },

    'spread-text'(_, slot) {
      return `<!--UI_SPREAD_TEXT-->${slot.trim()}<!--/UI_SPREAD_TEXT-->`;
    },

    'spread-media'(_, slot) {
      return `<!--UI_SPREAD_MEDIA-->${slot.trim()}<!--/UI_SPREAD_MEDIA-->`;
    },

    spread(attrs, slot) {
      const textMatch = slot.match(/<!--UI_SPREAD_TEXT-->([\s\S]*?)<!--\/UI_SPREAD_TEXT-->/);
      const mediaMatch = slot.match(/<!--UI_SPREAD_MEDIA-->([\s\S]*?)<!--\/UI_SPREAD_MEDIA-->/);
      const textHtml = textMatch ? textMatch[1].trim() : '';
      const mediaHtml = mediaMatch ? mediaMatch[1].trim() : '';
      const kickerHtml = attrs.kicker
        ? `<p class="editorial-kicker">${attrs.num ? `<span>${escapeHtml(attrs.num)}</span>` : ''}${escapeHtml(attrs.kicker)}</p>\n          `
        : '';
      const headingHtml = attrs.heading
        ? `<h3 class="editorial-spread-h3">${escapeHtml(attrs.heading)}</h3>\n          `
        : '';
      const secClasses = ['editorial-band--tight', attrs.class || ''].filter(Boolean).join(' ');
      if (attrs.align === 'right') {
        return `<section class="${secClasses}">
      <div class="frame grid-12">
        <div class="editorial-spread-media--left">
          ${mediaHtml}
        </div>
        <div class="editorial-spread-text--right">
          ${kickerHtml}${headingHtml}${textHtml}
        </div>
      </div>
    </section>`;
      }
      return `<section class="${secClasses}">
      <div class="frame grid-12">
        <div class="editorial-spread-text">
          ${kickerHtml}${headingHtml}${textHtml}
        </div>
        <div class="editorial-spread-media">
          ${mediaHtml}
        </div>
      </div>
    </section>`;
    },

    quote(attrs, slot) {
      const secClasses = ['editorial-quote-band', attrs.class || ''].filter(Boolean).join(' ');
      return `<section class="${secClasses}">
      <div class="frame grid-12">
        <blockquote class="editorial-quote">${slot.trim()}</blockquote>
      </div>
    </section>`;
    },

    'index-grid'(attrs, slot) {
      const isPrinciples = attrs.variant === 'principles';
      const cols = attrs.cols === '4' ? 'editorial-index-grid editorial-index-grid--4' : attrs.cols === '2' ? 'editorial-index-grid editorial-index-grid--2' : 'editorial-index-grid';
      const gridCls = isPrinciples ? `${cols} editorial-principles-grid` : cols;
      const kickerHtml = attrs.kicker
        ? `<p class="editorial-kicker">${attrs.num ? `<span>${escapeHtml(attrs.num)}</span>` : ''}${escapeHtml(attrs.kicker)}</p>\n        `
        : '';
      const secClasses = [isPrinciples ? 'editorial-principles-band' : 'editorial-band', attrs.class || ''].filter(Boolean).join(' ');
      return `<section class="${secClasses}">
      <div class="frame">
        ${kickerHtml}<div class="${gridCls}">
          ${slot.trim()}
        </div>
      </div>
    </section>`;
    },

    'index-item'(attrs, slot) {
      const glyphMap = {
        contextual: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- Linear 5-node hairline sequence (height 62px = 34.4% of 180px 16:9 canvas) -->
            <line class="d-hair" x1="68" y1="90" x2="108" y2="90"/>
            <line class="d-hair" x1="116" y1="90" x2="156" y2="90"/>
            <line class="d-hair" x1="164" y1="90" x2="204" y2="90"/>
            <line class="d-hair" x1="212" y1="90" x2="252" y2="90"/>
            <!-- Illuminated flow progress line (draws from start to step 4 on hover) -->
            <line class="d-focal d-ctx-progress" x1="64" y1="90" x2="201" y2="90"/>
            <circle class="d-fill-bg d-hair" cx="64" cy="90" r="3.5"/>
            <circle class="d-fill-bg d-hair" cx="112" cy="90" r="3.5"/>
            <circle class="d-fill-bg d-hair" cx="160" cy="90" r="3.5"/>
            <circle class="d-fill-bg d-hair" cx="208" cy="90" r="3.5"/>
            <circle class="d-fill-bg d-hair" cx="256" cy="90" r="3.5"/>
            <!-- Resting focal node at step 3; glides to step 4 on hover as reticle + context inputs lock in -->
            <g class="d-ctx-active">
              <circle class="d-fill-bg d-focal" cx="160" cy="90" r="6"/>
              <circle class="d-focal-solid" cx="160" cy="90" r="2.2"/>
              <g class="d-ctx-reticle">
                <rect class="d-hair" x="138" y="68" width="44" height="44" stroke-dasharray="3 3"/>
                <path class="d-focal" d="M138 73 V68 H143 M177 68 H182 V73 M182 107 V112 H177 M143 112 H138 V107"/>
              </g>
              <g class="d-ctx-inputs-top">
                <line class="d-focal" x1="160" y1="59" x2="160" y2="68"/>
                <line class="d-hair" x1="149" y1="62" x2="149" y2="68"/>
                <line class="d-hair" x1="171" y1="62" x2="171" y2="68"/>
              </g>
              <g class="d-ctx-inputs-bot">
                <line class="d-focal" x1="160" y1="112" x2="160" y2="121"/>
                <line class="d-hair" x1="149" y1="112" x2="149" y2="118"/>
                <line class="d-hair" x1="171" y1="112" x2="171" y2="118"/>
              </g>
            </g>
          </svg>`,
        simple: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- Origin dot on left -->
            <circle class="d-hair" cx="64" cy="90" r="3"/>
            <!-- Asymmetric cluster of overlapping wireframe rectangles obstructing the middle; collapses flat on hover -->
            <g class="d-simp-noise">
              <rect class="d-hair d-simp-r1" x="92" y="64" width="48" height="26"/>
              <rect class="d-hair d-simp-r2" x="114" y="75" width="56" height="32"/>
              <rect class="d-hair d-simp-r3" x="102" y="92" width="42" height="24"/>
              <rect class="d-hair d-simp-r4" x="148" y="59" width="38" height="38"/>
              <rect class="d-hair d-simp-r5" x="166" y="84" width="38" height="30"/>
            </g>
            <!-- Faint guide rail at rest; crisp white unobstructed straight signal line shoots across on hover -->
            <line class="d-hair d-simp-rail" x1="68" y1="90" x2="230" y2="90" stroke-dasharray="2 4"/>
            <line class="d-focal d-simp-beam" x1="68" y1="90" x2="226" y2="90"/>
            <polyline class="d-focal d-simp-tip" points="220,85 226,90 220,95"/>
            <!-- Target square on right (quiet outline at rest; illuminated crisp white + core on hover) -->
            <g class="d-simp-target">
              <rect class="d-fill-bg d-focal" x="234" y="78" width="24" height="24"/>
              <rect class="d-focal-solid d-simp-core" x="244" y="88" width="4" height="4"/>
            </g>
          </svg>`,
        engaging: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- Subtle axis guideline connecting the fanned layers (appears on hover) -->
            <line class="d-hair d-eng-axis" x1="88" y1="59" x2="232" y2="121" stroke-dasharray="2 4"/>
            <!-- Layer 3 (deepest) — tucked closely behind at rest; slides right & reveals geometric tokens on hover -->
            <g class="d-eng-p3">
              <rect class="d-fill-bg d-hair" x="128" y="71" width="76" height="46"/>
              <circle class="d-hair d-eng-tok" cx="184" cy="86" r="4.5"/>
              <line class="d-hair d-eng-tok" x1="172" y1="100" x2="192" y2="100"/>
              <line class="d-hair d-eng-tok" x1="172" y1="106" x2="186" y2="106"/>
              <rect class="d-hair d-eng-tok" x="140" y="82" width="12" height="12"/>
            </g>
            <!-- Layer 2 (middle) — tucked closely behind at rest; exposed cleanly on hover -->
            <g class="d-eng-p2">
              <rect class="d-fill-bg d-hair" x="124" y="68" width="76" height="46"/>
              <rect class="d-hair d-eng-tok" x="176" y="78" width="10" height="10"/>
              <line class="d-hair d-eng-tok" x1="181" y1="96" x2="181" y2="104"/>
              <line class="d-hair d-eng-tok" x1="177" y1="100" x2="185" y2="100"/>
              <circle class="d-hair d-eng-tok" cx="144" cy="99" r="3"/>
              <line class="d-hair d-eng-tok" x1="138" y1="81" x2="162" y2="81"/>
            </g>
            <!-- Layer 1 (top plane) — minimalist white focal plane centered at rest; glides left-up on hover -->
            <g class="d-eng-p1">
              <rect class="d-fill-bg d-focal" x="120" y="65" width="76" height="46"/>
              <line class="d-hair" x1="132" y1="77" x2="154" y2="77"/>
              <circle class="d-focal-solid" cx="133" cy="99" r="2"/>
            </g>
          </svg>`,
        items: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- 3x2 architectural SKU inventory grid (height 52px = 28.9% of 180px 16:9 canvas) -->
            <rect class="d-hair" x="115" y="64" width="22" height="22"/>
            <rect class="d-hair" x="145" y="64" width="22" height="22"/>
            <rect class="d-hair" x="115" y="94" width="22" height="22"/>
            <rect class="d-hair" x="145" y="94" width="22" height="22"/>
            <rect class="d-hair" x="175" y="94" width="22" height="22"/>
            <!-- Origin slot revealed underneath as active SKU lifts into live online catalog on hover -->
            <rect class="d-hair d-sq-slot" x="175" y="64" width="22" height="22" stroke-dasharray="2 3"/>
            <g class="d-sq-item">
              <rect class="d-fill-bg d-focal" x="175" y="64" width="22" height="22"/>
              <rect class="d-focal-solid" x="184" y="73" width="4" height="4"/>
            </g>
            <!-- Live stock & pricing readout ticks emerging on hover -->
            <g class="d-sq-meta">
              <line class="d-focal" x1="212" y1="62" x2="232" y2="62"/>
              <line class="d-hair" x1="212" y1="68" x2="226" y2="68"/>
            </g>
          </svg>`,
        events: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- Architectural ticket body + detachable admission stub (height 48px = 26.7% of 180px 16:9 canvas) -->
            <rect class="d-fill-bg d-hair" x="96" y="66" width="88" height="48"/>
            <line class="d-hair" x1="110" y1="82" x2="164" y2="82"/>
            <line class="d-hair" x1="110" y1="90" x2="148" y2="90"/>
            <line class="d-hair" x1="110" y1="100" x2="132" y2="100"/>
            <!-- Perforation seam ticks -->
            <line class="d-hair d-sq-seam" x1="184" y1="60" x2="184" y2="66"/>
            <line class="d-hair d-sq-seam" x1="184" y1="114" x2="184" y2="120"/>
            <!-- Detachable stub: flush at rest, peels cleanly right & rotates on hover -->
            <g class="d-sq-stub">
              <rect class="d-fill-bg d-focal" x="184" y="66" width="40" height="48"/>
              <line class="d-focal" x1="184" y1="66" x2="184" y2="114" stroke-dasharray="3 3"/>
              <circle class="d-focal-solid" cx="204" cy="90" r="3"/>
            </g>
          </svg>`,
        donations: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- Concentric architectural cradle arcs + rising contribution beacon (height 60px = 33.3% of 180px) -->
            <path class="d-hair" d="M122 92 A38 38 0 0 0 198 92"/>
            <path class="d-hair" d="M134 92 A26 26 0 0 0 186 92"/>
            <!-- Upward contribution hairlines (draw in on hover) -->
            <g class="d-sq-rays">
              <line class="d-hair" x1="160" y1="104" x2="160" y2="92"/>
              <line class="d-hair" x1="148" y1="100" x2="152" y2="92"/>
              <line class="d-hair" x1="172" y1="100" x2="168" y2="92"/>
            </g>
            <!-- Expanding halo + focal circle rising cleanly on hover -->
            <g class="d-sq-don">
              <circle class="d-focal d-sq-halo" cx="160" cy="84" r="21" stroke-dasharray="3 3"/>
              <circle class="d-fill-bg d-focal" cx="160" cy="84" r="12"/>
              <circle class="d-focal-solid" cx="160" cy="84" r="3"/>
            </g>
          </svg>`
      };
      const glyphHtml = attrs.glyph && glyphMap[attrs.glyph]
        ? `<div class="editorial-principle-box">${glyphMap[attrs.glyph]}</div>\n          `
        : '';
      const numHtml = attrs.num ? `<span class="editorial-index-num">${escapeHtml(attrs.num)}</span>\n          ` : '';
      const titleHtml = attrs.title ? `<h3 class="editorial-index-title">${escapeHtml(attrs.title)}</h3>\n          ` : '';
      return `<div class="editorial-index-item">
          ${glyphHtml}${numHtml}${titleHtml}<p class="editorial-index-copy">${slot.trim()}</p>
        </div>`;
    },

    rail(_, slot) {
      return `<!--UI_RAIL-->${slot.trim()}<!--/UI_RAIL-->`;
    },

    split(attrs, slot) {
      let railContent = '';
      let mainContent = slot;

      const railMatch = slot.match(/<!--UI_RAIL-->([\s\S]*?)<!--\/UI_RAIL-->/);
      if (railMatch) {
        railContent = railMatch[1].trim();
        mainContent = slot.replace(railMatch[0], '').trim();
      } else if (attrs.label) {
        railContent = `<p class="t-eyebrow">${escapeHtml(attrs.label)}</p>`;
      }

      const secClasses = ['case-band', attrs.class || ''].filter(Boolean).join(' ');
      const railHtml = railContent ? `\n          <div class="split-rail">\n            ${railContent}\n          </div>` : '';
      return `<section class="${secClasses}">
      <div class="frame">
        <div class="split">${railHtml}
          <div class="split-main prose">
            ${mainContent.trim()}
          </div>
        </div>
      </div>
    </section>`;
    },

    media(attrs) {
      const img = `<img src="${escapeHtml(attrs.src)}" width="${escapeHtml(attrs.width)}" height="${escapeHtml(attrs.height)}" loading="lazy" decoding="async" alt="${escapeHtml(attrs.alt)}">`;
      const isPaper = attrs.paper === 'true' || (attrs.class || '').includes('media-paper');
      const isScroll = attrs.scroll === 'true';
      const isBleed = attrs.bleed === 'true';
      const extraCls = attrs.class ? escapeHtml(attrs.class) : '';
      // Keep only the figure number (e.g. "FIG. 14A"), dropping any trailing "— NAME"
      const figNum = attrs.fig ? attrs.fig.replace(/\s*[—–-]\s*.*$/, '').trim() : '';

      if (isBleed && attrs.variant !== 'inline') {
        const secClasses = ['editorial-bleed', extraCls].filter(Boolean).join(' ');
        const bleedInner = isPaper ? `<div class="editorial-paper-surface">${img}</div>` : img;
        return `<section class="${secClasses}">${bleedInner}</section>`;
      }

      if (isScroll) {
        const figLabel = figNum ? `<strong>${escapeHtml(figNum)}</strong>` : '';
        const scrollH = attrs['scroll-height'] ? ` style="--scroll-h:${escapeHtml(attrs['scroll-height'])}px;"` : '';
        const descText = attrs.alt || '';
        const scrollCap = descText
          ? `\n          <figcaption class="editorial-plate-cap"><span class="editorial-plate-desc">${escapeHtml(descText)}</span></figcaption>`
          : '';
        const scrollAria = escapeHtml(figNum ? `Scrollable specimen ${figNum} — click or press Enter to scroll` : 'Scrollable specimen — click or press Enter to scroll');
        const plate = `<figure class="editorial-scroll-plate"${scrollH}>
          <div class="editorial-scroll-chrome">
            <span>${figLabel}</span>
            <span class="editorial-scroll-cue">Click to scroll ↓</span>
          </div>
          <div class="editorial-scroll-viewport" tabindex="0" role="region" aria-label="${scrollAria}">${img}</div>${scrollCap}
        </figure>`;
        if (attrs.variant === 'inline') return plate;
        const secClasses = ['editorial-band--media', extraCls].filter(Boolean).join(' ');
        return `<section class="${secClasses}"><div class="frame">${plate}</div></section>`;
      }

      if (figNum || attrs.alt || isPaper) {
        const figHtml = figNum ? `<span class="editorial-plate-fig">${escapeHtml(figNum)}</span>` : '';
        const descText = attrs.alt || '';
        const descHtml = descText ? `<span class="editorial-plate-desc">${escapeHtml(descText)}</span>` : '';
        const capBar = (figNum || descText)
          ? `\n          <figcaption class="editorial-plate-cap">${figHtml}${descHtml}</figcaption>`
          : '';
        const plateCls = isPaper ? 'editorial-plate editorial-plate--paper' : 'editorial-plate';
        const plate = `<figure class="${plateCls}">
          <div class="editorial-plate-media">${img}</div>${capBar}
        </figure>`;
        if (attrs.variant === 'inline') return plate;
        const secClasses = ['editorial-band--media', extraCls].filter(Boolean).join(' ');
        return `<section class="${secClasses}"><div class="frame">${plate}</div></section>`;
      }

      if (attrs.variant === 'inline') {
        return `<div class="editorial-media-clean">${img}</div>`;
      }
      const secClasses = ['editorial-band--media', extraCls].filter(Boolean).join(' ');
      return `<section class="${secClasses}"><div class="frame"><div class="editorial-media-clean">${img}</div></div></section>`;
    },

    'media-grid'(attrs, slot) {
      const secClasses = ['editorial-band--media', attrs.class ? escapeHtml(attrs.class) : ''].filter(Boolean).join(' ');
      const gridCls = attrs.cols === '2' ? 'media-grid media-grid--2' : attrs.cols === '3' ? 'media-grid media-grid--3' : 'media-grid';
      const headerHtml = attrs.kicker
        ? `<div class="grid-12 editorial-grid-head"><div class="editorial-grid-head-rail"><p class="editorial-kicker" style="margin:0;">${attrs.num ? `<span>${escapeHtml(attrs.num)}</span>` : ''}${escapeHtml(attrs.kicker)}</p></div>${attrs.intro ? `<div class="editorial-grid-head-main"><p class="editorial-grid-intro">${attrs.intro}</p></div>` : ''}</div>\n        `
        : '';
      return `<section class="${secClasses}">
      <div class="frame">
        ${headerHtml}<div class="${gridCls}">
          ${slot.trim()}
        </div>
      </div>
    </section>`;
    },

    'arrow-list'(attrs, slot) {
      const cls = attrs.spaced ? 'arrow-list arrow-list--spaced' : 'arrow-list';
      return `<ul class="${cls}">
        ${slot.trim()}
      </ul>`;
    },

    'article-section'(attrs, slot) {
      const numHtml = attrs.num
        ? `<p class="article-section-num">${escapeHtml(attrs.num)}${attrs.kicker ? ` <span>/ ${escapeHtml(attrs.kicker)}</span>` : ''}</p>`
        : (attrs.kicker ? `<p class="article-section-num"><span>${escapeHtml(attrs.kicker)}</span></p>` : '');
      const headingHtml = attrs.heading
        ? `<h2 class="article-h2">${escapeHtml(attrs.heading)}</h2>\n          `
        : '';
      const secClasses = ['article-section', attrs.divider === 'true' ? 'article-section--divider' : '', attrs.class || ''].filter(Boolean).join(' ');
      return `<section class="${secClasses}">
      <div class="frame grid-12">
        <div class="article-rail">${numHtml}</div>
        <div class="article-prose">
          ${headingHtml}${slot.trim()}
        </div>
      </div>
    </section>`;
    },

    'article-figure'(attrs) {
      const loadingAttr = attrs.priority === 'high' ? 'fetchpriority="high"' : 'loading="lazy"';
      const img = `<img src="${escapeHtml(attrs.src)}" width="${escapeHtml(attrs.width)}" height="${escapeHtml(attrs.height)}" ${loadingAttr} decoding="async" alt="${escapeHtml(attrs.alt)}">`;
      const figNum = attrs.fig ? attrs.fig.replace(/\s*[—–-]\s*.*$/, '').trim() : '';
      const figHtml = figNum ? `<span class="editorial-plate-fig">${escapeHtml(figNum)}</span>` : '';
      const capText = attrs.caption || attrs.alt || '';
      const descHtml = capText ? `<span class="editorial-plate-desc">${escapeHtml(capText)}</span>` : '';
      const isWide = attrs.wide === 'true';
      const isHero = attrs.priority === 'high';
      const isPaper = attrs.paper === 'true';
      const bandCls = [
        'article-figure-band',
        isHero ? 'article-figure-band--hero' : '',
        isWide ? 'article-figure-band--wide' : '',
        isPaper ? 'article-figure-band--paper' : '',
      ].filter(Boolean).join(' ');

      return `<div class="${bandCls}">
      <div class="frame">
        <figure class="article-spread-figure grid-12">
          <div class="article-spread-media">${img}</div>
          <figcaption class="article-spread-cap">${figHtml}${descHtml}</figcaption>
        </figure>
      </div>
    </div>`;
    },

    'article-quote'(attrs, slot) {
      const citeHtml = attrs.cite ? `\n          <footer class="article-quote-cite">${escapeHtml(attrs.cite)}</footer>` : '';
      return `<div class="article-quote-band">
      <div class="frame grid-12">
        <blockquote class="article-quote">
          <span class="article-quote-mark article-quote-mark--open" aria-hidden="true">“</span>
          <span class="article-quote-text">${slot.trim()}</span>
          <span class="article-quote-mark article-quote-mark--close" aria-hidden="true">”</span>${citeHtml}
        </blockquote>
      </div>
    </div>`;
    },

    'article-playlist'(attrs) {
      return `<div class="article-playlist-band">
      <div class="frame grid-12">
        <div class="article-playlist-rail">
          <p class="article-playlist-kicker">Companion Playlist</p>
          <p class="article-playlist-sub">Listen while you read</p>
        </div>
        <div class="article-playlist-col">
          <iframe src="${escapeHtml(attrs.src)}" width="100%" height="152" loading="lazy" allow="encrypted-media" title="${escapeHtml(attrs.title || 'Companion Spotify playlist')}"></iframe>
        </div>
        <div class="article-playlist-aside">
          <p class="article-playlist-note">Curated for this essay on Spotify.</p>
        </div>
      </div>
    </div>`;
    },
  };
}

// ---------------------------------------------------------------------------
// 4. Sitemap Generator & Build-Time Validation
// ---------------------------------------------------------------------------
function buildSitemap(siteData) {
  const { site, pages, projects } = siteData;
  const projectMap = Object.fromEntries(projects.map((p) => [p.slug, p]));

  const urls = Object.entries(pages)
    .filter(([, meta]) => !meta.noindex)
    .map(([key, meta]) => {
      const priority = meta.sitemapPriority || projectMap[key]?.sitemapPriority || '0.8';
      return `  <url>\n    <loc>${escapeHtml(`${site.domain}${meta.url}`)}</loc>\n    <priority>${priority}</priority>\n  </url>`;
    });

  return `<?xml version="1.0" encoding="UTF-8"?>\n\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n\n${urls.join('\n\n')}\n\n</urlset>\n`;
}

function buildRobots(siteData) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${siteData.site.domain}/sitemap.xml\n# LLM-readable site index: ${siteData.site.domain}/llms.txt\n`;
}

function htmlToMarkdownText(html) {
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  let body = mainMatch ? mainMatch[1] : html;

  // Strip non-content elements (SVG graphics, scripts, styles, next-case-study banner, UI chrome)
  body = body
    .replace(/<section class="next-section">[\s\S]*?<\/section>/gi, '')
    .replace(/<aside class="article-more-writing"[\s\S]*?<\/aside>/gi, '')
    .replace(/<div class="hover-plate"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/gi, '')
    .replace(/<a class="scroll-toast"[\s\S]*?<\/a>/gi, '')
    .replace(/<span class="editorial-scroll-cue">[\s\S]*?<\/span>/gi, '')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // Preserve external links as Markdown links
  body = body.replace(/<a\b[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, url, inner) => {
    const label = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return label ? `[${label}](${url})` : url;
  });

  // Convert structural tags to clean Markdown lines (skip bullet prefix for block-card <li> items)
  body = body
    .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => {
      const text = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return text ? `\n\n> ${text}\n\n` : '';
    })
    .replace(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, '\n\n# $1\n\n')
    .replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, '\n\n## $1\n\n')
    .replace(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi, '\n\n### $1\n\n')
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => {
      if (/<(?:h[1-6]|p|div|article)\b/i.test(inner)) return `\n\n${inner}\n\n`;
      const text = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return text ? `\n- ${text}` : '';
    })
    .replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, '\n\n$1\n\n')
    .replace(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi, (_, inner) => {
      const text = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return text ? `\n*${text}*\n` : '';
    })
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');

  // Decode HTML entities (decode &amp; LAST to prevent double-decoding)
  body = body
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&hellip;/g, '…')
    .replace(/&rarr;/g, '→')
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&amp;/g, '&');

  // Normalize whitespace per line (keep space around em dashes) and collapse blank lines
  return body
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').replace(/\s+([.,;:!?])/g, '$1').trim())
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n')
    .trim();
}

function buildLlmsTxt(siteData) {
  const { site, pages, projects, writing = [], footerNav = [] } = siteData;
  const domain = site.domain;
  const person = site.jsonLd || {};

  const lines = [
    `# ${site.name}`,
    '',
    `> ${site.defaultDescription}`,
    '',
  ];

  if (person.jobTitle || person.worksFor?.name) {
    lines.push(`- **Current Role:** ${person.jobTitle}${person.worksFor?.name ? ` at ${person.worksFor.name}` : ''}`);
  }
  if (Array.isArray(person.knowsAbout) && person.knowsAbout.length > 0) {
    lines.push(`- **Core Expertise:** ${person.knowsAbout.join(', ')}`);
  }
  lines.push('');

  lines.push('## Pages', '');
  lines.push(`- [Home](${domain}/): ${pages.index.ogDescription}`);
  lines.push(`- [About](${domain}/about.html): ${pages.about.ogDescription}`);
  lines.push(`- [Resume (PDF)](${domain}/media/JoshMateo-Resume.pdf): Full career history and experience.`);
  lines.push('');

  lines.push('## Case Studies', '');
  for (const p of projects) {
    const pageMeta = pages[p.slug];
    const desc = pageMeta?.ogDescription || p.cardTitle;
    lines.push(`- [${p.label}](${domain}${p.href}): ${desc} (${p.role}, ${p.years} — ${p.scope})`);
  }
  lines.push('');

  if (writing.length > 0) {
    lines.push('## Writing & Speaking', '');
    for (const item of writing) {
      const url = item.href
        ? (item.href.startsWith('/') ? `${domain}${item.href}` : item.href)
        : null;
      const titlePart = url ? `[${item.title}](${url})` : item.title;
      const extNote = item.externalHref
        ? ` (Originally on [${item.externalLabel || 'Medium'}](${item.externalHref}))`
        : item.originalSource
          ? ` (Originally on ${item.originalSource})`
          : '';
      lines.push(`- ${titlePart} (${item.meta}): ${item.summary}${extNote}`);
    }
    lines.push('');
  }

  lines.push('## Optional', '');
  lines.push(`- [Full Plain-Text Portfolio (llms-full.txt)](${domain}/llms-full.txt): Complete text of all pages and case studies in a single Markdown document.`);
  lines.push(`- [Sitemap](${domain}/sitemap.xml): XML sitemap of all public URLs.`);
  for (const link of footerNav) {
    lines.push(`- [${link.label}](${link.href})`);
  }
  lines.push(`- [Source Repository](https://github.com/joshmateo/portfolio): Two-tier design token system and static compiler powering this site.`);
  lines.push('');

  return lines.join('\n');
}

function buildLlmsFullTxt(siteData, compiledPages) {
  const { site, pages } = siteData;
  const domain = site.domain;
  const sections = [
    `# ${site.name} — Complete Portfolio Text`,
    '',
    `> ${site.defaultDescription}`,
    '',
    `Canonical index: ${domain}/llms.txt`,
  ];

  for (const [key, meta] of Object.entries(pages)) {
    if (meta.noindex) continue;
    const html = compiledPages[key];
    if (!html) continue;
    const text = htmlToMarkdownText(html);
    sections.push(
      '',
      '---',
      '',
      `## Page: ${meta.title}`,
      `URL: ${domain}${meta.url}`,
      '',
      text
    );
  }

  return sections.join('\n') + '\n';
}

function validateOutput(html, fileName, validRoutes, cssHash, jsHash) {
  const errors = [];

  // Single h1 per page
  const headers = [...html.matchAll(/<header\b[^>]*>[\s\S]*?<\/header>/g)].map((m) => m[0]).join('\n');
  const main = html.match(/<main\b[\s\S]*?<\/main>/)?.[0] || '';
  if ((html.match(/<h1\b/g) || []).length !== 1) {
    errors.push(`${fileName}: must have exactly one <h1> per page`);
  }

  // Heading hierarchy check (no skips)
  const headingLevels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
  for (let i = 1; i < headingLevels.length; i++) {
    if (headingLevels[i] > headingLevels[i - 1] + 1) {
      errors.push(`${fileName}: heading level skip h${headingLevels[i - 1]} -> h${headingLevels[i]}`);
    }
  }

  // Check target="_blank" links
  for (const m of html.matchAll(/<a\b([^>]*target="_blank"[^>]*)>/g)) {
    if (!m[1].includes('rel="noopener noreferrer"')) {
      errors.push(`${fileName}: target="_blank" missing rel="noopener noreferrer"`);
    }
  }

  // Collect all id attributes on this page for same-page #fragment verification
  const pageIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));

  // Check local assets, internal routes (including ?query and #fragment), and same-page #fragments
  for (const m of html.matchAll(/(?:src|href)="(\/[^"?#]*)(?:\?[^"#]*)?(?:#([^"]*))?"/g)) {
    const target = m[1];
    if (target.startsWith('/styles/') || target.startsWith('/media/') || target.startsWith('/scripts/')) {
      const diskPath = path.join(ROOT, target.slice(1));
      if (!fs.existsSync(diskPath)) {
        errors.push(`${fileName}: missing file on disk for ${target}`);
      }
    } else if (target.endsWith('.html') || target === '/') {
      if (!validRoutes.has(target)) {
        errors.push(`${fileName}: broken internal route ${target}`);
      }
    }
  }

  for (const m of html.matchAll(/\bhref="#([^"]+)"/g)) {
    if (!pageIds.has(m[1])) {
      errors.push(`${fileName}: broken same-page anchor #${m[1]}`);
    }
  }

  // Check og:image file exists
  const ogImg = html.match(/property="og:image"\s+content="https:\/\/[^/]+(\/[^"]+)"/)?.[1];
  if (ogImg && !fs.existsSync(path.join(ROOT, ogImg.slice(1)))) {
    errors.push(`${fileName}: missing og:image file on disk: ${ogImg}`);
  }

  // Check all <img> tags
  for (const m of headers.matchAll(/<img\b([^>]*)>/g)) {
    if (!m[1].includes('fetchpriority="high"') || !m[1].includes('decoding="async"')) {
      errors.push(`${fileName}: header <img> missing fetchpriority="high" decoding="async"`);
    }
  }
  for (const m of main.matchAll(/<img\b([^>]*)>/g)) {
    if ((!m[1].includes('loading="lazy"') && !m[1].includes('fetchpriority="high"')) || !m[1].includes('decoding="async"')) {
      errors.push(`${fileName}: main <img> missing loading="lazy" (or fetchpriority="high") + decoding="async"`);
    }
  }
  for (const m of html.matchAll(/<img\b([^>]*)>/g)) {
    const attrs = m[1];
    const alt = attrs.match(/alt="([^"]*)"/)?.[1];
    if (!alt || !alt.trim()) errors.push(`${fileName}: empty alt on ${attrs}`);
    if (!/width="\d+"/.test(attrs) || !/height="\d+"/.test(attrs)) {
      errors.push(`${fileName}: missing width/height on ${attrs}`);
    }
  }

  if (cssHash && !html.includes(`/styles/main.css?v=${cssHash}`)) {
    errors.push(`${fileName}: missing compiled stylesheet import /styles/main.css?v=${cssHash}`);
  }
  if (jsHash && !html.includes(`/scripts/site.js?v=${jsHash}`)) {
    errors.push(`${fileName}: missing site script import /scripts/site.js?v=${jsHash}`);
  }

  if (errors.length > 0) {
    throw new Error(`Build validation failed:\n- ${errors.join('\n- ')}`);
  }
}

// ---------------------------------------------------------------------------
// 5. Run Build
// ---------------------------------------------------------------------------
function extractArticleCopyText(html) {
  const articleMatch = html.match(/<article\b[^>]*class="[^"]*\barticle-body\b[^"]*"[^>]*>([\s\S]*?)<\/article>/i);
  if (!articleMatch) return '';
  let body = articleMatch[1];

  // Strip template-generated chrome (attribution note, rail numbers, figure numbers, quote marks, playlist chrome) so only the author's verbatim copy is hashed
  body = body
    .replace(/<p\b[^>]*class="[^"]*\barticle-note\b[^"]*"[^>]*>[\s\S]*?<\/p>/gi, '')
    .replace(/<p\b[^>]*class="[^"]*\barticle-section-num\b[^"]*"[^>]*>[\s\S]*?<\/p>/gi, '')
    .replace(/<span\b[^>]*class="[^"]*\beditorial-plate-fig\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
    .replace(/<span\b[^>]*class="[^"]*\barticle-quote-mark\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
    .replace(/<div\b[^>]*class="[^"]*\barticle-playlist-band\b[^"]*"[^>]*>[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/gi, '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ');

  body = body
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&hellip;/g, '…')
    .replace(/&rarr;/g, '→')
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&amp;/g, '&');

  return body.replace(/\s+/g, ' ').trim();
}

function validateVerbatimArticles(siteData, compiledPages) {
  const { articles = [] } = siteData;
  const errors = [];

  for (const article of articles) {
    if (!article.externalHref && !article.originalSource) continue;
    const html = compiledPages[article.slug];
    if (!html) continue;

    if (article.externalHref && !html.includes(`href="${escapeHtml(article.externalHref)}"`)) {
      errors.push(
        `Article "${article.slug}": missing link to original publication (${article.externalHref})`
      );
    }

    const copyText = extractArticleCopyText(html);
    if (!copyText) {
      errors.push(`Article "${article.slug}": empty <article class="article-body"> content`);
      continue;
    }

    const actualHash = crypto.createHash('sha256').update(copyText, 'utf8').digest('hex');
    if (!article.verbatimSha256) {
      errors.push(
        `Article "${article.slug}": missing "verbatimSha256" in src/data/site.json. Syndicated articles must be verbatim copies of their original publication and never have their language rewritten. Once verified word-for-word against the original, lock it with:\n  "verbatimSha256": "${actualHash}"`
      );
    } else if (article.verbatimSha256 !== actualHash) {
      errors.push(
        `Article "${article.slug}": verbatim copy lint failed — article prose was altered (expected ${article.verbatimSha256}, got ${actualHash}). Syndicated articles are meant to be exact copies of their original publication; never rewrite, paraphrase, or edit article language.`
      );
    }
  }

  if (errors.length > 0) {
    throw new Error(`Verbatim article lint failed:\n- ${errors.join('\n- ')}`);
  }
}

function validateSocialMetadata(siteData) {
  const { pages, site } = siteData;
  const errors = [];
  const seen = {
    title: new Map(),
    description: new Map(),
    ogTitle: new Map(),
    ogDescription: new Map(),
    ogImage: new Map(),
  };

  for (const [key, meta] of Object.entries(pages)) {
    if (!meta.ogImage || !meta.ogImageAlt || !meta.ogImageWidth || !meta.ogImageHeight) {
      errors.push(`${key}: missing ogImage, ogImageAlt, ogImageWidth, or ogImageHeight`);
    }
    if (meta.noindex) continue;

    const desc = meta.description || meta.ogDescription || site.defaultDescription;
    const checks = [
      ['title', meta.title],
      ['description', desc],
      ['ogTitle', meta.ogTitle],
      ['ogDescription', meta.ogDescription],
      ['ogImage', meta.ogImage],
    ];
    for (const [field, val] of checks) {
      if (!val || !String(val).trim()) {
        errors.push(`${key}: empty ${field}`);
      } else if (seen[field].has(val)) {
        errors.push(`${key}: duplicate ${field} shared with "${seen[field].get(val)}" ("${val}")`);
      } else {
        seen[field].set(val, key);
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`Social & metadata uniqueness validation failed:\n- ${errors.join('\n- ')}`);
  }
}

function main() {
  const tokens = JSON.parse(read('src/tokens.json'));
  const siteData = JSON.parse(read('src/data/site.json'));
  validateSocialMetadata(siteData);

  const { compiled: compiledCss, hash: cssHash } = buildCss(tokens);

  const jsContent = read('scripts/site.js');
  const jsHash = crypto.createHash('sha256').update(jsContent).digest('hex').slice(0, 8);

  const registry = createRegistry(siteData, cssHash, jsHash);
  const validRoutes = new Set(Object.values(siteData.pages).map((p) => p.url));
  for (const p of Object.values(siteData.pages)) {
    validRoutes.add(`/${p.output}`);
  }

  // Ensure every template in src/pages/ is registered in site.json
  const pageFilesOnDisk = fs.readdirSync(path.join(SRC, 'pages')).filter((f) => f.endsWith('.html'));
  for (const f of pageFilesOnDisk) {
    const key = f.replace(/\.html$/, '');
    if (!siteData.pages[key]) {
      throw new Error(`Unregistered template src/pages/${f} (add "${key}" to src/data/site.json or remove the file)`);
    }
  }

  // Render and validate every page in memory before writing any output (atomic build)
  const pageEntries = Object.entries(siteData.pages);
  const compiledPages = {};
  const pendingWrites = [['styles/main.css', compiledCss]];
  const allPageErrors = [];

  for (const [key, meta] of pageEntries) {
    const srcHtml = read(`src/pages/${key}.html`);
    const declaredPage = srcHtml.match(/<ui-layout\b[^>]*\bpage="([^"]+)"/)?.[1];
    if (declaredPage !== key) {
      allPageErrors.push(`src/pages/${key}.html: <ui-layout page="${declaredPage}"> does not match filename "${key}"`);
    }
    const rendered = renderTemplate(srcHtml, registry);
    // Strip whole-line internal template comments while keeping the top generated banner and inline spacing
    const compiledHtml = rendered.replace(/^[ \t]*<!--(?! GENERATED BY build\.mjs)[\s\S]*?-->[ \t]*\r?\n/gm, '');
    try {
      validateOutput(compiledHtml, meta.output, validRoutes, cssHash, jsHash);
    } catch (err) {
      allPageErrors.push(err.message);
    }
    pendingWrites.push([meta.output, compiledHtml]);
    compiledPages[key] = compiledHtml;
  }

  if (allPageErrors.length > 0) {
    throw new Error(allPageErrors.join('\n\n'));
  }

  validateVerbatimArticles(siteData, compiledPages);

  pendingWrites.push(['sitemap.xml', buildSitemap(siteData)]);
  pendingWrites.push(['robots.txt', buildRobots(siteData)]);
  pendingWrites.push(['llms.txt', buildLlmsTxt(siteData)]);
  pendingWrites.push(['llms-full.txt', buildLlmsFullTxt(siteData, compiledPages)]);

  for (const [relPath, content] of pendingWrites) {
    write(relPath, content);
  }

  console.log(
    `Built styles/main.css (v=${cssHash}), ${pageEntries.length} HTML pages, sitemap.xml, robots.txt, llms.txt, and llms-full.txt.`
  );
}

main();
