#!/usr/bin/env node
/**
 * Headless leak check for opal/**. Opal must stay unstyled.
 *   node opal/tools/headless-lint.mjs [dir]
 */
import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const OPAL_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

// Opal CSS may read only tokens declared in contract.json (required or defaulted).
const CONTRACT = JSON.parse(readFileSync(join(OPAL_DIR, 'contract.json'), 'utf8'));
const CONTRACT_TOKENS = new Set([...CONTRACT.required, ...Object.keys(CONTRACT.defaulted)]);

// Structural properties only. Anything visual is a leak.
export const ALLOWED_PROPS = new Set([
  'box-sizing', 'display', 'position', 'inset', 'top', 'right', 'bottom', 'left',
  'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
  'margin', 'padding', 'overflow', 'overflow-x', 'overflow-y', 'clip', 'clip-path',
  'white-space', 'border', 'pointer-events', 'user-select', 'outline', 'outline-offset',
  'z-index', 'flex', 'flex-direction', 'flex-wrap', 'gap', 'grid-template-columns',
  'scroll-behavior', 'overscroll-behavior', 'contain', 'visibility',
  'animation-duration', 'animation-delay', 'animation-iteration-count',
  'transition-duration', 'transition-delay',
]);
const ALLOWED_CLASSES = new Set(['sr-only']);
const COLOR_LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color)\s*\(/i;

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** Flatten CSS into [{ selector, decls: [[prop, value]] }], descending into at-rules. */
export function parseRules(css) {
  const src = stripComments(css);
  const rules = [];
  const stack = [];
  let buf = '';
  for (const ch of src) {
    if (ch === '{') {
      stack.push({ head: buf.trim(), decls: [] });
      buf = '';
    } else if (ch === '}') {
      const top = stack.pop();
      if (top) {
        if (buf.trim()) top.decls.push(buf.trim());
        if (!top.head.startsWith('@') || top.decls.length) {
          const decls = top.decls
            .filter((d) => d.includes(':'))
            .map((d) => {
              const i = d.indexOf(':');
              return [d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim()];
            });
          if (!top.head.startsWith('@layer') || decls.length) rules.push({ selector: top.head, decls });
        }
      }
      buf = '';
    } else if (ch === ';') {
      if (stack.length) stack[stack.length - 1].decls.push(buf.trim());
      buf = '';
    } else {
      buf += ch;
    }
  }
  return rules;
}

export function lintCss(css, file = 'css') {
  const errors = [];
  for (const { selector, decls } of parseRules(css)) {
    if (selector.startsWith('@')) {
      // at-rule header such as "@media (...)": nested rules are reported separately.
      if (!decls.length) continue;
    }
    for (const m of selector.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) {
      if (!ALLOWED_CLASSES.has(m[1])) errors.push(`${file}: class selector ".${m[1]}" (use data-opal hooks) in "${selector}"`);
    }
    for (const [prop, value] of decls) {
      if (prop.startsWith('--')) { errors.push(`${file}: opal must not define custom property ${prop}`); continue; }
      if (!ALLOWED_PROPS.has(prop)) { errors.push(`${file}: non-structural property "${prop}" in "${selector}"`); continue; }
      if (COLOR_LITERAL.test(value)) errors.push(`${file}: color literal in "${prop}: ${value}"`);
      if (prop === 'outline' && !/var\(--focus-ring\)/.test(value)) errors.push(`${file}: outline must use var(--focus-ring)`);
      if (prop === 'border' && value.trim() !== '0') errors.push(`${file}: border may only be 0 in opal (got "${value}")`);
      for (const v of value.matchAll(/var\(\s*(--[\w-]+)/g)) {
        if (!CONTRACT_TOKENS.has(v[1])) errors.push(`${file}: opal CSS may only read contract tokens (got ${v[1]}); add it to contract.json first`);
      }
    }
  }
  return errors;
}

const WRITABLE_ATTRS = /^(data-[\w-]+|aria-[\w-]+|role|tabindex|hidden|inert)$/;

export function lintJs(js, file = 'js') {
  const errors = [];
  const src = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  if (/\.classList\b|\.className\b|\.style\b|\.cssText\b|insertAdjacentHTML|innerHTML\s*=/.test(src)) {
    errors.push(`${file}: opal JS must not write class, style or HTML (found classList/className/style/innerHTML)`);
  }
  for (const m of src.matchAll(/\.(?:setAttribute|removeAttribute|toggleAttribute)\(\s*(['"`])([^'"`]+)\1/g)) {
    if (!WRITABLE_ATTRS.test(m[2])) errors.push(`${file}: opal JS writes attribute "${m[2]}" (allowed: data-*, aria-*, role, tabindex, hidden, inert)`);
  }
  if (/\b(?:localStorage|sessionStorage|document\.cookie|fetch\()/.test(src)) {
    errors.push(`${file}: opal JS must not touch storage or network`);
  }
  return errors;
}

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name.startsWith('.') || ['test', 'tools', 'node_modules'].includes(name)) continue;
      walk(full, files);
    } else files.push(full);
  }
  return files;
}

export function lintTree(dir = OPAL_DIR) {
  const errors = [];
  for (const f of walk(dir)) {
    const rel = relative(dir, f);
    if (rel.endsWith('.css')) errors.push(...lintCss(readFileSync(f, 'utf8'), rel));
    else if (rel.endsWith('.js')) errors.push(...lintJs(readFileSync(f, 'utf8'), rel));
  }
  return errors;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const errors = lintTree(process.argv[2] || OPAL_DIR);
  if (errors.length) {
    errors.forEach((e) => console.error(`headless-lint: ${e}`));
    process.exit(1);
  }
  console.log('headless-lint: opal is clean');
}
