#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const write = (rel, content) => {
  const outPath = path.join(DIST, rel);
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

// Deterministic mobile case-study copy condenser & asset curator (build-time, zero client shift)
const stripTagsPlain = (html = '') =>
  String(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();

const CASE_TRAILING_TAIL_RE = /,\s+(?:art directing|whether|including|usually while|especially|which\b|while\b).*$/i;
const CASE_LEADERSHIP_RE = /\b(?:system|systems|lead|leader|leadership|architecture|infrastructure|platform|organization|standards|guidelines|strategy|scale|structural|encore|hawkins|formalize|formalized|conviction|craft|increase|lift|upgrades|conversion|baseline|adoption|surged|invest)\b/gi;
const CASE_ORPHAN_OPENER_RE = /^(?:(?:This|That|These|Those|It)\b|\S+\s+\S+\s+also\b|\S+\s+also\b)/i;
const CASE_DANGLING_END_RE = /\b(?:and|or|but|so|the|a|an|to|of|for|with|in|on|at|by|from|into|across|about)\s*[.!?]$/i;
const CASE_FINITE_VERB_RE = /\b(?:led|shipped|designed|built|shaped|trained|taught|pushed|meant|began|created|defined|pioneered|united|helped|proved|gave|was|were|is|are|have|has|had|felt|lived|worked|became|drove|brought|took|made|kept|can|could|would|should|[a-z]{3,}ed)\b/i;

function condenseCaseParagraphs(texts) {
  const candidates = [];
  texts.forEach((pText, pIdx) => {
    const sentences = (String(pText).replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]+/g) || [])
      .map((s) => s.trim());
    sentences.forEach((raw) => {
      let clean = raw;
      if (clean.length > 210) {
        const trimmed = clean.replace(CASE_TRAILING_TAIL_RE, '.');
        if (trimmed.length >= 90) clean = trimmed;
      }
      if (clean.length > 260 && clean.includes(':')) {
        const beforeColon = clean.split(':')[0].trim();
        if (beforeColon.length >= 80 && CASE_FINITE_VERB_RE.test(beforeColon)) {
          clean = beforeColon.replace(/[,;:\s]+$/, '') + '.';
        }
      }
      const issues = [];
      if (clean.length < 95) issues.push('too-short');
      if (clean.length > 290) issues.push('too-long');
      if (CASE_ORPHAN_OPENER_RE.test(clean)) issues.push('orphan-anaphora');
      if (CASE_DANGLING_END_RE.test(clean)) issues.push('dangling-end');
      if (!CASE_FINITE_VERB_RE.test(clean)) issues.push('missing-verb');
      if (!/[.!?]$/.test(clean)) issues.push('missing-terminal-punct');
      const leadershipHits = (clean.match(CASE_LEADERSHIP_RE) || []).length;
      const sweetSpotDelta = Math.abs(195 - clean.length);
      const score = (issues.length === 0 ? 1000 : 0)
        - (issues.length * 250)
        + (leadershipHits * 85)
        + (pIdx > 0 ? 35 : 0)
        - (raw.length < 65 ? 160 : 0)
        - (CASE_ORPHAN_OPENER_RE.test(raw) ? 300 : 0)
        - (sweetSpotDelta * 0.4);
      candidates.push({ text: clean, issues, score });
    });
  });
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || { text: texts[0] || '', issues: ['empty'], score: -999 };
}

const MOBILE_KEEP_WIDE_SRCS = ['02-brand-elements.webp'];
const MOBILE_OPTIONAL_ASSET_SRCS = [
  '02-current.webp', 'workshop-01.webp', 'workshop-02.webp', 'workshop-03.webp',
  'ex-home.webp', 'ex-premium.webp', 'ex-article.webp', '05-D-Success.webp', '06-D-Account-01.webp',
  '04-editing-items.webp', '04-editing-events.webp', '04-editing-donations.webp',
  '03-explorations-templates.webp', 'edit-item-01.webp', 'edit-item-02.webp', 'edit-item-03.webp', 'edit-item-04.webp',
  '10-order-management.webp', '11-order-management.webp', '12-order-management.webp',
  'styleguide-01.webp', 'styleguide-02.webp', 'exten-01.webp', 'exten-02.webp',
  '01-amplify-homepage-full.webp', '01-amplify-homepage-nav.webp',
  '05-process-01.webp', '05-process-02.webp', '05-process-03.webp',
  '08-amplify-dev-landing.webp', '08-amplify-dev-form.webp'
];

