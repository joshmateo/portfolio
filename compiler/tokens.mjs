import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SRC, read } from './utils.mjs';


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

function stripCommentsAndStrings(rawCss) {
  return rawCss.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (m) =>
    m.replace(/[^\n]/g, ' ')
  );
}

function minifyCss(raw) {
  const placeholders = [];
  const stash = (m) => {
    placeholders.push(m);
    return `__STR${placeholders.length - 1}__`;
  };
  // Single-pass alternation ensures "/*" inside quoted strings or URLs never swallows rules
  const masked = raw
    .replace(/\/\*[\s\S]*?\*\/|url\(\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(?:[^)"']|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')+)\s*\)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/gi, (m) => {
      if (m.startsWith('/*')) return '';
      return stash(m);
    });

  const compacted = masked
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,:])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();

  let braceDepth = 0;
  let parenDepth = 0;
  for (let i = 0; i < compacted.length; i++) {
    const ch = compacted[i];
    if (ch === '{') braceDepth++;
    else if (ch === '}') {
      braceDepth--;
      if (braceDepth < 0) throw new Error('Compiled CSS has unbalanced braces (unexpected "}")');
    } else if (ch === '(') parenDepth++;
    else if (ch === ')') {
      parenDepth--;
      if (parenDepth < 0) throw new Error('Compiled CSS has unbalanced parentheses (unexpected ")")');
    }
  }
  if (braceDepth !== 0) {
    throw new Error(`Compiled CSS has unbalanced braces (${braceDepth} unclosed "{")`);
  }
  if (parenDepth !== 0) {
    throw new Error(`Compiled CSS has unbalanced parentheses (${parenDepth} unclosed "(")`);
  }

  return compacted.replace(/__STR(\d+)__/g, (_, i) => placeholders[Number(i)]);
}

function collectUndefinedCssVars(rawCss, fileLabel, knownTokens, extraLocalDefs = new Set()) {
  const errors = [];
  if (!rawCss || !rawCss.trim()) return errors;

  // Blank block comments and quoted string interiors in one pass while preserving offsets/newlines
  const cleaned = stripCommentsAndStrings(rawCss);

  const localDefs = new Set();
  for (const m of cleaned.matchAll(/--([a-zA-Z0-9_-]+)\s*:/g)) {
    localDefs.add(m[1]);
  }

  const varRe = /\bvar\(\s*--([a-zA-Z0-9_-]+)\s*([,)])/g;
  let match;
  while ((match = varRe.exec(cleaned)) !== null) {
    const [, name, delim] = match;
    if (delim === ',') continue;
    if (!knownTokens?.has(name) && !localDefs.has(name) && !extraLocalDefs?.has(name)) {
      const line = cleaned.slice(0, match.index).split('\n').length;
      errors.push(
        `${fileLabel}:${line}: undefined CSS custom property "--${name}" (define in src/tokens.json, declare locally, or provide a var(--${name}, fallback) default)`
      );
    }
  }
  return errors;
}

function validateCssCustomProperties(rawCss, fileLabel, knownTokens, extraLocalDefs = new Set()) {
  const errors = collectUndefinedCssVars(rawCss, fileLabel, knownTokens, extraLocalDefs);
  if (errors.length > 0) {
    throw new Error(`Undefined CSS custom property lint failed:\n- ${errors.join('\n- ')}`);
  }
}

function stripParens(str) {
  let out = '';
  let depth = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0) out += ch;
  }
  return out;
}

const UNMANAGED_ATTR_RE = /\[data-unmanaged(?:\s*[~|^$*]?=|\s*\])/i;

function isUnmanagedSelector(selector) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      parts.push(selector.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(selector.slice(start));
  const nonEmpty = parts.map((p) => p.trim()).filter(Boolean);
  return nonEmpty.length > 0 && nonEmpty.every((p) => UNMANAGED_ATTR_RE.test(stripParens(p)));
}

function isInsideUnmanagedBlock(cleaned, index) {
  let depth = 0;
  for (let i = index - 1; i >= 0; i--) {
    const ch = cleaned[i];
    if (ch === '}') depth++;
    else if (ch === '{') {
      if (depth === 0) {
        let selStart = i - 1;
        while (selStart >= 0 && cleaned[selStart] !== '}' && cleaned[selStart] !== '{' && cleaned[selStart] !== ';') selStart--;
        const selector = cleaned.slice(selStart + 1, i);
        if (isUnmanagedSelector(selector)) return true;
      } else {
        depth--;
      }
    }
  }
  return false;
}

