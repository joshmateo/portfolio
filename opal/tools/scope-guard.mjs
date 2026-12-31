#!/usr/bin/env node
/**
 * Role scope guard: the working-tree diff must stay inside the role's owned paths.
 *   node opal/tools/scope-guard.mjs <role> [baseRef=main]
 * Roles and globs come from .agents/scope.json in the site repo, e.g.
 *   { "opal": ["opal/**"], "site": ["src/**", "AGENTS.md"], "lead": ["**"] }
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      re += '.*';
      i += 1;
      if (glob[i + 1] === '/') i += 1;
    } else if (c === '*') re += '[^/]*';
    else re += c.replace(/[.+^${}()|[\]\\?]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export function outOfScope(files, globs) {
  const res = globs.map(globToRegExp);
  return files.filter((f) => !res.some((r) => r.test(f)));
}

function changedFiles(base) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split('\n').filter(Boolean);
  return [...new Set([
    ...git('diff', '--name-only', `${base}...HEAD`),
    ...git('diff', '--name-only'),
    ...git('diff', '--name-only', '--cached'),
    ...git('ls-files', '--others', '--exclude-standard'),
  ])];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const [role, base = 'main'] = process.argv.slice(2);
  const scope = JSON.parse(readFileSync('.agents/scope.json', 'utf8'));
  if (!role || !scope[role]) {
    console.error(`scope-guard: unknown role "${role}". Known: ${Object.keys(scope).join(', ')}`);
    process.exit(2);
  }
  const bad = outOfScope(changedFiles(base), scope[role]);
  if (bad.length) {
    console.error(`scope-guard: role "${role}" touched files outside its scope:\n  ${bad.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`scope-guard: role "${role}" stayed in scope`);
}