function isMobileOptionalAsset(src = '', width = 0, height = 0) {
  const s = String(src || '');
  const w = parseFloat(width) || 0;
  const h = parseFloat(height) || 0;
  const tooWide = (w > 0 && h > 0 && (w / h) >= 2.5) && !MOBILE_KEEP_WIDE_SRCS.some((name) => s.includes(name));
  return tooWide || MOBILE_OPTIONAL_ASSET_SRCS.some((name) => s.includes(name));
}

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

  const minifyCss = (raw) => {
    const strings = [];
    const masked = raw
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(["'])(?:\\.|(?!\1).)*\1/g, (m) => {
        strings.push(m);
        return `__STR${strings.length - 1}__`;
      });
    const compacted = masked
      .replace(/\s+/g, ' ')
      .replace(/\s*([{};,:])\s*/g, '$1')
      .replace(/;}/g, '}')
      .trim();
    return compacted.replace(/__STR(\d+)__/g, (_, i) => strings[Number(i)]);
  };

  const banner = '/* GENERATED BY build.mjs — edit src/tokens.json or src/styles/ instead */\n';
  const rawCompiled = [
    '@layer tokens, base, layout, components, utilities;',
    `@layer tokens {${tokenCss}}`,
    ...layerCss,
  ].join('\n');
  const compiled = banner + minifyCss(rawCompiled) + '\n';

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
                <circle class="g-dot g-pulse" cx="26" cy="26" r="5"/>`,
    'home': `<rect class="g-base g-spin-neg" x="8" y="8" width="72" height="72" stroke-width="1.4"/>
                <circle class="g-accent g-spin" cx="44" cy="44" r="24" stroke-width="1.6"/>
                <circle class="g-fill g-accent g-pulse" cx="44" cy="44" r="11" stroke-width="1.4"/>
                <circle class="g-dot g-pulse" cx="44" cy="44" r="3.8"/>`
  };

  // Single source of truth for Writing & Speaking illustrations (shared by index cards + article Next cards)
  const writingGlyphBody = {
    'breaking-the-monotony': `<line class="p-hair" x1="36" y1="170" x2="364" y2="170"/>
                    <rect class="p-fill-bg p-hair" x="52" y="64" width="22" height="106"/>
                    <rect class="p-fill-bg p-hair" x="94" y="64" width="22" height="106"/>
                    <rect class="p-fill-bg p-hair" x="136" y="64" width="22" height="106"/>
                    <rect class="p-fill-bg p-hair" x="178" y="64" width="22" height="106"/>
                    <rect class="p-fill-bg p-hair" x="262" y="64" width="22" height="106"/>
                    <rect class="p-fill-bg p-hair" x="304" y="64" width="22" height="106"/>
                    <rect class="p-fill-bg p-hair" x="346" y="64" width="22" height="106"/>
                    <rect class="p-hair p-mono-ghost" x="220" y="64" width="22" height="106" stroke-dasharray="2 3"/>
                    <path class="p-focal p-break-arc" d="M 231 170 L 231 44 A 54 54 0 0 1 285 98" stroke-dasharray="3 3"/>
                    <g class="p-break-bar">
                      <rect class="p-fill-bg p-focal" x="220" y="64" width="22" height="106"/>
                      <line class="p-hair" x1="226" y1="80" x2="236" y2="80"/>
                      <circle class="p-focal-solid" cx="231" cy="154" r="2.2"/>
                    </g>`,
    'blending-brand-and-product': `<g class="p-blend-lens">
                      <!-- Left incoming parallel rays (brand spectrum entering the lens) -->
                      <g class="p-blend-brand">
                        <line class="p-hair" x1="56" y1="62" x2="188" y2="62" stroke-dasharray="2 3"/>
                        <line class="p-hair" x1="56" y1="78" x2="186" y2="78" stroke-dasharray="2 3"/>
                        <line class="p-hair" x1="56" y1="95" x2="185" y2="95"/>
                        <line class="p-focal" x1="56" y1="112" x2="344" y2="112"/>
                        <line class="p-hair" x1="56" y1="129" x2="185" y2="129"/>
                        <line class="p-hair" x1="56" y1="146" x2="186" y2="146" stroke-dasharray="2 3"/>
                        <line class="p-hair" x1="56" y1="162" x2="188" y2="162" stroke-dasharray="2 3"/>
                      </g>
                      <!-- Refracted rays converging through lens to a single focal synthesis point & projecting outward -->
                      <g class="p-blend-product">
                        <line class="p-hair" x1="188" y1="62" x2="344" y2="162"/>
                        <line class="p-hair" x1="186" y1="78" x2="344" y2="146"/>
                        <line class="p-hair" x1="185" y1="95" x2="344" y2="129"/>
                        <line class="p-hair" x1="185" y1="129" x2="344" y2="95"/>
                        <line class="p-hair" x1="186" y1="146" x2="344" y2="78"/>
                        <line class="p-hair" x1="188" y1="162" x2="344" y2="62"/>
                      </g>
                      <!-- Vertical optical lens element -->
                      <ellipse class="p-fill-bg p-focal" cx="188" cy="112" rx="9" ry="58"/>
                      <line class="p-hair" x1="188" y1="42" x2="188" y2="182" stroke-dasharray="2 4"/>
                      <!-- Unified focal convergence point -->
                      <circle class="p-fill-bg p-focal" cx="266" cy="112" r="5"/>
                      <circle class="p-focal-solid" cx="266" cy="112" r="2.2"/>
                    </g>`,
    'the-paradox-of-design-systems': `<line class="p-hair p-paradox-seam" x1="200" y1="22" x2="200" y2="203" stroke-dasharray="2 4"/>
                    <!-- 7 fine continuous lines: rigid straight grid (left) -> sinusoidal waves (right) -->
                    <g class="p-paradox-lines">
                      <path class="p-hair" d="M 32 42 L 200 42 Q 218 50 236 42 T 272 42 T 308 42 T 344 42 L 368 42"/>
                      <path class="p-hair" d="M 32 65 L 200 65 Q 218 73 236 65 T 272 65 T 308 65 T 344 65 L 368 65"/>
                      <path class="p-hair" d="M 32 88 L 200 88 Q 218 96 236 88 T 272 88 T 308 88 T 344 88 L 368 88"/>
                      <path class="p-hair" d="M 32 112 L 200 112 Q 218 120 236 112 T 272 112 T 308 112 T 344 112 L 368 112"/>
                      <path class="p-hair" d="M 32 136 L 200 136 Q 218 144 236 136 T 272 136 T 308 136 T 344 136 L 368 136"/>
                      <path class="p-hair" d="M 32 159 L 200 159 Q 218 167 236 159 T 272 159 T 308 159 T 344 159 L 368 159"/>
                      <path class="p-hair" d="M 32 182 L 200 182 Q 218 190 236 182 T 272 182 T 308 182 T 344 182 L 368 182"/>
                    </g>
                    <!-- Left: 3D wireframe sphere over rigid stripes -->
                    <g class="p-paradox-circle">
                      <circle class="p-fill-bg p-focal" cx="116" cy="112" r="38"/>
                      <ellipse class="p-hair" cx="116" cy="112" rx="18" ry="38"/>
                      <ellipse class="p-hair" cx="116" cy="112" rx="38" ry="13" stroke-dasharray="2 3"/>
                      <line class="p-hair" x1="116" y1="74" x2="116" y2="150" stroke-dasharray="2 3"/>
                      <circle class="p-focal-solid" cx="116" cy="112" r="2.4"/>
                    </g>
                    <!-- Right: 3D transparent wireframe cube over fluid sine waves -->
                    <g class="p-paradox-square">
                      <rect class="p-fill-bg p-hair" x="262" y="76" width="52" height="52" stroke-dasharray="2 3"/>
                      <line class="p-hair" x1="250" y1="88" x2="262" y2="76"/>
                      <line class="p-hair" x1="302" y1="88" x2="314" y2="76"/>
                      <line class="p-hair" x1="302" y1="140" x2="314" y2="128"/>
                      <line class="p-hair" x1="250" y1="140" x2="262" y2="128" stroke-dasharray="2 3"/>
                      <rect class="p-focal" x="250" y="88" width="52" height="52"/>
                      <circle class="p-focal-solid" cx="276" cy="114" r="2.4"/>
                    </g>`,
    'a-design-system-isnt-one-size-fits-all': `<!-- Isometric gridded architectural board (3 bays: circle, square, triangle) -->
                    <polygon class="p-fill-bg p-hair" points="62,156 276,62 338,90 124,184"/>
                    <polyline class="p-hair" points="62,156 62,166 124,194 338,100 338,90"/>
                    <line class="p-hair" x1="124" y1="184" x2="124" y2="194"/>
                    <!-- Internal isometric grid subdivisions across the 3 bays -->
                    <line class="p-hair" x1="133" y1="125" x2="195" y2="153" stroke-dasharray="2 3"/>
                    <line class="p-hair" x1="205" y1="93" x2="267" y2="121" stroke-dasharray="2 3"/>
                    <line class="p-hair" x1="93" y1="170" x2="307" y2="76" stroke-dasharray="2 4"/>
                    <!-- Bay 1 cutout: circular well -->
                    <ellipse class="p-hair" cx="132" cy="152" rx="20" ry="11"/>
                    <ellipse class="p-hair" cx="132" cy="158" rx="16" ry="8" stroke-dasharray="2 3"/>
                    <!-- Bay 2 cutout: matching square well -->
                    <polygon class="p-hair p-fit-target" points="200,108 224,119 200,130 176,119"/>
                    <polygon class="p-hair" points="200,114 218,122 200,130 182,122" stroke-dasharray="2 3"/>
                    <!-- Bay 3 cutout: triangular well -->
                    <polygon class="p-hair" points="258,84 288,91 264,106"/>
                    <!-- Transparent 3D wireframe square prism peg + 4 corner drop-projection guides -->
                    <g class="p-fit-peg">
                      <line class="p-hair" x1="112" y1="98" x2="112" y2="146" stroke-dasharray="2 3"/>
                      <line class="p-hair" x1="132" y1="108" x2="132" y2="154" stroke-dasharray="2 3"/>
                      <line class="p-hair" x1="152" y1="98" x2="152" y2="146" stroke-dasharray="2 3"/>
                      <!-- Hidden back edges of wireframe prism -->
                      <polyline class="p-hair" points="112,98 132,88 152,98" stroke-dasharray="2 3"/>
                      <line class="p-hair" x1="132" y1="50" x2="132" y2="88" stroke-dasharray="2 3"/>
                      <!-- Front solid wireframe prism faces -->
                      <polygon class="p-focal" points="132,50 152,60 132,70 112,60"/>
                      <polyline class="p-focal" points="112,60 112,98 132,108 152,98 152,60"/>
                      <line class="p-focal" x1="132" y1="70" x2="132" y2="108"/>
                      <circle class="p-focal-solid" cx="132" cy="60" r="2.2"/>
                    </g>`
  };

  const renderWritingGlyph = (slug, cls = 'publication-glyph') => {
    const body = writingGlyphBody[slug];
    if (!body) throw new Error(`Unknown writing glyph "${slug}"`);
    return `<svg class="${cls}" viewBox="0 0 400 225" fill="none" aria-hidden="true">${body}</svg>`;
  };

  const renderBrandGlyph = (slug, cls) => {
    const body = brandGlyphBody[slug];
    return body ? `<svg class="${cls}" viewBox="0 0 88 88" fill="none" aria-hidden="true">${body}</svg>` : '';
  };

  const renderNextBanner = (pageKey) => {
    const idx = projects.findIndex((p) => p.slug === pageKey);
    if (idx === -1) return '';
    const isLast = idx === projects.length - 1;
    if (isLast) {
      return `
    <section class="next-section">
      <a class="next-card" href="/" data-brand="home">
        <div class="next-card-copy">
          <div class="next-card-top">
            <span class="next-brand-text">${escapeHtml(site.name)}</span>
            <h2 class="next-card-years">Back to Portfolio</h2>
          </div>
          <div class="next-card-main">
            <p class="next-card-title">Return Home</p>
            <p class="next-card-hook">Explore selected work, writing, and design leadership.</p>
          </div>
          <div class="next-card-foot">
            <span class="next-card-scope">Work · Writing · About</span>
            <span class="next-card-cta">Return Home <span class="next-card-arrow" aria-hidden="true">→</span></span>
          </div>
        </div>
        <div class="next-card-bay" aria-hidden="true">
          <span class="next-bay-cross-h"></span>
          <span class="next-bay-cross-v"></span>
          ${renderBrandGlyph('home', 'next-glyph')}
        </div>
      </a>
    </section>`;
    }

    const next = projects[idx + 1];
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
    const artIdx = articles.findIndex((a) => a.slug === article.slug);
    const nextArt = artIdx !== -1 && artIdx < articles.length - 1 ? articles[artIdx + 1] : null;

    if (nextArt) {
      const hookHtml = nextArt.hook
        ? `\n            <p class="next-card-hook">${escapeHtml(nextArt.hook)}</p>`
        : '';
      return `
    <section class="next-section" aria-label="Next article">
      <a class="next-card" href="${escapeHtml(pages[nextArt.slug]?.url || `/writing/${nextArt.slug}.html`)}" data-brand="writing">
        <div class="next-card-copy">
          <div class="next-card-top">
            <span class="next-brand-text">${escapeHtml(nextArt.publication || nextArt.category || 'Article')}</span>
            <h2 class="next-card-years">Next Article</h2>
          </div>
          <div class="next-card-main">
            <p class="next-card-title">${escapeHtml(nextArt.title)}</p>${hookHtml}
          </div>
          <div class="next-card-foot">
            <span class="next-card-scope">${escapeHtml(nextArt.dateLabel || '')}${nextArt.readTime ? ` · ${escapeHtml(nextArt.readTime)}` : ''}</span>
            <span class="next-card-cta">Read Article <span class="next-card-arrow" aria-hidden="true">→</span></span>
          </div>
        </div>
        <div class="next-card-bay" aria-hidden="true">
          <span class="next-bay-cross-h"></span>
          <span class="next-bay-cross-v"></span>
          ${renderWritingGlyph(nextArt.slug, 'publication-glyph next-writing-glyph')}
        </div>
      </a>
    </section>`;
    }

    return `
    <section class="next-section" aria-label="Back to portfolio">
      <a class="next-card" href="/" data-brand="home">
        <div class="next-card-copy">
          <div class="next-card-top">
            <span class="next-brand-text">${escapeHtml(site.name)}</span>
            <h2 class="next-card-years">Back to Portfolio</h2>
          </div>
          <div class="next-card-main">
            <p class="next-card-title">Return Home</p>
            <p class="next-card-hook">Explore selected work, writing, and design leadership.</p>
          </div>
          <div class="next-card-foot">
            <span class="next-card-scope">Work · Writing · About</span>
            <span class="next-card-cta">Return Home <span class="next-card-arrow" aria-hidden="true">→</span></span>
          </div>
        </div>
        <div class="next-card-bay" aria-hidden="true">
          <span class="next-bay-cross-h"></span>
          <span class="next-bay-cross-v"></span>
          ${renderBrandGlyph('home', 'next-glyph')}
        </div>
      </a>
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
        ? `\n        <div class="mast-case-crumb"><span class="mast-crumb-sep" aria-hidden="true">/</span>${navCrumbLogoHtml}</div>`
        : article
          ? `\n        <div class="mast-case-crumb"><span class="mast-crumb-sep" aria-hidden="true">/</span><span class="mast-crumb-tag">${escapeHtml(article.publication || article.category || 'Article')}</span></div>`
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
          const authorField = Array.isArray(article.coAuthors) && article.coAuthors.length > 0
            ? [
                ...article.coAuthors.map((c) => ({
                  '@type': 'Person',
                  name: c.name,
                  ...(c.href ? { sameAs: c.href } : {}),
                })),
                { '@id': `${site.domain}/#person` },
              ]
            : { '@id': `${site.domain}/#person` };
          const articleNode = {
            '@type': 'Article',
            '@id': `${canonical}#article`,
            url: canonical,
            headline: article.title,
            description,
            image: ogImage,
            author: authorField,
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
        const hasCoAuthors = Array.isArray(art.coAuthors) && art.coAuthors.length > 0;
        const authorLabel = hasCoAuthors ? 'Authors' : 'Author';
        const selfLinkedIn = (site.jsonLd?.sameAs || []).find((u) => u.includes('linkedin.com')) || 'https://www.linkedin.com/in/joshmateo/';
        const selfAuthorHtml = `<a class="article-author-link" href="${escapeHtml(selfLinkedIn)}" target="_blank" rel="noopener noreferrer">${escapeHtml(site.author)}</a>`;
        const authorValueHtml = hasCoAuthors
          ? `${art.coAuthors.map((c) => c.href
              ? `<a class="article-author-link" href="${escapeHtml(c.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(c.name)}</a>`
              : escapeHtml(c.name)
            ).join(', ')} &amp; ${selfAuthorHtml}`
          : selfAuthorHtml;
        const metaItems = [
          `<div class="article-meta-item"><span class="article-meta-label">${authorLabel}</span><span class="article-meta-value">${authorValueHtml}</span></div>`,
          dateVal ? `<div class="article-meta-item"><span class="article-meta-label">Published</span><span class="article-meta-value">${dateVal}</span></div>` : '',
          art.readTime ? `<div class="article-meta-item"><span class="article-meta-label">Reading Time</span><span class="article-meta-value">${escapeHtml(art.readTime)}</span></div>` : '',
          art.publication ? `<div class="article-meta-item"><span class="article-meta-label">Publication</span><span class="article-meta-value">${escapeHtml(art.publication)}</span></div>` : '',
          art.externalHref
            ? `<div class="article-meta-item article-meta-item--source"><span class="article-meta-label">Original Source</span><a class="article-meta-link" href="${escapeHtml(art.externalHref)}" target="_blank" rel="noopener noreferrer">Read on ${escapeHtml(art.externalLabel || 'Medium')} <span aria-hidden="true">↗</span></a></div>`
            : art.originalSource
              ? `<div class="article-meta-item article-meta-item--source"><span class="article-meta-label">Original Source</span><span class="article-meta-value">Originally on ${escapeHtml(art.originalSource)}</span></div>`
              : '',
        ].filter(Boolean).join('\n            ');

        const metaHtml = `<aside class="article-hero-meta" aria-label="Article metadata">
            ${metaItems}
          </aside>`;

        return {
          heroHtml: `    <header class="article-hero">
      <div class="frame grid-12 article-hero-grid">
        <div class="article-hero-head">
          <p class="article-eyebrow">${numPrefix}${escapeHtml(art.category || 'Article')}</p>
          <h1 class="article-title">${escapeHtml(art.title)}</h1>${dekHtml}
        </div>
      </div>
    </header>`,
          metaHtml,
        };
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
            ? (() => {
                const { heroHtml, metaHtml } = renderArticleHero(article);
                let bodySlot = slot.trim();
                const heroBandRe = /(<div class="article-figure-band article-figure-band--hero[^"]*">[\s\S]*?<figure class="article-spread-figure grid-12">[\s\S]*?<div class="article-spread-media">[\s\S]*?<\/div>)([\s\S]*?)(<\/figure>)/;
                if (heroBandRe.test(bodySlot)) {
                  bodySlot = bodySlot.replace(heroBandRe, (_, mediaPart, capPart, closeFig) =>
                    `${mediaPart}\n          <div class="article-spread-aside">\n            ${metaHtml}${capPart.trim() ? `\n            ${capPart.trim()}` : ''}\n          </div>\n        ${closeFig}`
                  );
                } else {
                  bodySlot = `<div class="frame grid-12" style="margin-bottom:32px;">${metaHtml}</div>\n${bodySlot}`;
                }
                return `  <main id="main" class="article-main" data-article="${escapeHtml(article.slug)}">
${heroHtml}
    <article class="article-body">
