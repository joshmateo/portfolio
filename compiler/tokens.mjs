import crypto from 'node:crypto';
import { read } from './utils.mjs';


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

function minifyCss(raw) {
  const placeholders = [];
  const stash = (m) => {
    placeholders.push(m);
    return `__STR${placeholders.length - 1}__`;
  };
  const masked = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/url\(\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(?:[^)"']|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')+)\s*\)/gi, stash)
    .replace(/(["'])(?:\\.|(?!\1).)*\1/g, stash);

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
  const rawCompiled = [
    '@layer tokens, base, layout, components, utilities, labs;',
    `@layer tokens {${tokenCss}}`,
    ...layerCss,
  ].join('\n');
  const compiled = banner + minifyCss(rawCompiled) + '\n';

  const hash = crypto.createHash('sha256').update(compiled).digest('hex').slice(0, 8);
  return { compiled, hash };
}

export { resolveThemeValue, contrastRatio, validateWcagContrast, minifyCss, buildCss };
