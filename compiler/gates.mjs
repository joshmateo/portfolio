import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ROOT, SRC, PUBLIC, read, escapeHtml } from './utils.mjs';
import { validateCssCustomProperties, stripCommentsAndStrings, isInsideUnmanagedBlock } from './tokens.mjs';

const OPAL_PKG_DIR = path.dirname(fileURLToPath(import.meta.resolve('@joshmateo/opal/package.json')));

function validateLabCss(rawCss, fileLabel = 'lab.css', knownTokens = null) {
  const errors = [];
  if (!rawCss || !rawCss.trim()) return;

  // Strip comments and quoted strings in one pass before syntax checks
  const cleaned = rawCss.replace(
    /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,
    (m) => (m.startsWith('/*') ? '' : '""')
  );

  let braceDepth = 0;
  let parenDepth = 0;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '{') braceDepth++;
    else if (ch === '}') {
      braceDepth--;
      if (braceDepth < 0) {
        errors.push(`${fileLabel}: unmatched closing "}"`);
        break;
      }
    } else if (ch === '(') parenDepth++;
    else if (ch === ')') {
      parenDepth--;
      if (parenDepth < 0) {
        errors.push(`${fileLabel}: unmatched closing ")"`);
        break;
      }
    }
  }
  if (braceDepth > 0) errors.push(`${fileLabel}: ${braceDepth} unclosed "{"`);
  if (parenDepth > 0) errors.push(`${fileLabel}: ${parenDepth} unclosed "("`);

  // Labs are exempt from token-purity (literal colors allowed) and infinite-hover bans,
  // but any CSS animation MUST still honor prefers-reduced-motion: reduce.
  const usesAnimation = /@keyframes\b|\banimation(?:-name)?\s*:/i.test(cleaned);
  if (usesAnimation && !/@media[^{]*prefers-reduced-motion\s*:\s*reduce/i.test(cleaned)) {
    errors.push(`${fileLabel}: defines CSS animations without a @media (prefers-reduced-motion: reduce) override`);
  }

  if (knownTokens) {
    try {
      validateCssCustomProperties(rawCss, fileLabel, knownTokens);
    } catch (err) {
      errors.push(...err.message.replace(/^Undefined CSS custom property lint failed:\n- /, '').split('\n- '));
    }
  }

  if (errors.length > 0) {
    throw new Error(`Lab CSS validation failed:\n- ${errors.join('\n- ')}`);
  }
}

function extractNowrapClasses(compiledCss) {
  const nowrapClasses = new Set();
  if (!compiledCss) return nowrapClasses;
  const lower = compiledCss.toLowerCase();
  let pos = 0;

  while ((pos = lower.indexOf('white-space', pos)) !== -1) {
    let i = pos + 11;
    while (i < lower.length && (lower[i] === ' ' || lower[i] === '\t' || lower[i] === '\n')) i++;
    if (lower[i] === ':') {
      i++;
      while (i < lower.length && (lower[i] === ' ' || lower[i] === '\t' || lower[i] === '\n')) i++;
      if (lower.startsWith('nowrap', i)) {
        // Walk back to enclosing '{' (without crossing '}')
        let openBrace = pos - 1;
        while (openBrace >= 0 && compiledCss[openBrace] !== '{' && compiledCss[openBrace] !== '}') {
          openBrace--;
        }
        if (openBrace >= 0 && compiledCss[openBrace] === '{') {
          let selStart = openBrace - 1;
          while (selStart >= 0 && compiledCss[selStart] !== '}' && compiledCss[selStart] !== '{' && compiledCss[selStart] !== ';') {
            selStart--;
          }
          const selector = compiledCss.slice(selStart + 1, openBrace);
          for (const cls of selector.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
            nowrapClasses.add(cls[1]);
          }
        }
      }
    }
    pos += 11;
  }
  return nowrapClasses;
}

// Root-level custom scrollbar styling flickers in macOS Chrome (fix a420f76).
// Scoped rail scrollbars (e.g. .media-grid--2) stay allowed.
function findRootScrollbarRules(css) {
  const hits = [];
  const cleaned = (css || '').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of cleaned.matchAll(/([^{}@][^{}]*)\{([^{}]*)\}/g)) {
    const selectors = m[1].split(',').map((s) => s.trim());
    const rootSel = selectors.some((s) => /^(?:html|body|:root)(?:::-webkit-scrollbar[\w-]*)?$/i.test(s));
    const hasProp = /(?:^|[;\s])scrollbar-(?:width|color|gutter)\s*:/i.test(m[2]);
    const webkitRoot = selectors.some((s) => /^(?:html|body|:root)?\s*::-webkit-scrollbar/i.test(s));
    if ((rootSel && hasProp) || webkitRoot) hits.push(selectors.join(', '));
  }
  return hits;
}