${bodySlot}
    </article>${renderArticleFooter(article)}
  </main>`;
              })()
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
  <meta name="theme-color" content="#0c0d0f">
  <script>
    (function(){try{var s=localStorage.getItem('jm-theme');var p=s==='paper'||(!s&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches);if(p){document.documentElement.setAttribute('data-theme','paper');var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content','#eae8e1');}}catch(e){}})();
  </script>
  <link rel="stylesheet" href="/styles/main.css?v=${cssHash}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500&family=IBM+Plex+Serif:ital,wght@1,400&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
  <noscript><link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500&family=IBM+Plex+Serif:ital,wght@1,400&display=swap" rel="stylesheet"></noscript>${jsonLdHtml}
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

  <!-- Google tag (gtag.js) deferred off critical load path -->
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', ${JSON.stringify(site.gtagId)});
    (function(){
      var loaded = false;
      function loadGtag(){
        if (loaded) return;
        loaded = true;
        var s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(site.gtagId)}';
        document.head.appendChild(s);
      }
      window.addEventListener('load', function(){
        if ('requestIdleCallback' in window) requestIdleCallback(loadGtag, { timeout: 2500 });
        else setTimeout(loadGtag, 1500);
      }, { once: true });
    })();
  </script>

  <title>${escapeHtml(pageMeta.title)}</title>
</head>

<body>
  <a class="skip-link" href="#main">Skip to main content</a>

  <div class="nav-blur-stack" aria-hidden="true"></div>

  <header class="masthead">
    <div class="frame grid-12">
      <div class="mast-brand"><a href="/">${escapeHtml(site.name)}</a></div>
      <div class="mast-center">
        <nav class="mast-nav" aria-label="Primary">
          <a href="${workHref}"${(active === 'work' && pageKey !== 'index') || proj ? ' aria-current="page"' : ''}>Work</a>
          <a href="${writingHref}"${(active === 'writing' && pageKey !== 'index') || article ? ' aria-current="page"' : ''}>Writing</a>
          <a href="/about.html"${active === 'about' ? ' aria-current="page"' : ''}>About</a>
        </nav>${navCrumbHtml}
      </div>
      <div class="mast-actions">
        <a class="mast-resume-link" href="/media/JoshMateo-Resume.pdf" download="JoshMateo-Resume.pdf">Resume<svg class="mast-dl-icon" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M7 2.2v6.6M4.2 6.4L7 9.2l2.8-2.8M2.5 11.5h9" stroke="currentColor" stroke-width="1.2" stroke-linecap="square" stroke-linejoin="miter"/></svg></a>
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
        <svg class="vinyl-disc" viewBox="0 0 240 240" role="img" aria-label="Josh Mateo, Copyright ${site.fallbackYear}, Seattle, WA">
          <defs>
            <path id="vinyl-outer-track" d="M 120,120 m -98,0 a 98,98 0 1,1 196,0 a 98,98 0 1,1 -196,0" />
            <path id="vinyl-mid-track" d="M 120,120 m -74,0 a 74,74 0 1,1 148,0 a 74,74 0 1,1 -148,0" />
          </defs>
          <g class="vinyl-ring-outer">
            <text class="vinyl-text-outer">
              <textPath href="#vinyl-outer-track" startOffset="0%" textLength="602" lengthAdjust="spacing">JOSH MATEO · © ${site.fallbackYear} · SEATTLE, WA · JOSH MATEO · © ${site.fallbackYear} · SEATTLE, WA ·</textPath>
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
      <p class="footer-mobile-meta">Josh Mateo · © ${site.fallbackYear} · Seattle, WA</p>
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
      let extraHtml = '';
      if (cols.length >= 2) {
        const plainTexts = cols.map((c) => stripTagsPlain(c));
        const combinedLen = plainTexts[0].length + plainTexts[1].length;
        const mobileText = combinedLen <= 250
          ? `${plainTexts[0]} ${plainTexts[1]}`
          : (condenseCaseParagraphs(plainTexts).text || plainTexts[1] || plainTexts[0]);
        const col0Html = cols[0].replace(/class="editorial-body"/g, 'class="editorial-body case-desktop-p"');
        const mobileP = `\n          <p class="editorial-body case-mobile-summary">${escapeHtml(mobileText)}</p>`;
        extraHtml = `\n        <div class="editorial-overview-sub">${col0Html}${mobileP}</div>`
          + cols.slice(1).map((c) => `\n        <div class="editorial-overview-sub-2">${c}</div>`).join('');
      } else if (cols.length === 1) {
        extraHtml = `\n        <div class="editorial-overview-sub">${cols[0]}</div>`;
      } else if (slot.trim()) {
        extraHtml = `\n        <div class="editorial-overview-lead" style="margin-top:24px;">${slot.trim()}</div>`;
      }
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
      let textHtml = textMatch ? textMatch[1].trim() : '';
      let mediaHtml = mediaMatch ? mediaMatch[1].trim() : '';

      // Deterministically condense multi-paragraph spreads for mobile (desktop copy unchanged)
      const bodyParas = [...textHtml.matchAll(/<p class="editorial-body">([\s\S]*?)<\/p>/g)].map((m) => stripTagsPlain(m[1]));
      if (bodyParas.length > 1) {
        const res = condenseCaseParagraphs(bodyParas);
        const mobileText = res.text || bodyParas[0];
        textHtml = textHtml.replace(/class="editorial-body"/g, 'class="editorial-body case-desktop-p"')
          + `\n          <p class="editorial-body case-mobile-summary">${escapeHtml(mobileText)}</p>`;
      }

      // Zero-orphan spread guard + single-item media-grid expansion inside spreads
      let spreadMobileHide = false;
      const figs = [...mediaHtml.matchAll(/<figure\b[^>]*class="([^"]*)"/g)].map((m) => m[1]);
      const hasInteractive = mediaHtml.includes('sq-ed-plate');
      if (!hasInteractive && figs.length > 0) {
        const visibleCount = figs.filter((cls) => !cls.includes('mobile-asset-hide')).length;
        if (visibleCount === 0) {
          spreadMobileHide = true;
        } else if (visibleCount === 1 && mediaHtml.includes('media-grid')) {
          mediaHtml = mediaHtml
            .replace(/class="(media-grid[^"]*)"/, 'class="$1 mobile-single-media"')
            .replace(/\s*data-carousel="rail"/, '');
        }
      }

      const kickerHtml = attrs.kicker
        ? `<p class="editorial-kicker">${attrs.num ? `<span>${escapeHtml(attrs.num)}</span>` : ''}${escapeHtml(attrs.kicker)}</p>\n          `
        : '';
      const headingHtml = attrs.heading
        ? `<h3 class="editorial-spread-h3">${escapeHtml(attrs.heading)}</h3>\n          `
        : '';
      const secClasses = ['editorial-band--tight', attrs.class || '', spreadMobileHide ? 'mobile-asset-hide' : ''].filter(Boolean).join(' ');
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
      const cleaned = slot.trim().replace(/^[“"]/, '').replace(/[”"]$/, '').trim();
      const kicker = escapeHtml(attrs.kicker || 'Key Principle');
      return `<section class="${secClasses}">
      <div class="frame">
        <div class="quote-plate">
          <span class="quote-plate-reg quote-plate-reg--tl" aria-hidden="true"></span>
          <span class="quote-plate-reg quote-plate-reg--tr" aria-hidden="true"></span>
          <span class="quote-plate-reg quote-plate-reg--bl" aria-hidden="true"></span>
          <span class="quote-plate-reg quote-plate-reg--br" aria-hidden="true"></span>
          <div class="quote-plate-rail">
            <p class="quote-plate-kicker">${kicker}</p>
            <svg class="quote-plate-glyph" viewBox="0 0 116 92" fill="none" aria-hidden="true">
              <path class="quote-plate-stroke" d="M12 52 H46 V86 H12 Z M12 52 C12 24 26 10 46 6"/>
              <path class="quote-plate-stroke" d="M62 52 H96 V86 H62 Z M62 52 C62 24 76 10 96 6"/>
              <circle class="quote-plate-dot" cx="46" cy="6" r="2.5"/>
              <circle class="quote-plate-dot" cx="96" cy="6" r="2.5"/>
            </svg>
          </div>
          <blockquote class="quote-plate-body">${cleaned}</blockquote>
        </div>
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
      const isCarousel = attrs.cols === '4' || isPrinciples;
      const carouselAttr = isCarousel ? ' data-carousel="rail"' : '';
      const secClasses = [isPrinciples ? 'editorial-principles-band' : 'editorial-band', attrs.class || ''].filter(Boolean).join(' ');
      return `<section class="${secClasses}">
      <div class="frame">
        ${kickerHtml}<div class="${gridCls}"${carouselAttr}>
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
            <!-- Isometric 3x2 in-store inventory plinth -->
            <polygon class="d-fill-bg d-hair" points="75,124 177,73 245,107 143,158"/>
            <polyline class="d-hair" points="75,124 75,131 143,165 245,114 245,107"/>
            <line class="d-hair" x1="143" y1="158" x2="143" y2="165"/>
            <!-- Internal 3x2 SKU bay gridlines -->
            <line class="d-hair" x1="109" y1="141" x2="211" y2="90" stroke-dasharray="2 3"/>
            <line class="d-hair" x1="109" y1="107" x2="177" y2="141" stroke-dasharray="2 3"/>
            <line class="d-hair" x1="143" y1="90" x2="211" y2="124" stroke-dasharray="2 3"/>
            <!-- Recessed footprint socket revealed underneath active SKU on hover -->
            <polygon class="d-hair d-sq-slot" points="119,107 143,95 167,107 143,119" stroke-dasharray="2 3"/>
            <!-- Vertical dashed projection rails (live online sync on hover) -->
            <g class="d-sq-rails">
              <line class="d-hair" x1="119" y1="107" x2="119" y2="83" stroke-dasharray="2 3"/>
              <line class="d-hair" x1="167" y1="107" x2="167" y2="83" stroke-dasharray="2 3"/>
              <line class="d-hair" x1="143" y1="119" x2="143" y2="95" stroke-dasharray="2 3"/>
            </g>
            <!-- Active 3D isometric SKU cube: seated in shelf at rest, lifts into live online catalog on hover -->
            <g class="d-sq-item">
              <polygon class="d-fill-bg d-focal" points="119,81 143,93 143,119 119,107"/>
              <polygon class="d-fill-bg d-focal" points="143,93 167,81 167,107 143,119"/>
              <polygon class="d-fill-bg d-focal" points="119,81 143,69 167,81 143,93"/>
              <circle class="d-focal-solid" cx="143" cy="81" r="2.2"/>
            </g>
            <!-- Live stock & pricing readout leader emerging on hover -->
            <g class="d-sq-meta">
              <polyline class="d-focal" points="172,56 194,42 238,42"/>
              <line class="d-hair" x1="194" y1="49" x2="226" y2="49"/>
              <circle class="d-focal-solid" cx="238" cy="42" r="2"/>
            </g>
          </svg>`,
        events: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- Architectural datum ticks along perforation seam -->
            <line class="d-hair d-sq-seam" x1="194" y1="34" x2="194" y2="48"/>
            <line class="d-hair d-sq-seam" x1="194" y1="132" x2="194" y2="146"/>
            <!-- Main ticket body with left letterpress notch -->
            <path class="d-fill-bg d-hair" d="M 70 54 H 194 V 126 H 70 V 98 A 8 8 0 0 0 70 82 Z"/>
            <!-- Native event date-grid module inside ticket body -->
            <rect class="d-hair" x="88" y="68" width="30" height="30"/>
            <line class="d-hair" x1="88" y1="76" x2="118" y2="76"/>
            <line class="d-hair" x1="98" y1="76" x2="98" y2="98" stroke-dasharray="2 2"/>
            <line class="d-hair" x1="108" y1="76" x2="108" y2="98" stroke-dasharray="2 2"/>
            <line class="d-hair" x1="88" y1="87" x2="118" y2="87" stroke-dasharray="2 2"/>
            <rect class="d-focal-solid" x="101" y="80" width="4" height="4"/>
            <!-- Event metadata drafting rules (venue, schedule, tier) -->
            <line class="d-focal" x1="130" y1="74" x2="178" y2="74"/>
            <line class="d-hair" x1="130" y1="84" x2="168" y2="84"/>
            <line class="d-hair" x1="130" y1="94" x2="154" y2="94"/>
            <line class="d-hair" x1="88" y1="112" x2="178" y2="112" stroke-dasharray="2 3"/>
            <!-- Detachable admission stub with right letterpress notch -->
            <g class="d-sq-stub">
              <path class="d-fill-bg d-focal" d="M 194 54 H 250 V 82 A 8 8 0 0 0 250 98 V 126 H 194 Z"/>
              <line class="d-focal" x1="194" y1="54" x2="194" y2="126" stroke-dasharray="3 3"/>
              <circle class="d-hair" cx="220" cy="90" r="13" stroke-dasharray="2 3"/>
              <circle class="d-fill-bg d-focal" cx="220" cy="90" r="6.5"/>
              <circle class="d-focal-solid" cx="220" cy="90" r="2.2"/>
            </g>
          </svg>`,
        donations: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- Architectural datum axes -->
            <line class="d-hair" x1="160" y1="26" x2="160" y2="156" stroke-dasharray="2 4"/>
            <line class="d-hair" x1="68" y1="122" x2="252" y2="122" stroke-dasharray="2 4"/>
            <!-- Three concentric perspective contribution tier rings -->
            <ellipse class="d-hair d-sq-tier-3" cx="160" cy="122" rx="74" ry="23"/>
            <ellipse class="d-hair d-sq-tier-2" cx="160" cy="122" rx="50" ry="15.5"/>
            <ellipse class="d-hair d-sq-tier-1" cx="160" cy="122" rx="26" ry="8" stroke-dasharray="2 3"/>
            <!-- Tax ID / ledger registration brackets emerging on hover -->
            <g class="d-sq-rays">
              <path class="d-focal" d="M 86 116 V 128 M 234 116 V 128"/>
              <line class="d-hair" x1="138" y1="154" x2="182" y2="154"/>
            </g>
            <!-- 3D wireframe contribution sphere poised above basin at rest; drops into tiers on hover -->
            <g class="d-sq-don">
              <circle class="d-focal d-sq-halo" cx="160" cy="72" r="32" stroke-dasharray="3 3"/>
              <circle class="d-fill-bg d-focal" cx="160" cy="72" r="22"/>
              <ellipse class="d-hair" cx="160" cy="72" rx="10" ry="22"/>
              <ellipse class="d-hair" cx="160" cy="72" rx="22" ry="7.5" stroke-dasharray="2 3"/>
              <circle class="d-focal-solid" cx="160" cy="72" r="2.4"/>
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
      const mobileHide = isMobileOptionalAsset(attrs.src, attrs.width, attrs.height);
      const mobileCls = mobileHide ? 'mobile-asset-hide' : '';
      const extraCls = [attrs.class ? escapeHtml(attrs.class) : '', mobileCls].filter(Boolean).join(' ');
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
        const scrollAria = escapeHtml(figNum ? `Scrollable specimen ${figNum}, click or press Enter to scroll` : 'Scrollable specimen, click or press Enter to scroll');
        const plateCls = ['editorial-scroll-plate', mobileCls].filter(Boolean).join(' ');
        const plate = `<figure class="${plateCls}"${scrollH}>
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
        const plateCls = [isPaper ? 'editorial-plate editorial-plate--paper' : 'editorial-plate', mobileCls].filter(Boolean).join(' ');
        const plate = `<figure class="${plateCls}">
          <div class="editorial-plate-media">${img}</div>${capBar}
        </figure>`;
        if (attrs.variant === 'inline') return plate;
        const secClasses = ['editorial-band--media', extraCls].filter(Boolean).join(' ');
        return `<section class="${secClasses}"><div class="frame">${plate}</div></section>`;
      }

      if (attrs.variant === 'inline') {
        const cleanCls = ['editorial-media-clean', mobileCls].filter(Boolean).join(' ');
        return `<div class="${cleanCls}">${img}</div>`;
      }
      const secClasses = ['editorial-band--media', extraCls].filter(Boolean).join(' ');
      return `<section class="${secClasses}"><div class="frame"><div class="editorial-media-clean">${img}</div></div></section>`;
    },

    'media-grid'(attrs, slot) {
      const figs = [...slot.matchAll(/<figure\b[^>]*class="([^"]*)"/g)].map((m) => m[1]);
      const visibleCount = figs.filter((cls) => !cls.includes('mobile-asset-hide')).length;
      const allHidden = figs.length > 0 && visibleCount === 0;
      const singleVisible = figs.length > 1 && visibleCount === 1;
      const secClasses = ['editorial-band--media', attrs.class ? escapeHtml(attrs.class) : '', allHidden ? 'mobile-asset-hide' : ''].filter(Boolean).join(' ');
      const baseGridCls = attrs.cols === '2' ? 'media-grid media-grid--2' : attrs.cols === '3' ? 'media-grid media-grid--3' : 'media-grid';
      const gridCls = singleVisible ? `${baseGridCls} mobile-single-media` : baseGridCls;
      const isCarousel = (attrs.cols === '2' || attrs.cols === '3') && !singleVisible;
      const carouselAttr = isCarousel ? ' data-carousel="rail"' : '';
      if (attrs.inline === 'true') {
        return `<div class="${gridCls}"${carouselAttr}>
          ${slot.trim()}
        </div>`;
      }
      const headerHtml = attrs.kicker
        ? `<div class="grid-12 editorial-grid-head"><div class="editorial-grid-head-rail"><p class="editorial-kicker" style="margin:0;">${attrs.num ? `<span>${escapeHtml(attrs.num)}</span>` : ''}${escapeHtml(attrs.kicker)}</p></div>${attrs.intro ? `<div class="editorial-grid-head-main"><p class="editorial-grid-intro">${attrs.intro}</p></div>` : ''}</div>\n        `
        : '';
      return `<section class="${secClasses}">
      <div class="frame">
        ${headerHtml}<div class="${gridCls}"${carouselAttr}>
          ${slot.trim()}
        </div>
      </div>
    </section>`;
    },

    'writing-card'(attrs) {
      const extAttrs = attrs.external === 'true' ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<li>
              <a class="publication-card" href="${escapeHtml(attrs.href || '#')}"${extAttrs}>
                <div class="publication-card-meta">
                  <span class="publication-card-idx"><span class="publication-card-dot" aria-hidden="true"></span>${escapeHtml(attrs.num || '')}</span>
                  <span>${escapeHtml(attrs.meta || '')}</span>
                </div>
                <div class="publication-card-graphic" aria-hidden="true">
                  ${renderWritingGlyph(attrs.glyph || '', 'publication-glyph')}
                </div>
                <div class="publication-card-body">
                  <h3 class="publication-title">${escapeHtml(attrs.title || '')}</h3>
                  <p class="publication-hook">${escapeHtml(attrs.hook || '')}</p>
                  <div class="publication-card-foot">
                    <span class="publication-card-action">${escapeHtml(attrs.action || 'Read the article →')}</span>
                  </div>
                </div>
              </a>
            </li>`;
    },

    'career-quote'(attrs, slot) {
      const cleaned = slot.trim().replace(/^[“"]/, '').replace(/[”"]$/, '').trim();
      return `<div class="about-spine-quote-band">
            <div class="quote-plate quote-plate--career">
              <span class="quote-plate-reg quote-plate-reg--tl" aria-hidden="true"></span>
              <span class="quote-plate-reg quote-plate-reg--tr" aria-hidden="true"></span>
              <span class="quote-plate-reg quote-plate-reg--bl" aria-hidden="true"></span>
              <span class="quote-plate-reg quote-plate-reg--br" aria-hidden="true"></span>
              <div class="quote-plate-rail">
                <p class="quote-plate-kicker">${escapeHtml(attrs.kicker || 'Reflection')}</p>
                <svg class="quote-plate-glyph" viewBox="0 0 116 92" fill="none" aria-hidden="true">
                  <path class="quote-plate-stroke" d="M12 52 H46 V86 H12 Z M12 52 C12 24 26 10 46 6"/>
                  <path class="quote-plate-stroke" d="M62 52 H96 V86 H62 Z M62 52 C62 24 76 10 96 6"/>
                  <circle class="quote-plate-dot" cx="46" cy="6" r="2.5"/>
                  <circle class="quote-plate-dot" cx="96" cy="6" r="2.5"/>
                </svg>
              </div>
              <blockquote class="quote-plate-body">${cleaned}</blockquote>
            </div>
          </div>`;
    },

    'cs-token'(attrs) {
      return `<button type="button" class="cs-tok-chip" data-cs-copy="var(${escapeHtml(attrs.token || '')})"><span class="cs-tok-well ${escapeHtml(attrs.well || '')}"></span><span><strong>${escapeHtml(attrs.label || '')}</strong><small>${escapeHtml(attrs.token || '')}</small></span></button>`;
    },

    'cs-gate'(attrs) {
      return `<button type="button" class="cs-gate-switch" data-cs-gate="${escapeHtml(attrs.num || '')}" aria-pressed="false">
                    <span class="cs-mono">${escapeHtml(attrs.label || '')}</span>
                    <span class="cs-gate-pill"><span class="cs-gate-led" aria-hidden="true"></span><em class="cs-gate-state">PASS</em></span>
                  </button>`;
    },

    'writing-glyph'(attrs) {
      return renderWritingGlyph(attrs.name, attrs.class || 'publication-glyph');
    },

    'square-editor'(attrs) {
      const figNum = attrs.fig || 'FIG. 03';
      const capDesc = attrs.alt || 'Interactive exploration of four early WYSIWYG and in-page editor concepts';
      return `<figure class="editorial-plate sq-ed-plate" data-sq-editor>
          <div class="sq-ed-tabs" role="tablist" aria-label="Editor UI concepts">
            <button type="button" class="sq-ed-tab is-active" role="tab" aria-selected="true" aria-controls="sq-ed-panel-1" id="sq-ed-tab-1" data-ed-tab="1"><span>01</span>Rail Popover</button>
            <button type="button" class="sq-ed-tab" role="tab" aria-selected="false" aria-controls="sq-ed-panel-2" id="sq-ed-tab-2" data-ed-tab="2"><span>02</span>Side Drawer</button>
            <button type="button" class="sq-ed-tab" role="tab" aria-selected="false" aria-controls="sq-ed-panel-3" id="sq-ed-tab-3" data-ed-tab="3"><span>03</span>Top Carousel</button>
            <button type="button" class="sq-ed-tab" role="tab" aria-selected="false" aria-controls="sq-ed-panel-4" id="sq-ed-tab-4" data-ed-tab="4"><span>04</span>Drag &amp; Outline</button>
          </div>

          <div class="sq-ed-stage">
            <!-- Concept 01: Left Rail + Contextual Popover -->
            <div class="sq-ed-panel is-active is-open" id="sq-ed-panel-1" role="tabpanel" aria-labelledby="sq-ed-tab-1" data-ed-panel="1">
              <div class="sq-ed-frame sq-ed-frame--rail">
                <div class="sq-ed-rail">
                  <div class="sq-ed-rail-group">
                    <span class="sq-ed-ico" aria-hidden="true">‹</span>
                    <button type="button" class="sq-ed-ico sq-ed-ico--trigger" data-ed-toggle aria-label="Toggle popover menu" title="Toggle popover">+</button>
                  </div>
                  <div class="sq-ed-rail-group">
                    <span class="sq-ed-pill-mini" aria-hidden="true"><span></span></span>
                    <span class="sq-ed-ico" aria-hidden="true"></span>
                    <span class="sq-ed-ico" aria-hidden="true"></span>
                  </div>
                </div>
                <div class="sq-ed-canvas">
                  <div class="sq-ed-popover" aria-hidden="true">
                    <span class="sq-ed-pop-title"></span>
                    <span class="sq-ed-pop-line"></span>
                    <span class="sq-ed-pop-line"></span>
                    <span class="sq-ed-pop-line sq-ed-pop-line--short"></span>
                  </div>
                  <div class="sq-ed-hero-wire">
                    <span class="sq-ed-wire-h"></span>
                    <span class="sq-ed-wire-p"></span>
                    <span class="sq-ed-wire-p sq-ed-wire-p--short"></span>
                  </div>
                </div>
              </div>
              <p class="sq-ed-note"><strong>01 / Left Rail + Popover:</strong> Keeps nearly the entire live storefront unobstructed while adding blocks from a compact contextual menu. <em>Click + on the rail to toggle.</em></p>
            </div>

            <!-- Concept 02: Left Rail + Slide-Out Section Drawer -->
            <div class="sq-ed-panel is-open" id="sq-ed-panel-2" role="tabpanel" aria-labelledby="sq-ed-tab-2" data-ed-panel="2" hidden>
              <div class="sq-ed-frame sq-ed-frame--rail">
                <div class="sq-ed-rail">
                  <div class="sq-ed-rail-group">
                    <span class="sq-ed-ico" aria-hidden="true">‹</span>
                    <button type="button" class="sq-ed-ico sq-ed-ico--trigger" data-ed-toggle aria-label="Toggle section drawer" title="Toggle drawer">×</button>
                  </div>
                  <div class="sq-ed-rail-group">
                    <span class="sq-ed-pill-mini" aria-hidden="true"><span></span></span>
                    <span class="sq-ed-ico" aria-hidden="true"></span>
                    <span class="sq-ed-ico" aria-hidden="true"></span>
                  </div>
                </div>
                <div class="sq-ed-canvas">
                  <div class="sq-ed-drawer">
                    <div class="sq-ed-drawer-head">
                      <span class="sq-ed-drawer-title"></span>
                      <span class="sq-ed-drawer-x" aria-hidden="true">×</span>
                    </div>
                    <div class="sq-ed-drawer-list">
                      <button type="button" class="sq-ed-card is-selected" data-ed-card><span>Hero</span></button>
                      <button type="button" class="sq-ed-card" data-ed-card><span>Items</span></button>
                      <button type="button" class="sq-ed-card" data-ed-card><span>Events</span></button>
                      <button type="button" class="sq-ed-card" data-ed-card><span>Donations</span></button>
                    </div>
                  </div>
                  <div class="sq-ed-hero-wire sq-ed-hero-wire--shifted">
                    <span class="sq-ed-wire-h"></span>
                    <span class="sq-ed-wire-p"></span>
                    <span class="sq-ed-wire-p sq-ed-wire-p--short"></span>
                  </div>
                </div>
              </div>
              <p class="sq-ed-note"><strong>02 / Left Rail + Section Drawer:</strong> Surfaces visual thumbnails of each module in a vertical library, at the cost of overlapping the left side of the canvas. <em>Click × to toggle drawer.</em></p>
            </div>

            <!-- Concept 03: Top Toolbar + Horizontal Carousel Tray -->
            <div class="sq-ed-panel is-open" id="sq-ed-panel-3" role="tabpanel" aria-labelledby="sq-ed-tab-3" data-ed-panel="3" hidden>
              <div class="sq-ed-frame sq-ed-frame--top">
                <div class="sq-ed-topbar">
                  <span class="sq-ed-switch" aria-hidden="true"><span></span></span>
                  <button type="button" class="sq-ed-ico sq-ed-ico--trigger" data-ed-toggle aria-label="Toggle section carousel" title="Toggle tray">×</button>
                  <div class="sq-ed-topbar-actions">
                    <span class="sq-ed-btn-ghost" aria-hidden="true"></span>
                    <span class="sq-ed-btn-primary" aria-hidden="true"></span>
                  </div>
                </div>
                <div class="sq-ed-canvas sq-ed-canvas--col">
                  <div class="sq-ed-tray">
                    <div class="sq-ed-tray-head">
                      <span class="sq-ed-drawer-title"></span>
                      <span class="sq-ed-drawer-x" aria-hidden="true">×</span>
                    </div>
                    <div class="sq-ed-tray-row">
                      <button type="button" class="sq-ed-ico" data-ed-carousel="prev" aria-label="Previous module">‹</button>
                      <div class="sq-ed-tray-cards">
                        <button type="button" class="sq-ed-tray-card is-selected" data-ed-card><span>Items Grid</span></button>
                        <button type="button" class="sq-ed-tray-card" data-ed-card><span>Event Pass</span></button>
                        <button type="button" class="sq-ed-tray-card" data-ed-card><span>Donation</span></button>
                      </div>
                      <button type="button" class="sq-ed-ico" data-ed-carousel="next" aria-label="Next module">›</button>
                    </div>
                    <div class="sq-ed-tray-bar"><span class="sq-ed-tray-progress"></span></div>
                  </div>
                  <div class="sq-ed-hero-wire sq-ed-hero-wire--compact">
                    <span class="sq-ed-wire-p"></span>
                    <span class="sq-ed-wire-p sq-ed-wire-p--short"></span>
                  </div>
                </div>
              </div>
              <p class="sq-ed-note"><strong>03 / Top Toolbar + Horizontal Carousel:</strong> Preserves full-width storefront proportions while browsing modules horizontally. <em>Click × or arrows to interact.</em></p>
            </div>

            <!-- Concept 04: Page Outline + Drag-and-Drop WYSIWYG Canvas -->
            <div class="sq-ed-panel is-open" id="sq-ed-panel-4" role="tabpanel" aria-labelledby="sq-ed-tab-4" data-ed-panel="4" hidden>
              <div class="sq-ed-frame sq-ed-frame--top">
                <div class="sq-ed-topbar">
                  <span class="sq-ed-switch" aria-hidden="true"><span></span></span>
                  <span class="sq-ed-ico sq-ed-ico--accent" aria-hidden="true">+</span>
                  <div class="sq-ed-topbar-actions">
                    <span class="sq-ed-btn-ghost" aria-hidden="true"></span>
                    <span class="sq-ed-btn-primary" aria-hidden="true"></span>
                  </div>
                </div>
                <div class="sq-ed-split">
                  <div class="sq-ed-outline">
                    <div class="sq-ed-outline-head"><span></span></div>
                    <button type="button" class="sq-ed-thumb" data-ed-thumb="0" aria-label="Header block">
                      <span class="sq-ed-thumb-line"></span>
                      <span class="sq-ed-thumb-line sq-ed-thumb-line--sm"></span>
                    </button>
                    <button type="button" class="sq-ed-thumb is-selected" data-ed-thumb="1" aria-label="Split grid block">
                      <span class="sq-ed-thumb-rings"></span>
                    </button>
                    <button type="button" class="sq-ed-thumb sq-ed-thumb--empty" data-ed-thumb="2" aria-label="Empty section slot">×</button>
                    <div class="sq-ed-drag-ghost" aria-hidden="true">
                      <span class="sq-ed-dg-a"></span>
                      <span class="sq-ed-dg-b"></span>
                      <span class="sq-ed-dg-c"></span>
                    </div>
                  </div>
                  <div class="sq-ed-wy-canvas">
                    <div class="sq-ed-wy-grid">
                      <div class="sq-ed-wy-col-a">
                        <span class="sq-ed-wy-top"></span>
                        <span class="sq-ed-wy-dark"></span>
                      </div>
                      <div class="sq-ed-wy-col-b">
                        <span class="sq-ed-wy-mid"></span>
                        <span class="sq-ed-wy-add">+ Add Block</span>
                      </div>
                      <div class="sq-ed-wy-col-c">
                        <span class="sq-ed-wy-dark"></span>
                        <span class="sq-ed-wy-light"></span>
                        <span class="sq-ed-wy-top"></span>
                      </div>
                    </div>
                    <div class="sq-ed-wy-dots" aria-hidden="true"><span></span><span></span><span></span></div>
                  </div>
                </div>
              </div>
              <p class="sq-ed-note"><strong>04 / Page Outline + Drag-and-Drop WYSIWYG:</strong> Powerful for freeform grids, but brittle to maintain across distinct item, event, and donation data models. <em>Click outline thumbnails to inspect.</em></p>
            </div>
          </div>

          <figcaption class="editorial-plate-cap"><span class="editorial-plate-fig">${escapeHtml(figNum)}</span><span class="editorial-plate-desc">${escapeHtml(capDesc)}</span></figcaption>
        </figure>`;
    },

    'square-flow'(attrs) {
      const figNum = attrs.fig || 'FIG. 05C';
      const capDesc = attrs.alt || 'End-to-end merchant onboarding, selling-type branching, and Square Dashboard management flow';
      const uiChrome = `<rect class="swf-frame" x="1" y="1" width="158" height="94"/><line class="swf-line" x1="1" y1="12" x2="159" y2="12"/><circle class="swf-dot" cx="8" cy="6.5" r="1.5"/><circle class="swf-dot" cx="14" cy="6.5" r="1.5"/><circle class="swf-dot" cx="20" cy="6.5" r="1.5"/>`;
      const arrowSvg = `<svg class="sq-flow-arrow" viewBox="0 0 24 12" fill="none" aria-hidden="true"><line x1="0" y1="6" x2="21" y2="6"/><polyline points="16,2 21,6 16,10"/></svg>`;
      return `<section class="editorial-band--media mobile-asset-hide">
      <div class="frame">
        <figure class="editorial-plate sq-flow-plate">
          <div class="sq-flow-head">
            <div class="sq-flow-head-left">
              <span class="sq-flow-kicker">03.1 / Information Architecture</span>
              <h3 class="sq-flow-title">Onboarding &amp; Storefront Flow</h3>
            </div>
            <div class="sq-flow-legend" aria-label="Diagram legend">
              <span class="sq-flow-legend-item"><span class="sq-flow-swatch sq-flow-swatch--main"></span>Core Path</span>
              <span class="sq-flow-legend-item"><span class="sq-flow-swatch sq-flow-swatch--branch"></span>Optional Step</span>
              <span class="sq-flow-legend-item"><span class="sq-flow-swatch sq-flow-swatch--type"></span>Offering Schema</span>
            </div>
          </div>

          <div class="sq-flow-scroll">
            <div class="sq-flow-canvas">
              <div class="sq-flow-phase">
                <p class="sq-flow-phase-label"><span>Phase 01</span> Onboarding to First Publish</p>
                <div class="sq-flow-track sq-flow-track--p1">
                  <div class="sq-flow-col">
                    <div class="sq-flow-node">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">01</span><span class="sq-flow-node-name">Template Selection</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-block-strong" x="54" y="21" width="52" height="6"/>
                        <rect class="swf-block" x="42" y="31" width="76" height="3"/>
                        <rect class="swf-block" x="14" y="42" width="40" height="42"/>
                        <rect class="swf-block" x="60" y="42" width="40" height="42"/>
                        <rect class="swf-block" x="106" y="42" width="40" height="42"/>
                      </svg>
                      <p class="sq-flow-meta">Welcome message · Choose template</p>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-node">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">02</span><span class="sq-flow-node-name">Template Preview</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-bar" x="2" y="13" width="156" height="9"/>
                        <rect class="swf-cta" x="132" y="15.5" width="22" height="4"/>
                        <rect class="swf-block-strong" x="14" y="30" width="132" height="34"/>
                        <rect class="swf-block" x="14" y="70" width="62" height="16"/>
                        <rect class="swf-block" x="84" y="70" width="62" height="16"/>
                      </svg>
                      <p class="sq-flow-meta">Full scrollable storefront preview</p>
                    </div>
                    <div class="sq-flow-branch-link" aria-hidden="true"></div>
                    <div class="sq-flow-node sq-flow-node--branch">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">02B</span><span class="sq-flow-node-name">General Disclaimer</span></div>
                      <p class="sq-flow-meta">Confirm &amp; supply basic business info before editing</p>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-node">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">03</span><span class="sq-flow-node-name">Business Info</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-modal" x="2" y="13" width="156" height="81"/>
                        <rect class="swf-cta" x="130" y="16" width="22" height="4.5"/>
                        <rect class="swf-field" x="56" y="25" width="48" height="7"/>
                        <rect class="swf-field" x="34" y="38" width="28" height="28"/>
                        <rect class="swf-field" x="68" y="38" width="58" height="10"/>
                        <rect class="swf-field" x="68" y="52" width="58" height="14"/>
                        <rect class="swf-field" x="34" y="72" width="92" height="10"/>
                      </svg>
                      <p class="sq-flow-meta">Logo, Name, Description · Map &amp; Street Address</p>
                    </div>
                    <div class="sq-flow-branch-link" aria-hidden="true"></div>
                    <div class="sq-flow-node sq-flow-node--branch">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">03B</span><span class="sq-flow-node-name">Business Hours</span></div>
                      <p class="sq-flow-meta">Optional weekly schedule for local pickup</p>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-node sq-flow-node--accent">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">04</span><span class="sq-flow-node-name">Select Selling Type</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-modal" x="2" y="13" width="156" height="81"/>
                        <rect class="swf-cta" x="130" y="16" width="22" height="4.5"/>
                        <rect class="swf-field" x="56" y="26" width="48" height="7"/>
                        <rect class="swf-field" x="42" y="38" width="76" height="4"/>
                        <rect class="swf-field" x="24" y="50" width="34" height="28"/>
                        <rect class="swf-field-accent" x="63" y="50" width="34" height="28"/>
                        <rect class="swf-field" x="102" y="50" width="34" height="28"/>
                      </svg>
                      <p class="sq-flow-meta">Branches into dedicated offering schemas</p>
                    </div>
                    <div class="sq-flow-fan">
                      <div class="sq-flow-sub"><strong>Ticket</strong><span>Event Name · Date Range · Tiers · Location</span></div>
                      <div class="sq-flow-sub"><strong>Item</strong><span>Import Items · Create New · Filter / Search</span></div>
                      <div class="sq-flow-sub"><strong>Donation</strong><span>Campaign · Price Tiers · Social Sharing</span></div>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-node">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">05</span><span class="sq-flow-node-name">Site Editor</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-bar" x="2" y="13" width="156" height="9"/>
                        <rect class="swf-cta" x="130" y="15.5" width="24" height="4"/>
                        <rect class="swf-block-strong" x="14" y="29" width="132" height="42"/>
                        <rect class="swf-block" x="48" y="75" width="64" height="5"/>
                        <rect class="swf-bar" x="2" y="85" width="156" height="9"/>
                      </svg>
                      <p class="sq-flow-meta">Add Widgets · Page Controls · Save &amp; Publish</p>
                    </div>
                  </div>
                </div>
              </div>

              <div class="sq-flow-handoff" aria-hidden="true">
                <span class="sq-flow-handoff-line"></span>
                <span class="sq-flow-handoff-tag">Published Storefront ↳ Continues in Square Dashboard</span>
                <span class="sq-flow-handoff-line"></span>
              </div>

              <div class="sq-flow-phase">
                <p class="sq-flow-phase-label"><span>Phase 02</span> Dashboard &amp; Ongoing Management</p>
                <div class="sq-flow-track sq-flow-track--p2">
                  <div class="sq-flow-col">
                    <div class="sq-flow-node">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">06</span><span class="sq-flow-node-name">Order Management</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-bar" x="1" y="12" width="12" height="83"/>
                        <rect class="swf-block" x="20" y="20" width="22" height="4"/>
                        <rect class="swf-block-strong" x="20" y="34" width="62" height="40"/>
                        <rect class="swf-cta" x="34" y="79" width="30" height="4.5"/>
                        <rect class="swf-block" x="90" y="34" width="58" height="22"/>
                        <rect class="swf-block" x="90" y="60" width="58" height="16"/>
                      </svg>
                      <p class="sq-flow-meta">Incoming Orders · Filter / Search · New &amp; Complete · Campaigns</p>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-node">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">07</span><span class="sq-flow-node-name">Online Products</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-bar" x="1" y="12" width="12" height="83"/>
                        <rect class="swf-cta" x="122" y="20" width="26" height="5"/>
                        <rect class="swf-block-strong" x="20" y="32" width="128" height="6"/>
                        <rect class="swf-block" x="20" y="42" width="128" height="6"/>
                        <rect class="swf-block" x="20" y="52" width="128" height="6"/>
                        <rect class="swf-block" x="20" y="62" width="128" height="6"/>
                        <rect class="swf-block" x="20" y="72" width="128" height="6"/>
                        <rect class="swf-block" x="20" y="82" width="128" height="6"/>
                      </svg>
                      <p class="sq-flow-meta">All Items · Filter / Search · Create New</p>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-node sq-flow-node--accent">
                      <div class="sq-flow-node-top"><span class="sq-flow-step">08</span><span class="sq-flow-node-name">Selling Type Popup</span></div>
                      <svg class="sq-flow-wire" viewBox="0 0 160 96" fill="none" aria-hidden="true">
                        ${uiChrome}
                        <rect class="swf-modal" x="2" y="13" width="156" height="81"/>
                        <rect class="swf-field" x="56" y="28" width="48" height="7"/>
                        <rect class="swf-field" x="24" y="46" width="34" height="28"/>
                        <rect class="swf-field-accent" x="63" y="46" width="34" height="28"/>
                        <rect class="swf-field" x="102" y="46" width="34" height="28"/>
                      </svg>
                      <p class="sq-flow-meta">Tickets · Items · Donations launcher</p>
                    </div>
                  </div>
                  ${arrowSvg}
                  <div class="sq-flow-col">
                    <div class="sq-flow-fan sq-flow-fan--standalone">
                      <div class="sq-flow-sub"><strong>Event Modal</strong><span>Event Name · Description · Date Range · Tiers · Location</span></div>
                      <div class="sq-flow-sub"><strong>Generic Item Modal</strong><span>Import Items · Create New Item · Filter / Search</span></div>
                      <div class="sq-flow-sub"><strong>Donation Modal</strong><span>Campaign Name · Description · Price Tiers · Social Sharing</span></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <figcaption class="editorial-plate-cap"><span class="editorial-plate-fig">${escapeHtml(figNum)}</span><span class="editorial-plate-desc">${escapeHtml(capDesc)}</span></figcaption>
        </figure>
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
      const headingHtml = attrs.heading
        ? `<h2 class="article-h2">${escapeHtml(attrs.heading)}</h2>\n          `
        : '';
      const secClasses = ['article-section', attrs.heading ? 'article-section--headed' : '', attrs.class || ''].filter(Boolean).join(' ');
      return `<section class="${secClasses}">
      <div class="frame grid-12">
        <div class="article-prose">
          ${headingHtml}${slot.trim()}
        </div>
      </div>
    </section>`;
    },

    'article-figure'(attrs) {
      const loadingAttr = attrs.priority === 'high' ? 'fetchpriority="high"' : 'loading="lazy"';
      const img = `<img src="${escapeHtml(attrs.src)}" width="${escapeHtml(attrs.width)}" height="${escapeHtml(attrs.height)}" ${loadingAttr} decoding="async" alt="${escapeHtml(attrs.alt)}">`;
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
          <figcaption class="article-spread-cap">${descHtml}</figcaption>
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
          <p class="article-playlist-note">Curated for this article on Spotify.</p>
        </div>
      </div>
    </div>`;
    },

    'article-diagram'(attrs) {
      const diagrams = {
        'paradox-contribute': `<div class="article-diagram" data-diagram="paradox-contribute">
          <svg class="article-diagram-svg" viewBox="0 0 960 440" fill="none" role="img" aria-label="${escapeHtml(attrs.label || attrs.caption || 'Diagram comparing teams building inconsistent components in silos versus contributing once to a shared core that benefits all teams')}">
            <!-- Subtle architectural center divider -->
            <line class="diag-divider" x1="372" y1="32" x2="372" y2="408" stroke-dasharray="3 5"/>

            <!-- LEFT PANEL: SILOED (3 isolated teams building 3 visibly inconsistent versions) -->
            <g class="diag-panel diag-panel--siloed">
              <rect x="0" y="0" width="372" height="440" fill="transparent"/>
              <text class="diag-label" x="44" y="50">SILOED</text>
              <text class="diag-sublabel" x="44" y="68">3× EFFORT · INCONSISTENT</text>

              <!-- Silo 1: Slate (sharp, cramped box) -->
              <g class="diag-row diag-row--slate">
                <rect class="diag-silo-box" x="44" y="92" width="292" height="82" rx="4" stroke-dasharray="3 4"/>
                <circle class="diag-node-ring diag-stroke-slate" cx="92" cy="133" r="24"/>
                <circle class="diag-node-fill diag-fill-slate" cx="92" cy="133" r="19"/>
                <circle class="diag-avatar-head" cx="92" cy="128" r="4.8"/>
                <path class="diag-avatar-body" d="M83 141c0-4.4 4-7.2 9-7.2s9 2.8 9 7.2"/>
                <line class="diag-flow diag-flow--slate" x1="122" y1="133" x2="214" y2="133"/>
                <polyline class="diag-arrow diag-stroke-slate" points="210,128 218,133 210,138"/>
                <!-- Divergent Variant A: sharp rectangle, dense lines -->
                <rect class="diag-comp diag-comp--slate" x="230" y="109" width="84" height="48" rx="0"/>
                <line class="diag-comp-tick diag-stroke-slate" x1="240" y1="121" x2="304" y2="121"/>
                <line class="diag-comp-tick diag-stroke-slate" x1="240" y1="133" x2="288" y2="133"/>
                <line class="diag-comp-tick diag-stroke-slate" x1="240" y1="145" x2="296" y2="145"/>
              </g>

              <!-- Silo 2: Plum (over-rounded, tall/narrow box) -->
              <g class="diag-row diag-row--plum">
                <rect class="diag-silo-box" x="44" y="192" width="292" height="82" rx="4" stroke-dasharray="3 4"/>
                <circle class="diag-node-ring diag-stroke-plum" cx="92" cy="233" r="24"/>
                <circle class="diag-node-fill diag-fill-plum" cx="92" cy="233" r="19"/>
                <circle class="diag-avatar-head" cx="92" cy="228" r="4.8"/>
                <path class="diag-avatar-body" d="M83 241c0-4.4 4-7.2 9-7.2s9 2.8 9 7.2"/>
                <line class="diag-flow diag-flow--plum" x1="122" y1="233" x2="222" y2="233"/>
                <polyline class="diag-arrow diag-stroke-plum" points="218,228 226,233 218,238"/>
                <!-- Divergent Variant B: pill-rounded, centered icon + single line -->
                <rect class="diag-comp diag-comp--plum" x="238" y="205" width="68" height="56" rx="16"/>
                <circle class="diag-stroke-plum" cx="272" cy="225" r="6" stroke-width="1.4"/>
                <line class="diag-comp-tick diag-stroke-plum" x1="254" y1="244" x2="290" y2="244"/>
              </g>

              <!-- Silo 3: Rose (asymmetric split card) -->
              <g class="diag-row diag-row--rose">
                <rect class="diag-silo-box" x="44" y="292" width="292" height="82" rx="4" stroke-dasharray="3 4"/>
                <circle class="diag-node-ring diag-stroke-rose" cx="92" cy="333" r="24"/>
                <circle class="diag-node-fill diag-fill-rose" cx="92" cy="333" r="19"/>
                <circle class="diag-avatar-head" cx="92" cy="328" r="4.8"/>
                <path class="diag-avatar-body" d="M83 341c0-4.4 4-7.2 9-7.2s9 2.8 9 7.2"/>
                <line class="diag-flow diag-flow--rose" x1="122" y1="333" x2="208" y2="333"/>
                <polyline class="diag-arrow diag-stroke-rose" points="204,328 212,333 204,338"/>
                <!-- Divergent Variant C: wide flat bar with two side-by-side blocks -->
                <rect class="diag-comp diag-comp--rose" x="224" y="315" width="94" height="36" rx="6"/>
                <rect class="diag-stroke-rose" x="234" y="324" width="22" height="18" rx="2" stroke-width="1.2"/>
                <line class="diag-comp-tick diag-stroke-rose" x1="266" y1="329" x2="306" y2="329"/>
                <line class="diag-comp-tick diag-stroke-rose" x1="266" y1="338" x2="294" y2="338"/>
              </g>
            </g>

            <!-- RIGHT PANEL: CONTRIBUTE TO CORE (1 contributor -> 1 canonical component in Core -> all 3 teams benefit) -->
            <g class="diag-panel diag-panel--shared">
              <rect x="372" y="0" width="588" height="440" fill="transparent"/>
              <text class="diag-label" x="412" y="50">CONTRIBUTE TO CORE</text>
              <text class="diag-sublabel" x="412" y="68">BUILT ONCE · SHARED BY ALL</text>

              <!-- Contributor -> Shared Core path -->
              <line class="diag-flow diag-flow--plum" x1="472" y1="233" x2="542" y2="233"/>
              <polyline class="diag-arrow diag-stroke-plum" points="538,228 546,233 538,238"/>

              <!-- Shared Core -> 3 Adopting Teams (branched distribution) -->
              <path class="diag-flow diag-flow--spotify" d="M 684 233 L 724 233 L 724 133 L 782 133"/>
              <path class="diag-flow diag-flow--spotify" d="M 684 233 L 782 233"/>
              <path class="diag-flow diag-flow--spotify" d="M 684 233 L 724 233 L 724 333 L 782 333"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="778,128 786,133 778,138"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="778,228 786,233 778,238"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="778,328 786,333 778,338"/>

              <!-- Contributor Node -->
              <g class="diag-contributor">
                <circle class="diag-node-ring diag-stroke-plum" cx="442" cy="233" r="24"/>
                <circle class="diag-node-fill diag-fill-plum" cx="442" cy="233" r="19"/>
                <circle class="diag-avatar-head" cx="442" cy="228" r="4.8"/>
                <path class="diag-avatar-body" d="M433 241c0-4.4 4-7.2 9-7.2s9 2.8 9 7.2"/>
                <text class="diag-micro" x="442" y="276" text-anchor="middle">CONTRIBUTOR</text>
              </g>

              <!-- Central Shared Core (1 canonical component living inside the core system frame) -->
              <g class="diag-hub">
                <rect class="diag-core-frame diag-stroke-spotify" x="556" y="175" width="120" height="116" rx="8" stroke-dasharray="3 4"/>
                <!-- Canonical Component inside Core -->
                <rect class="diag-comp diag-comp--spotify" x="578" y="207" width="76" height="52" rx="4"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="590" y1="223" x2="642" y2="223"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="590" y1="235" x2="634" y2="235"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="590" y1="247" x2="622" y2="247"/>
                <text class="diag-micro diag-micro--core" x="616" y="310" text-anchor="middle">SHARED CORE</text>
              </g>

              <!-- Adopting Team 1 (Slate receives exact canonical component) -->
              <g class="diag-dist diag-dist--1">
                <rect class="diag-comp diag-comp--spotify" x="798" y="107" width="76" height="52" rx="4"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="123" x2="862" y2="123"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="135" x2="854" y2="135"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="147" x2="842" y2="147"/>
                <circle class="diag-badge-bg" cx="876" cy="158" r="15"/>
                <circle class="diag-fill-slate" cx="876" cy="158" r="12"/>
                <circle class="diag-avatar-head" cx="876" cy="155" r="3"/>
                <path class="diag-avatar-body" d="M871 163.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/>
              </g>

              <!-- Adopting Team 2 (Plum receives exact canonical component) -->
              <g class="diag-dist diag-dist--2">
                <rect class="diag-comp diag-comp--spotify" x="798" y="207" width="76" height="52" rx="4"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="223" x2="862" y2="223"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="235" x2="854" y2="235"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="247" x2="842" y2="247"/>
                <circle class="diag-badge-bg" cx="876" cy="258" r="15"/>
                <circle class="diag-fill-plum" cx="876" cy="258" r="12"/>
                <circle class="diag-avatar-head" cx="876" cy="255" r="3"/>
                <path class="diag-avatar-body" d="M871 263.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/>
              </g>

              <!-- Adopting Team 3 (Rose receives exact canonical component) -->
              <g class="diag-dist diag-dist--3">
                <rect class="diag-comp diag-comp--spotify" x="798" y="307" width="76" height="52" rx="4"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="323" x2="862" y2="323"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="335" x2="854" y2="335"/>
                <line class="diag-comp-tick diag-stroke-spotify" x1="810" y1="347" x2="842" y2="347"/>
                <circle class="diag-badge-bg" cx="876" cy="358" r="15"/>
                <circle class="diag-fill-rose" cx="876" cy="358" r="12"/>
                <circle class="diag-avatar-head" cx="876" cy="355" r="3"/>
                <path class="diag-avatar-body" d="M871 363.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/>
                <text class="diag-micro" x="836" y="392" text-anchor="middle">EVERYONE BENEFITS</text>
              </g>
            </g>
          </svg>
        </div>`,
        'paradox-federated': `<div class="article-diagram" data-diagram="paradox-federated">
          <svg class="article-diagram-svg" viewBox="0 -28 960 516" fill="none" role="img" aria-label="${escapeHtml(attrs.label || attrs.caption || 'Interactive centralized and federated design system team diagram')}">
            <!-- Subtle concentric architectural orbit guides -->
            <circle class="diag-orbit" cx="480" cy="230" r="118" stroke-dasharray="2 6"/>
            <circle class="diag-orbit" cx="480" cy="230" r="196" stroke-dasharray="2 6"/>

            <!-- LAYER 3: FEATURE TEAMS (4 outer clusters of 3 designers + outward arrows from ambassadors) -->
            <g class="diag-panel diag-fed-layer diag-fed-layer--teams">
              <!-- North Team -->
              <line class="diag-flow diag-flow--ink" x1="480" y1="80" x2="480" y2="56"/>
              <polyline class="diag-arrow diag-stroke-ink" points="476,60 480,53 484,60"/>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="446" cy="30" r="13"/><circle class="diag-avatar-head" cx="446" cy="27" r="3"/><path class="diag-avatar-body" d="M441 35.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="480" cy="30" r="13"/><circle class="diag-avatar-head" cx="480" cy="27" r="3"/><path class="diag-avatar-body" d="M475 35.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="514" cy="30" r="13"/><circle class="diag-avatar-head" cx="514" cy="27" r="3"/><path class="diag-avatar-body" d="M509 35.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>

              <!-- South Team -->
              <line class="diag-flow diag-flow--ink" x1="480" y1="380" x2="480" y2="404"/>
              <polyline class="diag-arrow diag-stroke-ink" points="476,400 480,407 484,400"/>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="446" cy="430" r="13"/><circle class="diag-avatar-head" cx="446" cy="427" r="3"/><path class="diag-avatar-body" d="M441 435.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="480" cy="430" r="13"/><circle class="diag-avatar-head" cx="480" cy="427" r="3"/><path class="diag-avatar-body" d="M475 435.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="514" cy="430" r="13"/><circle class="diag-avatar-head" cx="514" cy="427" r="3"/><path class="diag-avatar-body" d="M509 435.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>

              <!-- West Team -->
              <line class="diag-flow diag-flow--ink" x1="330" y1="230" x2="296" y2="230"/>
              <polyline class="diag-arrow diag-stroke-ink" points="300,226 293,230 300,234"/>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="264" cy="196" r="13"/><circle class="diag-avatar-head" cx="264" cy="193" r="3"/><path class="diag-avatar-body" d="M259 201.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="264" cy="230" r="13"/><circle class="diag-avatar-head" cx="264" cy="227" r="3"/><path class="diag-avatar-body" d="M259 235.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="264" cy="264" r="13"/><circle class="diag-avatar-head" cx="264" cy="261" r="3"/><path class="diag-avatar-body" d="M259 269.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>

              <!-- East Team -->
              <line class="diag-flow diag-flow--ink" x1="630" y1="230" x2="664" y2="230"/>
              <polyline class="diag-arrow diag-stroke-ink" points="660,226 667,230 660,234"/>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="696" cy="196" r="13"/><circle class="diag-avatar-head" cx="696" cy="193" r="3"/><path class="diag-avatar-body" d="M691 201.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="696" cy="230" r="13"/><circle class="diag-avatar-head" cx="696" cy="227" r="3"/><path class="diag-avatar-body" d="M691 235.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
              <g class="diag-team-dot"><circle class="diag-fill-ink" cx="696" cy="264" r="13"/><circle class="diag-avatar-head" cx="696" cy="261" r="3"/><path class="diag-avatar-body" d="M691 269.5c0-2.6 2.2-4.2 5-4.2s5 1.6 5 4.2"/></g>
            </g>

            <!-- LAYER 2: SYSTEM AMBASSADORS (4 half-system / half-team split circles + bidirectional arrows) -->
            <g class="diag-panel diag-fed-layer diag-fed-layer--ambassadors" data-panel="ambassadors">
              <!-- Bidirectional connectors: North -->
              <line class="diag-flow diag-flow--spotify" x1="487" y1="192" x2="487" y2="148"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="483,152 487,146 491,152"/>
              <line class="diag-flow diag-flow--ink" x1="473" y1="148" x2="473" y2="192"/>
              <polyline class="diag-arrow diag-stroke-ink" points="469,188 473,194 477,188"/>

              <!-- Bidirectional connectors: South -->
              <line class="diag-flow diag-flow--spotify" x1="473" y1="268" x2="473" y2="312"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="469,308 473,314 477,308"/>
              <line class="diag-flow diag-flow--ink" x1="487" y1="312" x2="487" y2="268"/>
              <polyline class="diag-arrow diag-stroke-ink" points="483,272 487,266 491,272"/>

              <!-- Bidirectional connectors: West -->
              <line class="diag-flow diag-flow--spotify" x1="442" y1="223" x2="398" y2="223"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="402,219 396,223 402,227"/>
              <line class="diag-flow diag-flow--ink" x1="398" y1="237" x2="442" y2="237"/>
              <polyline class="diag-arrow diag-stroke-ink" points="438,233 444,237 438,241"/>

              <!-- Bidirectional connectors: East -->
              <line class="diag-flow diag-flow--spotify" x1="518" y1="237" x2="562" y2="237"/>
              <polyline class="diag-arrow diag-stroke-spotify" points="558,233 564,237 558,241"/>
              <line class="diag-flow diag-flow--ink" x1="562" y1="223" x2="518" y2="223"/>
              <polyline class="diag-arrow diag-stroke-ink" points="522,219 516,223 522,227"/>

              <!-- North Ambassador (Left Ink / Right Green) -->
              <g class="diag-ambassador">
                <circle class="diag-node-ring diag-stroke-spotify" cx="480" cy="112" r="30"/>
                <path class="diag-fill-ink" d="M 480 86 A 26 26 0 0 0 480 138 Z"/>
                <path class="diag-fill-spotify" d="M 480 86 A 26 26 0 0 1 480 138 Z"/>
                <circle class="diag-avatar-head" cx="480" cy="106" r="6"/>
                <path class="diag-avatar-body" d="M469 122c0-5.5 4.9-9 11-9s11 3.5 11 9"/>
              </g>

              <!-- South Ambassador (Left Green / Right Ink) -->
              <g class="diag-ambassador">
                <circle class="diag-node-ring diag-stroke-spotify" cx="480" cy="348" r="30"/>
                <path class="diag-fill-spotify" d="M 480 322 A 26 26 0 0 0 480 374 Z"/>
                <path class="diag-fill-ink" d="M 480 322 A 26 26 0 0 1 480 374 Z"/>
                <circle class="diag-avatar-head" cx="480" cy="342" r="6"/>
                <path class="diag-avatar-body" d="M469 358c0-5.5 4.9-9 11-9s11 3.5 11 9"/>
              </g>

              <!-- West Ambassador (Top Green / Bottom Ink) -->
              <g class="diag-ambassador">
                <circle class="diag-node-ring diag-stroke-spotify" cx="362" cy="230" r="30"/>
                <path class="diag-fill-spotify" d="M 336 230 A 26 26 0 0 1 388 230 Z"/>
                <path class="diag-fill-ink" d="M 336 230 A 26 26 0 0 0 388 230 Z"/>
                <circle class="diag-avatar-head" cx="362" cy="224" r="6"/>
                <path class="diag-avatar-body" d="M351 240c0-5.5 4.9-9 11-9s11 3.5 11 9"/>
              </g>

              <!-- East Ambassador (Top Ink / Bottom Green) -->
              <g class="diag-ambassador">
                <circle class="diag-node-ring diag-stroke-spotify" cx="598" cy="230" r="30"/>
                <path class="diag-fill-ink" d="M 572 230 A 26 26 0 0 1 624 230 Z"/>
                <path class="diag-fill-spotify" d="M 572 230 A 26 26 0 0 0 624 230 Z"/>
                <circle class="diag-avatar-head" cx="598" cy="224" r="6"/>
                <path class="diag-avatar-body" d="M587 240c0-5.5 4.9-9 11-9s11 3.5 11 9"/>
              </g>
            </g>

            <!-- LAYER 1: CENTRAL SYSTEM TEAM HUB -->
            <g class="diag-panel diag-fed-layer diag-fed-layer--hub" data-panel="hub">
              <circle class="diag-hub-halo diag-stroke-spotify" cx="480" cy="230" r="42" stroke-dasharray="3 4"/>
              <circle class="diag-node-ring diag-stroke-spotify" cx="480" cy="230" r="34"/>
              <circle class="diag-node-fill diag-fill-spotify" cx="480" cy="230" r="28"/>
              <circle class="diag-avatar-head diag-avatar-head--hub" cx="480" cy="223" r="5.4"/>
              <path class="diag-avatar-body diag-avatar-body--hub" d="M471 238c0-4.6 4-7.5 9-7.5s9 2.9 9 7.5"/>
              <circle class="diag-avatar-head diag-avatar-head--hub" cx="466.5" cy="226" r="3.8"/>
              <path class="diag-avatar-body diag-avatar-body--hub" d="M460.5 237c0-3 2.5-5 6-5"/>
              <circle class="diag-avatar-head diag-avatar-head--hub" cx="493.5" cy="226" r="3.8"/>
              <path class="diag-avatar-body diag-avatar-body--hub" d="M499.5 237c0-3-2.5-5-6-5"/>
            </g>

            <!-- Quiet Corner Legend -->
            <g class="diag-legend" aria-hidden="true">
              <circle class="diag-fill-spotify" cx="48" cy="402" r="5"/>
              <text class="diag-legend-text" x="62" y="406">CENTRAL SYSTEM</text>
              <circle class="diag-fill-ink" cx="48" cy="426" r="5"/>
              <text class="diag-legend-text" x="62" y="430">FEATURE TEAMS</text>
            </g>
          </svg>
        </div>`,
      };

      const body = diagrams[attrs.name];
      if (!body) throw new Error(`Unknown <ui-article-diagram name="${attrs.name}">`);

      const capText = attrs.caption || '';
      const descHtml = capText ? `<span class="editorial-plate-desc">${escapeHtml(capText)}</span>` : '';

      return `<div class="article-figure-band">
      <div class="frame">
        <figure class="article-spread-figure grid-12">
          <div class="article-spread-media article-spread-media--diagram">${body}</div>
          <figcaption class="article-spread-cap">${descHtml}</figcaption>
        </figure>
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
  return [
    'User-agent: *',
    'Allow: /',
    '',
    '# Keep plain-text LLM dumps open to AI crawlers without tripping Googlebot duplicate warnings',
    'User-agent: Googlebot',
    'Allow: /',
    'Disallow: /llms.txt',
    'Disallow: /llms-full.txt',
    '',
    `Sitemap: ${siteData.site.domain}/sitemap.xml`,
    `# LLM-readable site index: ${siteData.site.domain}/llms.txt`,
    '',
  ].join('\n');
}