function collectLiteralColorErrors(css, fileLabel) {
  const errors = [];
  const reported = new Set();
  const literalColor = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\s*\(|\b(?:white|black|red|green|blue|gray|grey|orange|yellow|purple|pink)\b/i;

  // Token discipline: no literal colors in declarations (mask/mask-image alpha gradients
  // and explicit [data-unmanaged] escape-hatch subtrees are exempt).
  // Single-pass strip preserves newlines and keeps non-mask data: URIs visible for hex checks
  // while blanking comments ("/*") and plain quoted strings ("red", "/media/white.svg").
  const cleaned = css.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (m) => {
    if (m.startsWith('/*')) return m.replace(/[^\n]/g, ' ');
    if (/^['"]\s*data:/i.test(m)) return m;
    return `${m[0]}${m.slice(1, -1).replace(/[^\n]/g, ' ')}${m[m.length - 1]}`;
  });
  // Separate fully stripped view with identical offsets so braces inside data: URIs cannot skew block walks.
  const strippedForBlocks = stripCommentsAndStrings(css);

  const declRe = /(?:^|[;{])\s*(-{0,2}[a-z][a-z0-9-]*)\s*:\s*([^;{}]+)(?=[;}])/gi;
  let decl;
  while ((decl = declRe.exec(cleaned)) !== null) {
    const [, prop, value] = decl;
    if (/^(?:-webkit-)?mask(?:-image)?$/i.test(prop)) continue;
    const propOffset = decl.index + decl[0].indexOf(prop);
    if (literalColor.test(value) && !isInsideUnmanagedBlock(strippedForBlocks, propOffset)) {
      const line = cleaned.slice(0, propOffset).split('\n').length;
      const key = `${line}:${prop}`;
      if (!reported.has(key)) {
        reported.add(key);
        errors.push(`${fileLabel}:${line}: hardcoded color in "${prop}: ${value.trim()}" (use a token from src/tokens.json)`);
      }
    }
  }

  // Catch embedded literal colors inside data: URIs containing ";" (e.g. data:image/svg+xml;utf8,...)
  const dataDeclRe = /(?:^|[;{])\s*(-{0,2}[a-z][a-z0-9-]*)\s*:\s*([^;{}]*url\(\s*(['"])\s*data:(?:(?!\3)[\s\S])*\3\s*\)[^;{}]*)/gi;
  while ((decl = dataDeclRe.exec(cleaned)) !== null) {
    const [, prop, value] = decl;
    if (/^(?:-webkit-)?mask(?:-image)?$/i.test(prop)) continue;
    const propOffset = decl.index + decl[0].indexOf(prop);
    if (literalColor.test(value) && !isInsideUnmanagedBlock(strippedForBlocks, propOffset)) {
      const line = cleaned.slice(0, propOffset).split('\n').length;
      const key = `${line}:${prop}`;
      if (!reported.has(key)) {
        reported.add(key);
        errors.push(`${fileLabel}:${line}: hardcoded color in "${prop}: ${value.trim()}" (use a token from src/tokens.json)`);
      }
    }
  }
  return errors;
}

function collectRouteLayerErrors(rawCss, fileLabel) {
  const errors = [];
  const cleaned = stripCommentsAndStrings(rawCss);
  const lineAt = (idx) => cleaned.slice(0, idx).split('\n').length;

  let depth = 0;
  let buf = '';
  let bufStart = 0;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '{') {
      if (depth === 0) {
        const header = buf.trim().replace(/\s+/g, ' ');
        if (!/^@layer\s+(?:layout|components)$/.test(header)) {
          errors.push(`${fileLabel}:${lineAt(bufStart)}: route styles must wrap all rules inside @layer layout { ... } or @layer components { ... } (found "${header.slice(0, 60)}")`);
        }
        buf = '';
      }
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth < 0) {
        errors.push(`${fileLabel}:${lineAt(i)}: unmatched closing "}"`);
        break;
      }
      if (depth === 0) buf = '';
    } else if (ch === ';' && depth === 0) {
      const stmt = buf.trim().replace(/\s+/g, ' ');
      if (stmt && !/^@layer\s+[a-z0-9_.,\s-]+$/i.test(stmt)) {
        errors.push(`${fileLabel}:${lineAt(bufStart)}: route styles must wrap all rules inside @layer layout { ... } or @layer components { ... } (found "${stmt.slice(0, 60)}")`);
      }
      buf = '';
    } else if (depth === 0) {
      if (!buf.trim() && ch.trim()) bufStart = i;
      buf += ch;
    }
  }
  if (depth > 0) {
    errors.push(`${fileLabel}:${lineAt(cleaned.length)}: unclosed "{" (${depth} open block${depth === 1 ? '' : 's'})`);
  } else if (depth === 0 && buf.trim()) {
    errors.push(`${fileLabel}:${lineAt(bufStart)}: route styles must wrap all rules inside @layer layout { ... } or @layer components { ... }`);
  }
  return errors;
}

function collectRouteCssErrors(rawCss, fileLabel, tokenNames, extraLocalDefs = new Set()) {
  if (!rawCss || !rawCss.trim()) return [];
  return [
    ...collectLiteralColorErrors(rawCss, fileLabel),
    ...collectUndefinedCssVars(rawCss, fileLabel, tokenNames, extraLocalDefs),
    ...collectRouteLayerErrors(rawCss, fileLabel),
  ];
}

function validateRouteCss(rawCss, fileLabel, tokenNames, extraLocalDefs = new Set()) {
  const errors = collectRouteCssErrors(rawCss, fileLabel, tokenNames, extraLocalDefs);
  if (errors.length > 0) {
    throw new Error(`Design token lint failed:\n- ${errors.join('\n- ')}`);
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
    ...(primitives.motion || {}),
  };

  const toVars = (obj) =>
    Object.entries(obj)
      .map(([k, v]) => `  --${k}: ${resolveTokenValue(v, primitives, k)};`)
      .join('\n');

  const inkVars = { ...sharedVars, ...themes.ink };
  const tokenNames = new Set([...Object.keys(inkVars), ...Object.keys(themes.paper)]);
  const themeColors = {
    ink: resolveThemeValue('bg', themes.ink, primitives),
    paper: resolveThemeValue('bg', { ...themes.ink, ...themes.paper }, primitives),
  };
  const tokenCss = `:root {\n${toVars(inkVars)}\n}\n\n[data-theme="paper"] {\n${toVars(themes.paper)}\n}`;

  const layerNames = ['base', 'layout', 'components', 'utilities'];
  const layerSources = layerNames.map((name) => ({ name, css: read(`src/styles/${name}.css`).trim() }));
  const coreLocalDefs = new Set();
  for (const { css } of layerSources) {
    const cleaned = stripCommentsAndStrings(css);
    for (const m of cleaned.matchAll(/--([a-zA-Z0-9_-]+)\s*:/g)) {
      coreLocalDefs.add(m[1]);
    }
  }

  const styleErrors = [];
  // Opal structural CSS ships in its own lowest-precedence layer (already wrapped in `@layer opal`).
  const opalStructuralPath = fileURLToPath(import.meta.resolve('@joshmateo/opal/structural.css'));
  const opalCss = fs.readFileSync(opalStructuralPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').trim();
  styleErrors.push(...collectLiteralColorErrors(opalCss, '@joshmateo/opal/structural.css'));
  styleErrors.push(...collectUndefinedCssVars(opalCss, '@joshmateo/opal/structural.css', tokenNames, coreLocalDefs));
  const layerCss = layerSources.map(({ name, css }) => {
    const fileLabel = `src/styles/${name}.css`;
    styleErrors.push(...collectLiteralColorErrors(css, fileLabel));
    styleErrors.push(...collectUndefinedCssVars(css, fileLabel, tokenNames, coreLocalDefs));

    const indented = css
      .split('\n')
      .map((line) => (line ? `  ${line}` : ''))
      .join('\n');
    return `@layer ${name} {\n${indented}\n}`;
  });

  const routeNames = ['home', 'about', 'case', 'article'];
  const routeOrderDecl = '@layer opal, tokens, base, layout, components, utilities, labs;';
  const routeRawEntries = [];
  for (const route of routeNames) {
    const routeRel = `src/styles/routes/${route}.css`;
    if (!fs.existsSync(path.join(SRC, 'styles', 'routes', `${route}.css`))) continue;
    const rawRoute = read(routeRel).trim();
    if (!rawRoute) continue;
    styleErrors.push(...collectRouteCssErrors(rawRoute, routeRel, tokenNames, coreLocalDefs));
    routeRawEntries.push({ route, rawRoute });
  }

  if (styleErrors.length > 0) {
    throw new Error(`Design token lint failed:\n- ${styleErrors.join('\n- ')}`);
  }

  const banner = '/* GENERATED BY build.mjs — edit src/tokens.json or src/styles/ instead */\n';
  const rawCompiled = [
    routeOrderDecl,
    `@layer tokens {${tokenCss}}`,
    opalCss,
    ...layerCss,
  ].join('\n');
  const compiled = banner + minifyCss(rawCompiled) + '\n';
  const hash = crypto.createHash('sha256').update(compiled).digest('hex').slice(0, 8);

  const routeStyles = {};
  for (const { route, rawRoute } of routeRawEntries) {
    const strippedOrder = rawRoute.replace(/^\s*@layer\s+(?:opal\s*,\s*)?tokens\s*,\s*base\s*,\s*layout\s*,\s*components\s*,\s*utilities\s*,\s*labs\s*;\s*/i, '');
    const routeBanner = `/* GENERATED BY build.mjs — edit src/tokens.json or src/styles/routes/${route}.css instead */\n`;
    const routeCompiled = routeBanner + minifyCss(`${routeOrderDecl}\n${strippedOrder}`) + '\n';
    const routeHash = crypto.createHash('sha256').update(routeCompiled).digest('hex').slice(0, 8);
    routeStyles[route] = {
      compiled: routeCompiled,
      hash: routeHash,
      bytes: Buffer.byteLength(routeCompiled, 'utf8'),
    };
  }

  return { compiled, hash, tokenNames, themeColors, coreLocalDefs, routeStyles };
}

export {
  resolveThemeValue,
  contrastRatio,
  validateWcagContrast,
  validateCssCustomProperties,
  validateRouteCss,
  stripCommentsAndStrings,
  isInsideUnmanagedBlock,
  minifyCss,
  buildCss,
};
