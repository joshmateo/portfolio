#!/usr/bin/env node
/**
 * One deterministic command for the auditor role: `npm run audit`.
 * Build gates, unit tests (includes the Learned Constraints cap), opal upstream sync,
 * opal headless lint, OPAL.md sync, contract check, catalog parity, and exemption count.
 * Playwright suites stay separate (`npm run test:a11y`) because they are slow.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const steps = [
  ['build + gates', 'node', ['build.mjs']],
  ['unit tests + learned-constraints cap', 'node', ['--test', 'tests/compiler.test.mjs']],
  ['opal upstream sync (no local drift)', 'node', ['opal/tools/sync.mjs', '--check']],
  ['opal headless lint', 'node', ['opal/tools/headless-lint.mjs']],
  ['OPAL.md in sync', 'node', ['opal/tools/gen-doc.mjs', '--check']],
  ['site satisfies opal contract', 'node', ['opal/tools/contract-check.mjs', 'dist/styles/main.css']],
  ['design-system catalog parity', 'node', ['.agents/skills/portfolio-design-system/scripts/sync-catalog.mjs', '--check']],
];

let failed = 0;
for (const [label, cmd, args] of steps) {
  const r = spawnSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  const ok = r.status === 0;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) {
    failed += 1;
    console.log((r.stdout + r.stderr).split('\n').slice(-25).join('\n'));
  }
}

function countFiles(dir, re) {
  let n = 0;
  if (!existsSync(dir)) return 0;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) n += countFiles(full, re);
    else if (re.test(readFileSync(full, 'utf8'))) n += 1;
  }
  return n;
}
const labs = existsSync('src/labs') ? readdirSync('src/labs').filter((n) => statSync(join('src/labs', n)).isDirectory() && !n.startsWith('_')).length : 0;
console.log(`INFO  exemptions: ${labs} lab(s) under src/labs, ${countFiles('src', /data-unmanaged/)} file(s) using data-unmanaged`);

process.exit(failed ? 1 : 0);