function htmlToMarkdownText(html) {
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  let body = mainMatch ? mainMatch[1] : html;

  // Strip non-content elements (SVG graphics, scripts, styles, next-case-study banner, UI chrome)
  body = body
    .replace(/<section\b[^>]*class="next-section"[^>]*>[\s\S]*?<\/section>/gi, '')
    .replace(/<div class="poster-mobile-stage"[\s\S]*?<\/div>/gi, '')
    .replace(/<div class="hover-plate"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/gi, '')
    .replace(/<a class="scroll-toast"[\s\S]*?<\/a>/gi, '')
    .replace(/<span class="editorial-scroll-cue">[\s\S]*?<\/span>/gi, '')
    .replace(/<template\b[\s\S]*?<\/template>/gi, '')
    .replace(/<span class="arch-i"><span class="arch-i-stem">i<\/span><span class="arch-tittle"[\s\S]*?<\/span><\/span>/gi, 'i')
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
    lines.push(`- [${p.label}](${domain}${p.href}): ${desc} (${p.role}, ${p.years} | ${p.scope})`);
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
    `# ${site.name} | Complete Portfolio Text`,
    '',
    `> ${site.defaultDescription}`,
    '',
    `Canonical index: ${domain}/llms.txt`,
  ];

  for (const [key, meta] of Object.entries(pages)) {
    if (meta.noindex) continue;
    const html = compiledPages[key];
    if (!html) continue;
    const cleanHtml = html.replace(/<p class="about-role-mobile-summary">[\s\S]*?<\/p>/g, '');
    const text = htmlToMarkdownText(cleanHtml);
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

function validateOutput(html, fileName, validRoutes, cssHash, jsHash, compiledCss = '') {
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
      if (target === '/styles/main.css') continue; // compiled in-memory and written to dist/styles/main.css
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

  // Guardrail: any inline element (<a>, <em>, <span>) that splits a single word with inner <span>/<i> tags
  // MUST have a CSS class declaring `white-space: nowrap` so narrow viewports never break the word mid-letter.
  if (compiledCss) {
    const nowrapClasses = new Set();
    for (const m of compiledCss.matchAll(/([^{}]+)\{([^{}]*white-space\s*:\s*nowrap[^{}]*)\}/gi)) {
      for (const cls of m[1].matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
        nowrapClasses.add(cls[1]);
      }
    }
    const strippedTemplate = html.replace(/<template\b[\s\S]*?<\/template>/gi, '');
    for (const m of strippedTemplate.matchAll(/<(a|em|span)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
      const attrs = m[2];
      const inner = m[3];
      // Detect letters immediately flanking an inner inline element (e.g. arch<span class="arch-i">...</span>tecture)
      if (!/[a-zA-Z]<(?:span|i)\b[\s\S]*?<\/(?:span|i)>[a-zA-Z]/.test(inner)) continue;
      const clsAttr = attrs.match(/\bclass="([^"]+)"/)?.[1] || '';
      const classes = clsAttr.split(/\s+/).filter(Boolean);
      const hasInlineNowrap = /style="[^"]*white-space\s*:\s*nowrap/i.test(attrs);
      const hasClassNowrap = classes.some((c) => nowrapClasses.has(c));
      // Also check if an immediate parent <a> wrapping this <em> already has a nowrap class
      const matchStart = m.index || 0;
      const before = strippedTemplate.slice(Math.max(0, matchStart - 220), matchStart);
      const parentA = before.match(/<a\b([^>]*)>(?![\s\S]*<\/a>)\s*$/i);
      const parentClasses = parentA ? (parentA[1].match(/\bclass="([^"]+)"/)?.[1] || '').split(/\s+/).filter(Boolean) : [];
      const parentHasNowrap = parentClasses.some((c) => nowrapClasses.has(c));
      if (!hasInlineNowrap && !hasClassNowrap && !parentHasNowrap) {
        const plainWord = inner.replace(/<[^>]+>/g, '').trim();
        errors.push(`${fileName}: decorated word "${plainWord}" splits letters with inner <span>/<i> tags without white-space: nowrap in CSS (prevents mid-word line breaks on mobile)`);
      }
    }
  }

  // Guardrail: every mobile horizontal snap rail MUST declare data-carousel="rail" so accessible
  // chevron controls & spatial coupling are guaranteed on every page (skip .mobile-single-media).
  const carouselClassRe = /\b(?:approach-cols|poster-list|media-grid--2|media-grid--3|editorial-index-grid--4|editorial-principles-grid)\b/;
  for (const m of html.replace(/<template\b[\s\S]*?<\/template>/gi, '').matchAll(/<(div|ol|ul)\b([^>]*)>/gi)) {
    const attrs = m[2];
    const cls = attrs.match(/\bclass="([^"]+)"/)?.[1] || '';
    if (!carouselClassRe.test(cls)) continue;
    if (/\bmobile-single-media\b/.test(cls)) continue;
    if (!/\bdata-carousel="rail"/.test(attrs)) {
      errors.push(`${fileName}: mobile horizontal scroll rail <${m[1]} class="${cls}"> is missing data-carousel="rail" (use <ui-media-grid>/<ui-index-grid> or declare data-carousel="rail")`);
    }
  }

  // Guardrail: editorial illustration hover animations must play once and settle (never use `infinite` looping on hover).
  if (compiledCss && fileName === 'index.html') {
    for (const m of compiledCss.matchAll(/([^{}]*(?:approach-row|publication-card|about-spine-item|next-card|case-mono-right|editorial-index-item):hover[^{}]*)\{([^{}]*)\}/gi)) {
      if (/\banimation(?:-iteration-count)?\s*:[^;]*\binfinite\b/i.test(m[2])) {
        errors.push(`styles/main.css: editorial hover rule "${m[1].trim()}" uses infinite animation (hover illustrations must play once and settle with "1 forwards")`);
      }
    }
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

  // Strip template-generated chrome (attribution note, rail numbers, figure numbers, quote marks, playlist chrome, inline diagrams) so only the author's verbatim copy is hashed
  body = body
    .replace(/<aside\b[^>]*class="[^"]*\barticle-hero-meta\b[^"]*"[^>]*>[\s\S]*?<\/aside>/gi, '')
    .replace(/<p\b[^>]*class="[^"]*\barticle-note\b[^"]*"[^>]*>[\s\S]*?<\/p>/gi, '')
    .replace(/<p\b[^>]*class="[^"]*\barticle-section-num\b[^"]*"[^>]*>[\s\S]*?<\/p>/gi, '')
    .replace(/<span\b[^>]*class="[^"]*\beditorial-plate-fig\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
    .replace(/<span\b[^>]*class="[^"]*\barticle-quote-mark\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
    .replace(/<div\b[^>]*class="[^"]*\barticle-diagram-bar\b[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '')
    .replace(/<div\b[^>]*class="[^"]*\barticle-playlist-band\b[^"]*"[^>]*>[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/gi, '')
    .replace(/<template\b[\s\S]*?<\/template>/gi, '')
    .replace(/<span class="arch-i"><span class="arch-i-stem">i<\/span><span class="arch-tittle"[\s\S]*?<\/span><\/span>/gi, 'i')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, '')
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

function validateNoEmDashes(siteData, compiledPages) {
  const { articles = [] } = siteData;
  const verbatimSlugs = new Set(
    articles.filter((a) => a.externalHref || a.originalSource).map((a) => a.slug)
  );
  const errors = [];

  const siteJsonRaw = read('src/data/site.json');
  if (/—|&mdash;/i.test(siteJsonRaw)) {
    const lines = siteJsonRaw.split('\n');
    lines.forEach((line, idx) => {
      if (/—|&mdash;/i.test(line)) {
        errors.push(`src/data/site.json:${idx + 1}: em-dash found ("${line.trim().slice(0, 90)}")`);
      }
    });
  }

  for (const [key, html] of Object.entries(compiledPages)) {
    let checkHtml = html.replace(/<!--[\s\S]*?-->/g, '');
    if (verbatimSlugs.has(key)) {
      // Exempt verbatim syndicated article prose (locked by verbatimSha256)
      checkHtml = checkHtml.replace(/<article\b[^>]*class="[^"]*\barticle-body\b[^"]*"[^>]*>[\s\S]*?<\/article>/gi, '');
    }
    if (/—|&mdash;/i.test(checkHtml)) {
      const m = checkHtml.match(/.{0,40}(?:—|&mdash;).{0,40}/i);
      errors.push(`${key}.html: em-dash found ("${(m?.[0] || '').trim()}")`);
    }
  }

  if (errors.length > 0) {
    throw new Error(`Em-dash lint failed (use commas, periods, colons, or en-dashes for ranges instead of em-dashes):\n- ${errors.join('\n- ')}`);
  }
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

// ---------------------------------------------------------------------------
// 4b. Deterministic Mobile Enhancers & Grammar Linter (Single Source of Truth)
// ---------------------------------------------------------------------------
const MOBILE_TRAILING_TAIL_RE = /,\s+(?:art directing|whether|including|usually while|especially|which\b|while\b).*$/i;
const MOBILE_LEADERSHIP_RE = /\b(?:system|systems|lead|leader|leadership|architecture|infrastructure|platform|organization|standards|guidelines|strategy|scale|structural|encore|hawkins|formalize|conviction|craft)\b/gi;
const MOBILE_ORPHAN_OPENER_RE = /^(?:That|This|It)\s+(?:proved|meant|became|created|pushed|was|were)\b/i;
const MOBILE_DANGLING_END_RE = /\b(?:and|or|but|so|the|a|an|to|of|for|with|in|on|at|by|from|into|across|about)\s*[.!?]$/i;
const MOBILE_FINITE_VERB_RE = /\b(?:led|shipped|designed|built|shaped|trained|taught|pushed|meant|began|created|defined|pioneered|united|helped|proved|gave|was|were|is|are|have|has|had|felt|lived|worked|became|shares|pulls|gives|keeps|makes|make|stays|stay|adapts|shifts|moves|stops|brings|holds|carries|works|work|runs|sets|flows|checks|leaves)\b/i;

function stripSafeTrailingTail(sentence) {
  let s = sentence.replace(/\s+/g, ' ').trim();
  if (s.length > 210) {
    const trimmed = s.replace(MOBILE_TRAILING_TAIL_RE, '.');
    if (trimmed.length >= 90) s = trimmed;
  }
  if (s.length > 260 && s.includes(':')) {
    const beforeColon = s.split(':')[0].trim();
    if (beforeColon.length >= 80 && MOBILE_FINITE_VERB_RE.test(beforeColon)) {
      s = beforeColon.replace(/[,;:\s]+$/, '') + '.';
    }
  }
  return s;
}

function lintCondensedSentence(text) {
  const issues = [];
  if (text.length < 95) issues.push('too-short');
  if (text.length > 290) issues.push('too-long');
  if (MOBILE_ORPHAN_OPENER_RE.test(text)) issues.push('orphan-anaphora');
  if (MOBILE_DANGLING_END_RE.test(text)) issues.push('dangling-end');
  if (!MOBILE_FINITE_VERB_RE.test(text)) issues.push('missing-verb');
  if (!/[.!?]$/.test(text)) issues.push('missing-terminal-punct');
  return issues;
}

function decodeBasicEntities(str) {
  return str
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, "'")
    .replace(/&lsquo;/g, "'")
    .replace(/&ldquo;/g, '"')
    .replace(/&rdquo;/g, '"')
    .replace(/&quot;/g, '"')
    .replace(/&ndash;/g, '–')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function condenseNarrativeParagraphs(paraTexts) {
  const candidates = [];
  paraTexts.forEach((pText, pIdx) => {
    const sentences = (pText.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]+/g) || [])
      .map((s) => s.trim());
    for (const raw of sentences) {
      const clean = stripSafeTrailingTail(raw);
      const issues = lintCondensedSentence(clean);
      const leadershipHits = (clean.match(MOBILE_LEADERSHIP_RE) || []).length;
      const sweetSpotDelta = Math.abs(195 - clean.length);
      const score = (issues.length === 0 ? 1000 : 0)
        - (issues.length * 250)
        + (leadershipHits * 85)
        + (pIdx > 0 ? 35 : 0)
        - (raw.length < 65 ? 160 : 0)
        - (MOBILE_ORPHAN_OPENER_RE.test(raw) ? 300 : 0)
        - (sweetSpotDelta * 0.4);
      candidates.push({ text: clean, issues, score });
    }
  });
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || { text: '', issues: ['empty'], score: -999 };
}

