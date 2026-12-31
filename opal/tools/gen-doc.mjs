#!/usr/bin/env node
/**
 * Generates opal/OPAL.md (the agent entry point) from opal/manifest.json.
 *   node opal/tools/gen-doc.mjs          write OPAL.md
 *   node opal/tools/gen-doc.mjs --check  fail if OPAL.md is stale or >= 200 lines
 */
import { readFileSync, writeFileSync, existsSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OPAL_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
export const MAX_LINES = 200;

export function renderDoc(manifest, contract) {
  const out = [];
  out.push(`# ${manifest.name} v${manifest.version}`, '', manifest.summary, '');
  out.push('Generated from `manifest.json`. Do not edit by hand.', '');
  out.push('## Rules', '');
  manifest.rules.forEach((r) => out.push(`- ${r}`));
  out.push('', '## Tokens (contract.json)', '');
  out.push(`Required (site must define): ${contract.required.map((t) => `\`${t}\``).join(', ')}`, '');
  out.push('Defaulted (site may override):', '');
  Object.entries(contract.defaulted).forEach(([k, v]) => out.push(`- \`${k}\`: \`${v}\``));
  out.push('', '## CSS', '');
  manifest.css.forEach((c) => out.push(`- \`${c.file}\` in \`@layer ${c.layer}\`: ${c.provides.join(', ')}`));
  out.push('', '## Primitives', '');
  manifest.primitives.forEach((p) => {
    out.push(`### ${p.name}`, '', p.use, '', `- Root: \`${p.root}\``, `- Module: \`${p.js}\``);
    p.attributes.forEach((a) => out.push(`- Attributes, ${a}`));
    p.writes.forEach((w) => out.push(`- Writes, ${w}`));
    out.push(`- Keys: ${p.keys}`);
    p.events.forEach((e) => out.push(`- Event: \`${e}\``));
    out.push('');
  });
  out.push('## Escape hatches', '');
  manifest.escapeHatches.forEach((e) => out.push(`- ${e}`));
  out.push('', '## Tools', '');
  manifest.tools.forEach((t) => out.push(`- ${t}`));
  out.push('', '## Graduating a pattern from a site into opal', '');
  manifest.graduation.forEach((g) => out.push(g));
  out.push('');
  return out.join('\n');
}

function load() {
  const manifest = JSON.parse(readFileSync(join(OPAL_DIR, 'manifest.json'), 'utf8'));
  const contract = JSON.parse(readFileSync(join(OPAL_DIR, 'contract.json'), 'utf8'));
  return { manifest, contract };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const { manifest, contract } = load();
  const doc = renderDoc(manifest, contract);
  const target = join(OPAL_DIR, 'OPAL.md');
  if (process.argv.includes('--check')) {
    const lines = doc.split('\n').length;
    const current = existsSync(target) ? readFileSync(target, 'utf8') : '';
    const problems = [];
    if (current !== doc) problems.push('OPAL.md is stale. Run: node opal/tools/gen-doc.mjs');
    if (lines >= MAX_LINES) problems.push(`OPAL.md is ${lines} lines (limit < ${MAX_LINES})`);
    if (problems.length) {
      problems.forEach((p) => console.error(`opal doc: ${p}`));
      process.exit(1);
    }
    console.log(`opal doc: OPAL.md in sync (${lines} lines)`);
  } else {
    writeFileSync(target, doc);
    console.log(`opal doc: wrote OPAL.md (${doc.split('\n').length} lines)`);
  }
}
