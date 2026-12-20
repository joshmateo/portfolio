import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderTemplate } from '../compiler/components.mjs';
import { resolveThemeValue, contrastRatio, minifyCss } from '../compiler/tokens.mjs';
import { extractArticleCopyText, validateOutput } from '../compiler/gates.mjs';

describe('renderTemplate()', () => {
  const registry = {
    box: (attrs, slot) => `<div class="${attrs.kind || 'plain'}">${slot}</div>`,
    badge: (attrs) => `<span data-flag="${attrs.flag}">${attrs.label}</span>`,
  };

  it('renders nested and self-closing <ui-*> components', () => {
    const html = '<ui-box kind="outer"><ui-box kind="inner"><ui-badge label="OK" flag /></ui-box></ui-box>';
    const out = renderTemplate(html, registry);
    assert.equal(out, '<div class="outer"><div class="inner"><span data-flag="true">OK</span></div></div>');
  });

  it('throws on mismatched closing tags', () => {
    assert.throws(
      () => renderTemplate('<ui-box><ui-badge></ui-box></ui-badge>', registry),
      /Mismatched closing tag/
    );
  });

  it('throws on unclosed tags', () => {
    assert.throws(
      () => renderTemplate('<ui-box kind="outer">content', registry),
      /Unclosed <ui-box>/
    );
  });

  it('throws on unknown components', () => {
    assert.throws(
      () => renderTemplate('<ui-nope />', registry),
      /Unknown component <ui-nope>/
    );
  });
});

describe('resolveThemeValue()', () => {
  const primitives = {
    color: {
      'ink-950': '#0c0d0f',
      'plum-500': '#c7568d',
    },
  };
  const theme = {
    bg: '{color.ink-950}',
    accent: '{color.plum-500}',
    link: 'var(--accent)',
    fallback: 'var(--missing, #123456)',
    cycleA: 'var(--cycleB)',
    cycleB: 'var(--cycleA)',
  };

  it('resolves primitive refs, var() chains, and fallbacks', () => {
    assert.equal(resolveThemeValue('bg', theme, primitives), '#0c0d0f');
    assert.equal(resolveThemeValue('link', theme, primitives), '#c7568d');
    assert.equal(resolveThemeValue('fallback', theme, primitives), '#123456');
  });

  it('throws on var() reference cycles and unknown tokens', () => {
    assert.throws(() => resolveThemeValue('cycleA', theme, primitives), /cycle/i);
    assert.throws(() => resolveThemeValue('doesNotExist', theme, primitives), /Unknown theme token/);
  });
});

describe('contrastRatio()', () => {
  it('computes exact WCAG luminance ratios for known pass/fail pairs', () => {
    assert.equal(Number(contrastRatio([255, 255, 255], [0, 0, 0]).toFixed(2)), 21);
    assert.equal(Number(contrastRatio([12, 13, 15], [12, 13, 15]).toFixed(2)), 1);
    // Ink ground (#0c0d0f) vs paper-50 ink (#f5f3ee) — well above AA 4.5:1
    assert.ok(contrastRatio([245, 243, 238], [12, 13, 15]) >= 17);
    // WCAG AA boundary pass (#767676 on #ffffff ≈ 4.54:1)
    assert.ok(contrastRatio([118, 118, 118], [255, 255, 255]) >= 4.5);
    // WCAG AA fail (#999999 on #ffffff ≈ 2.85:1)
    assert.ok(contrastRatio([153, 153, 153], [255, 255, 255]) < 4.5);
  });
});

describe('minifyCss()', () => {
  it('preserves calc(), quoted strings, and url() data URIs while compacting whitespace', () => {
    const input = `
      /* comment */
      .box {
        width: calc(100% - 24px);
        content: "a: b; { }";
        background-image: url('/media/grain-dark.webp');
        mask-image: url(data:image/svg+xml;utf8,<svg viewBox="0 0 10 10" xmlns='http://www.w3.org/2000/svg'/>);
      }
    `;
    const out = minifyCss(input);
    assert.ok(out.includes('width:calc(100% - 24px)'));
    assert.ok(out.includes('content:"a: b; { }"'));
    assert.ok(out.includes("background-image:url('/media/grain-dark.webp')"));
    assert.ok(out.includes("mask-image:url(data:image/svg+xml;utf8,<svg viewBox=\"0 0 10 10\" xmlns='http://www.w3.org/2000/svg'/>)"));
    assert.ok(!out.includes('/* comment */'));
  });

  it('throws on unbalanced braces or parentheses', () => {
    assert.throws(() => minifyCss('.a { color: var(--ink);'), /unbalanced braces/i);
    assert.throws(() => minifyCss('.a { color: var(--ink); }}'), /unbalanced braces/i);
    assert.throws(() => minifyCss('.a { width: calc(100% - 10px; }'), /unbalanced parentheses/i);
    assert.throws(() => minifyCss('.a { width: calc(100%)); }'), /unbalanced parentheses/i);
  });
});

describe('extractArticleCopyText()', () => {
  it('extracts verbatim article prose while stripping template chrome and decoding entities', () => {
    const html = `
      <main>
        <article class="article-body">
          <aside class="article-hero-meta">Author: Josh</aside>
          <p class="article-section-num">01</p>
          <p class="article-note">Originally published elsewhere.</p>
          <p>Brand &amp; product meet&mdash;with &ldquo;craft&rdquo; &amp;lt;tag&amp;gt;.</p>
          <svg><text>ignored</text></svg>
          <template><p>ignored template</p></template>
        </article>
      </main>
    `;
    const text = extractArticleCopyText(html);
    assert.equal(text, 'Brand & product meet—with “craft” &lt;tag&gt;.');
  });

  it('returns empty string when .article-body is absent', () => {
    assert.equal(extractArticleCopyText('<main><p>No article</p></main>'), '');
  });
});

describe('validateOutput() relative path check', () => {
  const validRoutes = new Set(['/', '/about.html']);

  it('flags relative src/href paths while allowing root-relative and standard schemes', () => {
    const html = `<!DOCTYPE html><html><head>
      <link rel="stylesheet" href="/styles/main.css?v=abc12345">
      <script src="/scripts/core.js?v=def67890" defer></script>
    </head><body>
      <main id="main">
        <h1>Title</h1>
        <a href="../about.html">Relative</a>
        <a href="mailto:test@example.com">Mail</a>
        <a href="#main">Top</a>
      </main>
    </body></html>`;
    assert.throws(
      () => validateOutput(html, 'test.html', validRoutes, 'abc12345', ['/scripts/core.js?v=def67890'], ''),
      /relative asset\/link path "\.\.\/about\.html"/
    );
  });
});