function injectMobileEnhancements(html, pageKey) {
  let out = html;

  if (pageKey === 'index') {
    // Clone desktop hover-plate geometric glyphs into each poster-row for mobile Visual Posters
    const glyphsByBrand = {};
    for (const m of out.matchAll(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/g)) {
      const attrs = m[1];
      if (!/\bclass="[^"]*\bhover-plate-glyph\b/.test(attrs)) continue;
      const brand = attrs.match(/\bdata-brand="([^"]+)"/)?.[1];
      if (!brand) continue;
      const cleanAttrs = attrs
        .replace(/\bhidden\b/g, '')
        .replace(/\bhover-plate-glyph\b/, 'poster-mobile-glyph')
        .replace(/\s+/g, ' ')
        .trim();
      glyphsByBrand[brand] = `<svg ${cleanAttrs}>${m[2]}</svg>`;
    }

    out = out.replace(
      /(<(?:a|div)\b([^>]*)>\s*<div class="frame grid-12">)/g,
      (full, openTag, attrs) => {
        if (!/\bclass="[^"]*\bposter-row\b/.test(attrs)) return full;
        const brand = attrs.match(/\bdata-brand="([^"]+)"/)?.[1];
        const plateLabel = attrs.match(/\bdata-plate-label="([^"]+)"/)?.[1];
        const svg = brand && glyphsByBrand[brand];
        if (!svg || !plateLabel) return full;
        return `${openTag}\n              <div class="poster-mobile-stage" aria-hidden="true">${svg}<span class="poster-mobile-fig">${plateLabel}</span></div>`;
      }
    );

    // Deterministically condense & grammar-lint Architecture modal copy for mobile viewports
    const csLintErrors = [];
    let csCopyIdx = 0;
    out = out.replace(
      /<p class="(cs-lead|cs-chap-copy)">([\s\S]*?)<\/p>/g,
      (full, cls, inner) => {
        csCopyIdx += 1;
        const plain = decodeBasicEntities(inner.replace(/<[^>]+>/g, ''));
        const result = condenseNarrativeParagraphs([plain]);
        if (result.issues.length > 0) {
          csLintErrors.push(`Architecture copy #${csCopyIdx} mobile summary failed grammar lint (${result.issues.join(', ')}): "${result.text}"`);
        }
        return `<p class="${cls} cs-copy-desktop">${inner}</p>\n              <p class="${cls} cs-mobile-summary">${escapeHtml(result.text)}</p>`;
      }
    );
    if (csLintErrors.length > 0) {
      throw new Error(`Mobile copy grammar lint failed:\n- ${csLintErrors.join('\n- ')}`);
    }
  }

  if (pageKey === 'about') {
    // 1. Generate & grammar-lint deterministic condensed mobile summaries from desktop prose
    const lintErrors = [];
    let chapterIdx = 0;
    out = out.replace(
      /(<div class="about-role-narrative">)([\s\S]*?)(<\/div>)/g,
      (full, open, inner, close) => {
        chapterIdx += 1;
        const paraTexts = [...inner.matchAll(/<p>([\s\S]*?)<\/p>/g)]
          .map((m) => decodeBasicEntities(m[1].replace(/<[^>]+>/g, '')));
        if (!paraTexts.length) return full;

        const result = condenseNarrativeParagraphs(paraTexts);
        if (result.issues.length > 0) {
          lintErrors.push(`About chapter #${chapterIdx} mobile summary failed grammar lint (${result.issues.join(', ')}): "${result.text}"`);
        }
        const taggedInner = inner.replace(/<p>/g, '<p class="about-role-desktop-p">');
        return `${open}\n                <p class="about-role-mobile-summary">${escapeHtml(result.text)}</p>${taggedInner}${close}`;
      }
    );
    if (lintErrors.length > 0) {
      throw new Error(`Mobile copy grammar lint failed:\n- ${lintErrors.join('\n- ')}`);
    }
  }

  return out;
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

  // Recursively ensure every template in src/pages/ (including work/ and writing/) is registered in site.json
  const walkHtml = (dir, base = dir) => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walkHtml(full, base));
      else if (entry.name.endsWith('.html')) out.push(path.relative(base, full).split(path.sep).join('/'));
    }
    return out;
  };
  const registeredOutputs = new Set(Object.values(siteData.pages).map((p) => p.output));
  for (const rel of walkHtml(path.join(SRC, 'pages'))) {
    if (!registeredOutputs.has(rel)) {
      throw new Error(`Unregistered template src/pages/${rel} (add an entry with output "${rel}" to src/data/site.json or remove the file)`);
    }
  }

  // Render and validate every page in memory before writing any output (atomic build)
  const pageEntries = Object.entries(siteData.pages);
  const compiledPages = {};
  const pendingWrites = [['styles/main.css', compiledCss]];
  const allPageErrors = [];
  const activeOutputs = new Set(pageEntries.map(([, m]) => m.output));
  const seenLegacyPaths = new Set();

  for (const [key, meta] of pageEntries) {
    const srcRel = `src/pages/${meta.output}`;
    const srcHtml = read(srcRel);
    const declaredPage = srcHtml.match(/<ui-layout\b[^>]*\bpage="([^"]+)"/)?.[1];
    if (declaredPage !== key) {
      allPageErrors.push(`${srcRel}: <ui-layout page="${declaredPage}"> does not match page key "${key}"`);
    }
    const rendered = renderTemplate(srcHtml, registry);
    // Strip whole-line internal template comments while keeping the top generated banner and inline spacing
    const strippedHtml = rendered.replace(/^[ \t]*<!--(?! GENERATED BY build\.mjs)[\s\S]*?-->[ \t]*\r?\n/gm, '');
    const compiledHtml = injectMobileEnhancements(strippedHtml, key);
    try {
      validateOutput(compiledHtml, meta.output, validRoutes, cssHash, jsHash, compiledCss);
    } catch (err) {
      allPageErrors.push(err.message);
    }
    pendingWrites.push([meta.output, compiledHtml]);
    compiledPages[key] = compiledHtml;

    const legacyPaths = Array.isArray(meta.legacyFrom)
      ? meta.legacyFrom
      : meta.legacyFrom
        ? [meta.legacyFrom]
        : [];

    for (const legacyPath of legacyPaths) {
      if (activeOutputs.has(legacyPath)) {
        allPageErrors.push(
          `SEO redirect conflict in site.json: legacyFrom "${legacyPath}" collides with an active page output.`
        );
        continue;
      }
      if (seenLegacyPaths.has(legacyPath)) {
        allPageErrors.push(
          `SEO redirect conflict in site.json: duplicate legacyFrom "${legacyPath}".`
        );
        continue;
      }
      seenLegacyPaths.add(legacyPath);

      const targetUrl = meta.url;
      const canonicalUrl = `${siteData.site.domain}${targetUrl}`;
      // Static-host permanent redirect: canonical + instant meta refresh + JS replace, WITHOUT noindex
      // (Google warns against mixing noindex with rel="canonical" or redirects).
      const redirectHtml = `<!DOCTYPE html>
<!-- GENERATED BY build.mjs - DO NOT EDIT DIRECTLY -->
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta http-equiv="refresh" content="0; url=${escapeHtml(canonicalUrl)}">
  <script>window.location.replace(${JSON.stringify(targetUrl)} + window.location.search + window.location.hash);</script>
  <title>Redirecting to ${escapeHtml(meta.title)}</title>
</head>
<body>
  <p>Redirecting to <a href="${escapeHtml(canonicalUrl)}">${escapeHtml(meta.title)}</a>…</p>
</body>
</html>
`;
      if (/<meta[^>]+name="robots"[^>]+noindex/i.test(redirectHtml)) {
        allPageErrors.push(`SEO redirect error on ${legacyPath}: redirect stubs must not emit noindex.`);
      }
      pendingWrites.push([legacyPath, redirectHtml]);
    }
  }

  if (allPageErrors.length > 0) {
    throw new Error(allPageErrors.join('\n\n'));
  }

  validateVerbatimArticles(siteData, compiledPages);
  validateNoEmDashes(siteData, compiledPages);

  pendingWrites.push(['sitemap.xml', buildSitemap(siteData)]);
  pendingWrites.push(['robots.txt', buildRobots(siteData)]);
  pendingWrites.push(['llms.txt', buildLlmsTxt(siteData)]);
  pendingWrites.push(['llms-full.txt', buildLlmsFullTxt(siteData, compiledPages)]);

  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  for (const staticAsset of ['CNAME', 'scripts', 'media']) {
    const srcPath = path.join(ROOT, staticAsset);
    if (fs.existsSync(srcPath)) {
      fs.cpSync(srcPath, path.join(DIST, staticAsset), { recursive: true });
    }
  }

  for (const [relPath, content] of pendingWrites) {
    write(relPath, content);
  }

  console.log(
    `Built dist/ — styles/main.css (v=${cssHash}), ${pageEntries.length} HTML pages, ${seenLegacyPaths.size} legacy redirects, sitemap.xml, robots.txt, llms.txt, and llms-full.txt.`
  );
}

main();
