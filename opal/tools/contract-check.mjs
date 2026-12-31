#!/usr/bin/env node
/**
 * Checks that a site's built CSS defines the tokens opal needs (opal/contract.json).
 *   node opal/tools/contract-check.mjs dist/styles/main.css [more.css ...]
 * Missing required tokens: warning in dev, failure when CI=true (or --strict).
 * Missing defaulted tokens: informational only (opal has fallbacks).
 */
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OPAL_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

export function definedTokens(css) {
  const names = new Set();
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:/g)) names.add(m[1]);
  return names;
}

export function checkContract(css, contract) {
  const defined = definedTokens(css);
  return {
    missingRequired: contract.required.filter((t) => !defined.has(t)),
    missingDefaulted: Object.keys(contract.defaulted).filter((t) => !defined.has(t)),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  if (!files.length) {
    console.error('usage: contract-check.mjs <built.css> [...]');
    process.exit(2);
  }
  const contract = JSON.parse(readFileSync(join(OPAL_DIR, 'contract.json'), 'utf8'));
  const css = files.map((f) => readFileSync(f, 'utf8')).join('\n');
  const { missingRequired, missingDefaulted } = checkContract(css, contract);
  if (missingDefaulted.length) {
    console.log(`contract-check: using opal defaults for ${missingDefaulted.join(', ')}`);
  }
  if (missingRequired.length) {
    const strict = process.env.CI === 'true' || process.argv.includes('--strict');
    console[strict ? 'error' : 'warn'](`contract-check: ${strict ? 'FAIL' : 'warning'}: site is missing required tokens: ${missingRequired.join(', ')}`);
    process.exit(strict ? 1 : 0);
  }
  console.log('contract-check: all required tokens present');
}