// Lab pages must modulepreload the router/lab modules they load (fix 80453d3),
// otherwise the canvas flashes empty on first paint.
function findMissingLabPreloads(html) {
  const missing = [];
  for (const m of html.matchAll(/<script\b[^>]*type="module"[^>]*src="([^"]+)"[^>]*data-lab-(?:router|js)[^>]*>/g)) {
    const src = m[1];
    const esc = src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (!new RegExp(`<link\\b[^>]*rel="modulepreload"[^>]*href="${esc}"`).test(html)) missing.push(src);
  }
  return missing;
}

// Pages using Opal primitives must emit a content-hashed <script type="importmap">
// before any <link rel="modulepreload"> or <script type="module">, plus a matching
// hashed <link rel="modulepreload"> for each primitive present on the page.
function findOpalPreloadIssues(html, opalHashes = null) {
  const issues = [];
  const importMapMatch = html.match(/<script\b[^>]*type="importmap"[^>]*>([\s\S]*?)<\/script>/i);
  if (!opalHashes && !importMapMatch) return issues;

  const knownNames = opalHashes
    ? Object.keys(opalHashes).sort()
    : fs.existsSync(path.join(ROOT, 'opal', 'primitives'))
      ? fs.readdirSync(path.join(ROOT, 'opal', 'primitives'), { withFileTypes: true })
        .filter((e) => e.isDirectory() && fs.existsSync(path.join(ROOT, 'opal', 'primitives', e.name, `${e.name}.js`)))
        .map((e) => e.name)
        .sort()
      : [];

  if (!knownNames.length) return issues;

  if (!importMapMatch) {
    issues.push('missing <script type="importmap"> for /scripts/opal/*.js cache-busting');
    return issues;
  }

  const mapIdx = importMapMatch.index;
  const firstPreload = html.search(/<link\b[^>]*rel="modulepreload"/i);
  const firstModule = html.search(/<script\b[^>]*type="module"/i);
  if (firstPreload !== -1 && mapIdx > firstPreload) {
    issues.push('<script type="importmap"> must appear before every <link rel="modulepreload">');
  }
  if (firstModule !== -1 && mapIdx > firstModule) {
    issues.push('<script type="importmap"> must appear before every <script type="module">');
  }

  let imports = {};
  try {
    const parsed = JSON.parse(importMapMatch[1]);
    imports = (parsed && typeof parsed.imports === 'object' && parsed.imports) || {};
  } catch {
    issues.push('invalid JSON inside <script type="importmap">');
    return issues;
  }

  for (const name of knownNames) {
    const key = `/scripts/opal/${name}.js`;
    const mapped = imports[key];
    const expected = opalHashes?.[name] ? `${key}?v=${opalHashes[name]}` : null;
    if (!mapped || (expected ? mapped !== expected : !new RegExp(`^${key.replace(/\./g, '\\.')}\\?v=[a-f0-9]+$`).test(mapped))) {
      issues.push(`importmap missing hashed entry for ${key}${expected ? ` (expected ${expected})` : ''}`);
    }
  }

  const bodyHtml = html.replace(/<head\b[\s\S]*?<\/head>/i, '');
  const used = knownNames.filter((name) => (
    name === 'carousel-rail'
      ? /\bdata-carousel="rail"/.test(bodyHtml)
      : new RegExp(`\\bdata-opal="${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(bodyHtml)
  ));

  for (const name of used) {
    const href = imports[`/scripts/opal/${name}.js`] || `/scripts/opal/${name}.js`;
    const esc = href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (!new RegExp(`<link\\b[^>]*rel="modulepreload"[^>]*href="${esc}"`).test(html)) {
      issues.push(`missing <link rel="modulepreload" href="${href}"> for active opal primitive "${name}"`);
    }
  }

  return issues;
}

function validateOutput(html, fileName, validRoutes, cssHash, requiredScripts, compiledCss = '', opts = {}) {
  const errors = [];
  const isLab = Boolean(opts.isLab);
  const expectedStyles = Array.isArray(cssHash)
    ? cssHash
    : cssHash
      ? [`/styles/main.css?v=${cssHash}`]
      : [];
  const compiledStyleTargets = new Set([
    '/styles/main.css',
    ...expectedStyles.map((s) => s.split('?')[0]),
  ]);

  for (const src of findMissingLabPreloads(html)) {
    errors.push(`${fileName}: lab module ${src} needs a matching <link rel="modulepreload"> in <head>`);
  }
  for (const issue of findOpalPreloadIssues(html, opts.opalHashes || null)) {
    errors.push(`${fileName}: ${issue}`);
  }
  for (const sel of findRootScrollbarRules(compiledCss)) {
    errors.push(`${fileName}: root-level custom scrollbar styling (${sel}) flickers in macOS Chrome; scope it to a rail`);
  }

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

  // Catch any unreplaced Markdown content slot markers
  for (const sm of html.matchAll(/<!--SLOT:([a-zA-Z0-9_-]+)-->/g)) {
    errors.push(`${fileName}: unreplaced content slot "<!--SLOT:${sm[1]}-->"`);
  }

  // Check target="_blank" links
  for (const m of html.matchAll(/<a\b([^>]*target="_blank"[^>]*)>/g)) {
    if (!m[1].includes('rel="noopener noreferrer"')) {
      errors.push(`${fileName}: target="_blank" missing rel="noopener noreferrer"`);
    }
  }

  // Collect all id attributes on this page for same-page #fragment verification
  const pageIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));

  // Reject relative src/href paths (must be root-relative, fragment, or allowed URL scheme)
  const htmlNoScripts = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '');
  for (const m of htmlNoScripts.matchAll(/\b(?:src|href)="([^"]+)"/gi)) {
    const rawUrl = m[1].trim();
    if (!/^(?:\/|#|https?:\/\/|mailto:|tel:|data:)/i.test(rawUrl)) {
      errors.push(`${fileName}: relative asset/link path "${rawUrl}" (use root-relative "/..." or full URL)`);
    }
  }

  // Check local assets, internal routes (including ?query and #fragment), and same-page #fragments
  for (const m of html.matchAll(/(?:src|href)="(\/[^"?#]*)(?:\?[^"#]*)?(?:#([^"]*))?"/g)) {
    const target = m[1];
    if (target.startsWith('/styles/') || target.startsWith('/media/') || target.startsWith('/fonts/') || target.startsWith('/scripts/')) {
      if (compiledStyleTargets.has(target)) continue; // compiled in-memory and written to dist/styles/
      const opalMatch = target.match(/^\/scripts\/opal\/([a-z0-9-]+)\.js$/);
      const diskPath = opalMatch
        ? path.join(OPAL_PKG_DIR, 'primitives', opalMatch[1], `${opalMatch[1]}.js`)
        : target.startsWith('/scripts/')
          ? path.join(SRC, target.slice(1))
          : path.join(PUBLIC, target.slice(1));
      if (!fs.existsSync(diskPath)) {
        errors.push(`${fileName}: missing file on disk for ${target}`);
      }
    } else if (target.startsWith('/labs/') && /\.(?:css|js)$/i.test(target)) {
      const diskPath = path.join(SRC, target.slice(1));
      if (!fs.existsSync(diskPath)) {
        errors.push(`${fileName}: missing lab asset on disk for ${target}`);
      }
    } else if (target.endsWith('.html') || target.endsWith('/')) {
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
  if (ogImg && !fs.existsSync(path.join(PUBLIC, ogImg.slice(1)))) {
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

  for (const styleHref of expectedStyles) {
    if (!html.includes(styleHref)) {
      errors.push(`${fileName}: missing compiled stylesheet import ${styleHref}`);
    }
  }
  const scriptList = Array.isArray(requiredScripts)
    ? requiredScripts
    : requiredScripts
      ? [`/scripts/core.js?v=${requiredScripts}`]
      : [];
  for (const scriptPath of scriptList) {
    if (!html.includes(scriptPath)) {
      errors.push(`${fileName}: missing script import ${scriptPath}`);
    }
  }

  // Guardrail: any inline element (<a>, <em>, <span>) that splits a single word with inner <span>/<i> tags
  // MUST have a CSS class declaring `white-space: nowrap` so narrow viewports never break the word mid-letter.
  const nowrapClasses = opts.nowrapClasses || (compiledCss ? extractNowrapClasses(compiledCss) : null);
  if (nowrapClasses) {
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
  // Scoped overrides: src/labs/** pages and explicit [data-unmanaged] selectors are exempt from this ban only.
  if (!isLab && compiledCss) {
    const hoverTargetRe = /(?:approach-row|publication-card|about-spine-item|next-card|case-mono-right|editorial-index-item)(?:[^,{}]*:hover\b|:is\([^)]*:hover\b)/i;
    const strippedCss = stripCommentsAndStrings(compiledCss);
    const lowerCss = strippedCss.toLowerCase();
    const cssLabel = opts.cssLabel || 'styles/main.css';
    let idx = 0;
    while ((idx = lowerCss.indexOf('infinite', idx)) !== -1) {
      let openBrace = idx - 1;
      while (openBrace >= 0 && strippedCss[openBrace] !== '{' && strippedCss[openBrace] !== '}') openBrace--;
      let closeBrace = strippedCss.indexOf('}', idx);
      if (openBrace >= 0 && strippedCss[openBrace] === '{' && closeBrace !== -1) {
        let selStart = openBrace - 1;
        while (selStart >= 0 && strippedCss[selStart] !== '}' && strippedCss[selStart] !== '{' && strippedCss[selStart] !== ';') selStart--;
        const selector = strippedCss.slice(selStart + 1, openBrace).trim();
        const body = strippedCss.slice(openBrace + 1, closeBrace);
        if (!isInsideUnmanagedBlock(strippedCss, idx) && hoverTargetRe.test(selector) && /\banimation(?:-iteration-count)?\s*:[^;]*\binfinite\b/i.test(body)) {
          errors.push(`${cssLabel}: editorial hover rule "${selector}" uses infinite animation (hover illustrations must play once and settle with "1 forwards")`);
        }
      }
      idx += 8;
    }
  }
  if (!isLab) {
    for (const styleBlock of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
      const styleCss = stripCommentsAndStrings(styleBlock[1]);
      for (const m of styleCss.matchAll(/([^{}]*:hover[^{}]*)\{([^{}]*)\}/gi)) {
        const selector = m[1].trim();
        const bodyIdx = m.index + m[0].indexOf('{') + 1;
        if (!isInsideUnmanagedBlock(styleCss, bodyIdx) && /\banimation(?:-iteration-count)?\s*:[^;]*\binfinite\b/i.test(m[2])) {
          errors.push(`${fileName}: hover rule "${selector}" uses infinite animation (only src/labs/** and [data-unmanaged] are exempt)`);
        }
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

  const siteMetaRel = fs.existsSync(path.join(ROOT, 'src/content/site.md'))
    ? 'src/content/site.md'
    : fs.existsSync(path.join(ROOT, 'src/data/site.json'))
      ? 'src/data/site.json'
      : '';
  if (siteMetaRel) {
    const siteMetaRaw = read(siteMetaRel);
    if (/—|&mdash;/i.test(siteMetaRaw)) {
      const lines = siteMetaRaw.split('\n');
      lines.forEach((line, idx) => {
        if (/—|&mdash;/i.test(line)) {
          errors.push(`${siteMetaRel}:${idx + 1}: em-dash found ("${line.trim().slice(0, 90)}")`);
        }
      });
    }
  }

  for (const [key, html] of Object.entries(compiledPages)) {
    let checkHtml = html.replace(/<!--[\s\S]*?-->/g, '');
    if (verbatimSlugs.has(key)) {
      // Exempt syndicated article prose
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

function validateVerbatimArticles(siteData, compiledPages, opts = {}) {
  const { articles = [] } = siteData;
  const errors = [];
  const warnings = [];

  for (const article of articles) {
    if (!article.externalHref && !article.originalSource && !article.verbatimSha256) continue;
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

    // Opt-in verbatimSha256 lock: omitting verbatimSha256 allows unrestricted edits.
    // When verbatimSha256 is set, warn on drift (or throw only when opts.strict === true).
    if (article.verbatimSha256) {
      const actualHash = crypto.createHash('sha256').update(copyText, 'utf8').digest('hex');
      if (article.verbatimSha256 !== actualHash) {
        const msg = `Article "${article.slug}": prose differs from opt-in verbatimSha256 lock (expected ${article.verbatimSha256}, got ${actualHash}). Run "npm run content:rehash" to update the lock, or remove "verbatimSha256" from frontmatter to edit freely.`;
        if (opts.strict) {
          errors.push(msg);
        } else {
          warnings.push(msg);
        }
      }
    }
  }

  if (warnings.length > 0 && !opts.quiet) {
    console.warn(`[verbatim-warn] ${warnings.join('\n[verbatim-warn] ')}`);
  }

  if (errors.length > 0) {
    throw new Error(`Verbatim article lint failed:\n- ${errors.join('\n- ')}`);
  }

  return { warnings };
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
      ...(meta.usesDefaultOgImage ? [] : [['ogImage', meta.ogImage]]),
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

const LEARNED_CONSTRAINT_CAP = 15;
const LEARNED_CONSTRAINT_WARN_AT = 12; // soft warning at 80% of the cap

// Counts dated bullets under any "### Learned ... Constraints" heading and
// flags malformed bullets or a breach of the shared hygiene cap (AGENTS.md section 6).
function validateLearnedConstraints(markdownFiles) {
  const errors = [];
  let total = 0;
  for (const [label, md] of Object.entries(markdownFiles)) {
    const m = md.match(/^### Learned (?:Visual )?Constraints\s*$([\s\S]*?)(?=^#{1,3} |\n---|(?![\s\S]))/gm) || [];
    for (const block of m) {
      for (const line of block.split('\n')) {
        if (!/^\s*-\s/.test(line)) continue;
        total++;
        if (!/^\s*- \[\d{4}-\d{2}-\d{2}\] \S/.test(line)) errors.push(`${label}: Learned Constraints bullet must start with "- [YYYY-MM-DD] ": ${line.trim()}`);
      }
    }
  }
  if (total > LEARNED_CONSTRAINT_CAP) errors.push(`Learned Constraints has ${total} bullets (cap ${LEARNED_CONSTRAINT_CAP}); graduate to Tier 1 or prune.`);
  return { total, errors };
}

// ---------------------------------------------------------------------------
// Source gates promoted from Learned Constraints (AGENTS.md section 6, Tier 1)
// ---------------------------------------------------------------------------
function stripJsComments(js) {
  return js.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

function matchingClose(src, openIdx, open, close) {
  let depth = 0;
  for (let i = openIdx; i < src.length; i++) {
    if (src[i] === open) depth++;
    else if (src[i] === close) {
      depth--;
      if (!depth) return i;
    }
  }
  return -1;
}

// Learned constraint: per-frame animation loops must not read layout (getBoundingClientRect).
// Cache geometry in the resize handler instead, or heroes stutter and snap on load.
// A loop is a requestAnimationFrame callback (inline, or a same-file named function) that both reads
// layout and reschedules itself. Single-shot rAF throttles for scroll spies are fine and not flagged.
function findRectReadsInRaf(js, label = 'script') {
  const src = stripJsComments(js);
  const errors = [];
  const lineOf = (idx) => src.slice(0, idx).split('\n').length;
  const reported = new Set();
  const flagged = [];
  const isLoop = (body) => /getBoundingClientRect/.test(body) && /requestAnimationFrame\s*\(/.test(body);
  for (const m of src.matchAll(/requestAnimationFrame\s*\(/g)) {
    const open = m.index + m[0].length - 1;
    const close = matchingClose(src, open, '(', ')');
    if (close === -1 || flagged.some(([a, b]) => m.index > a && m.index < b)) continue;
    const args = src.slice(open + 1, close);
    if (isLoop(args)) {
      flagged.push([open, close]);
      errors.push(`${label}:${lineOf(m.index)}: animation loop reads getBoundingClientRect every frame (cache geometry in the resize handler)`);
      continue;
    }
    const named = args.match(/^\s*([A-Za-z_$][\w$]*)\s*$/);
    if (!named) continue;
    const name = named[1].replace(/\$/g, '\\$');
    const decl = src.match(new RegExp(`function\\s+${name}\\s*\\([^)]*\\)\\s*\\{|(?:const|let|var)\\s+${name}\\s*=\\s*(?:function\\s*\\w*\\s*\\([^)]*\\)|\\([^)]*\\)\\s*=>|[A-Za-z_$][\\w$]*\\s*=>)\\s*\\{`));
    if (!decl || reported.has(named[1])) continue;
    const bodyOpen = decl.index + decl[0].length - 1;
    const bodyClose = matchingClose(src, bodyOpen, '{', '}');
    if (bodyClose !== -1 && isLoop(src.slice(bodyOpen, bodyClose))) {
      reported.add(named[1]);
      flagged.push([bodyOpen, bodyClose]);
      errors.push(`${label}:${lineOf(m.index)}: animation loop ${named[1]}() reads getBoundingClientRect every frame (cache geometry in the resize handler)`);
    }
  }
  return errors;
}

// Class names that live on SVG child elements, collected from markup or JS template strings.
function collectSvgClasses(markupSources) {
  const classes = new Set();
  for (const src of markupSources) {
    for (const block of src.matchAll(/<svg\b[^>]*>([\s\S]*?)<\/svg>/gi)) {
      for (const c of block[1].matchAll(/\bclass=["']([^"']+)["']/g)) {
        c[1].split(/\s+/).filter(Boolean).forEach((n) => classes.add(n));
      }
    }
  }
  return classes;
}

// Learned constraint: SVG children that set transform-origin must also say which box it is
// relative to. The implicit view-box default swings rotated/scaled shapes off-axis. Use
// `transform-box: fill-box` for shape-local origins, or `view-box` when the viewport origin is intended.
function findSvgTransformBoxGaps(css, svgClasses, label = 'css') {
  const errors = [];
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...stripped.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selectors: m[1].split(',').map((x) => x.trim()).filter(Boolean), body: m[2] }));
  const split = (sel) => {
    const parts = sel.split(/(\s*[\s>+~]\s*)/);
    const last = parts.pop() || '';
    return { prefix: parts.join('').trim(), last };
  };
  // Scopes that already set transform-box for a whole tag family (".glyph line") or for a specific class.
  const boxTagScopes = new Set();
  const boxClasses = new Set();
  for (const r of rules) {
    if (!/(^|[;\s])transform-box\s*:/.test(r.body)) continue;
    for (const sel of r.selectors) {
      const { prefix, last } = split(sel);
      if (/^[a-z][\w-]*$/i.test(last)) boxTagScopes.add(prefix);
      for (const c of last.matchAll(/\.([\w-]+)/g)) boxClasses.add(c[1]);
    }
  }
  for (const r of rules) {
    if (!/(^|[;\s])transform-origin\s*:/.test(r.body) || /(^|[;\s])transform-box\s*:/.test(r.body)) continue;
    for (const sel of r.selectors) {
      const { prefix, last } = split(sel);
      const hit = [...last.matchAll(/\.([\w-]+)/g)].map((x) => x[1]).find((n) => svgClasses.has(n));
      if (!hit || boxClasses.has(hit) || (prefix && boxTagScopes.has(prefix))) continue;
      errors.push(`${label}: "${sel.replace(/\s+/g, ' ')}" sets transform-origin on an SVG element (.${hit}) without transform-box (use fill-box, or view-box if intended)`);
    }
  }
  return errors;
}

// Walks src/ and applies the source-level gates above. `markupSources` are compiled pages.
function validateSourceConstraints(srcRoot, markupSources = []) {
  const errors = [];
  const files = [];
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) walk(full);
      else files.push(full);
    }
  };
  walk(srcRoot);
  const rel = (f) => path.relative(path.dirname(srcRoot), f);
  const js = files.filter((f) => f.endsWith('.js'));
  const css = files.filter((f) => f.endsWith('.css'));
  const jsText = js.map((f) => fs.readFileSync(f, 'utf8'));
  js.forEach((f, i) => errors.push(...findRectReadsInRaf(jsText[i], rel(f))));
  const svgClasses = collectSvgClasses([...markupSources, ...jsText]);
  css.forEach((f) => errors.push(...findSvgTransformBoxGaps(fs.readFileSync(f, 'utf8'), svgClasses, rel(f))));
  return errors;
}

export {
  findRootScrollbarRules,
  findMissingLabPreloads,
  findOpalPreloadIssues,
  validateLearnedConstraints,
  findRectReadsInRaf,
  collectSvgClasses,
  findSvgTransformBoxGaps,
  validateSourceConstraints,
  LEARNED_CONSTRAINT_WARN_AT,
  validateOutput,
  extractNowrapClasses,
  validateLabCss,
  extractArticleCopyText,
  validateNoEmDashes,
  validateVerbatimArticles,
  validateSocialMetadata,
};
