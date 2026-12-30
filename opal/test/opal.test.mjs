import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintCss, lintJs, lintTree } from '../tools/headless-lint.mjs';
import { checkContract } from '../tools/contract-check.mjs';
import { globToRegExp, outOfScope } from '../tools/scope-guard.mjs';
import { renderDoc, MAX_LINES } from '../tools/gen-doc.mjs';

const OPAL = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(OPAL, f), 'utf8');

describe('opal headless-lint', () => {
  it('passes on the shipped opal tree', () => {
    assert.deepEqual(lintTree(OPAL), []);
  });
  it('rejects visual properties, colors, custom props and class selectors', () => {
    const errs = lintCss('@layer opal { .card { background: #fff; color: red; --x: 1px; } }');
    assert.ok(errs.some((e) => e.includes('class selector ".card"')));
    assert.ok(errs.some((e) => e.includes('"background"')));
    assert.ok(errs.some((e) => e.includes('"color"')));
    assert.ok(errs.some((e) => e.includes('--x')));
  });
  it('requires outline to use the focus ring token and limits var() reads', () => {
    assert.ok(lintCss(':focus-visible { outline: 2px solid red; }').some((e) => e.includes('--focus-ring')));
    assert.ok(lintCss('.sr-only { width: var(--brand-x); }').some((e) => e.includes('--brand-x')));
    assert.deepEqual(lintCss(':focus-visible { outline: 2px solid var(--focus-ring); }'), []);
  });
  it('rejects class, style and storage writes in JS but allows data/aria/role', () => {
    assert.ok(lintJs("el.classList.add('x')").length);
    assert.ok(lintJs("el.style.color = 'red'").length);
    assert.ok(lintJs("el.setAttribute('id', 'x')").length);
    assert.ok(lintJs("localStorage.setItem('a','b')").length);
    assert.deepEqual(lintJs("el.setAttribute('data-state','on'); el.setAttribute('aria-pressed','true'); el.setAttribute('tabindex','0')"), []);
  });
});

describe('opal contract', () => {
  const contract = JSON.parse(read('contract.json'));
  it('has no accent and stays within the 15 to 20 token floor', () => {
    const all = [...contract.required, ...Object.keys(contract.defaulted)];
    assert.ok(all.length >= 15 && all.length <= 20, `token count ${all.length}`);
    assert.ok(!all.some((t) => t.includes('accent')), 'opal has no accent token');
  });
  it('reports missing required and defaulted tokens', () => {
    const r = checkContract(':root{--bg:#000;--ink:#fff;}', contract);
    assert.ok(r.missingRequired.includes('--focus-ring'));
    assert.ok(!r.missingRequired.includes('--bg'));
    assert.ok(r.missingDefaulted.includes('--ease'));
  });
});

describe('opal scope-guard', () => {
  it('matches ** and * globs', () => {
    assert.ok(globToRegExp('opal/**').test('opal/tools/x.mjs'));
    assert.ok(globToRegExp('src/*.css').test('src/a.css'));
    assert.ok(!globToRegExp('src/*.css').test('src/routes/a.css'));
    assert.ok(globToRegExp('**').test('anything/at/all'));
  });
  it('flags files outside the role scope', () => {
    assert.deepEqual(outOfScope(['opal/a.js', 'src/b.html'], ['opal/**']), ['src/b.html']);
  });
});

describe('opal manifest and agent doc', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const contract = JSON.parse(read('contract.json'));
  it('OPAL.md is generated from the manifest and stays under the line cap', () => {
    const doc = renderDoc(manifest, contract);
    assert.equal(read('OPAL.md'), doc, 'OPAL.md is stale: run node opal/tools/gen-doc.mjs');
    assert.ok(doc.split('\n').length < MAX_LINES);
  });
  it('every manifest primitive ships a module and a fixture', () => {
    for (const p of manifest.primitives) {
      assert.doesNotThrow(() => read(p.js), `${p.name} module missing`);
      assert.doesNotThrow(() => read(p.js.replace(/[^/]+$/, 'fixture.html')), `${p.name} fixture missing`);
    }
  });
});
