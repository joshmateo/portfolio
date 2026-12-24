import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderTemplate } from '../compiler/components.mjs';
import { resolveThemeValue, contrastRatio, minifyCss } from '../compiler/tokens.mjs';
import { extractArticleCopyText, validateOutput, validateLabCss, validateSocialMetadata } from '../compiler/gates.mjs';
import { parseFrontmatter } from '../compiler/content.mjs';
import { buildRss, buildRobots, buildSitemap, buildLlmsFullTxt } from '../compiler/seo.mjs';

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

describe('parseFrontmatter()', () => {
  it('parses scalars, booleans, numbers, YAML lists, and inline JSON arrays/objects', () => {
    const raw = `---
title: "Systems & Craft"
featured: true
featuredOrder: 2
draft: false
tags:
  - Design Systems
  - "Product Craft"
coAuthors: [{"name":"Alex","href":"https://example.com/alex"}]
---
<ui-layout page="systems-and-craft"><p>Hello</p></ui-layout>
`;
    const { data, body } = parseFrontmatter(raw, 'test.html');
    assert.equal(data.title, 'Systems & Craft');
    assert.equal(data.featured, true);
    assert.equal(data.featuredOrder, 2);
    assert.equal(data.draft, false);
    assert.deepEqual(data.tags, ['Design Systems', 'Product Craft']);
    assert.deepEqual(data.coAuthors, [{ name: 'Alex', href: 'https://example.com/alex' }]);
    assert.equal(body.trim(), '<ui-layout page="systems-and-craft"><p>Hello</p></ui-layout>');
  });

  it('returns empty data when no frontmatter block is present', () => {
    const { data, body } = parseFrontmatter('<p>Plain HTML</p>');
    assert.deepEqual(data, {});
    assert.equal(body, '<p>Plain HTML</p>');
  });

  it('throws on unclosed frontmatter or malformed lines', () => {
    assert.throws(() => parseFrontmatter('---\ntitle: "Broken"\n<p>Body</p>', 'bad.html'), /unclosed frontmatter/i);
    assert.throws(() => parseFrontmatter('---\nnot a valid line\n---\n', 'bad.html'), /malformed frontmatter/i);
  });
});

describe('buildRss(), buildSitemap(), and buildLlmsFullTxt()', () => {
  const sampleSite = {
    site: {
      name: 'Josh Mateo',
      domain: 'https://joshmateo.com',
      author: 'Josh Mateo',
      defaultDescription: 'Design Intelligence & architecture leader.',
      fallbackYear: 2026,
    },
    projects: [],
    articles: [
      {
        slug: 'older-post',
        title: 'Older & Wiser',
        summary: 'Lessons from early systems.',
        datePublished: '2024-01-15',
        href: '/writing/older-post.html',
        tags: ['Design Systems', 'Craft'],
        featured: true,
        featuredOrder: 1,
      },
      {
        slug: 'newer-post',
        title: 'Newer Post',
        summary: 'Scaling to 50 articles.',
        datePublished: '2026-03-10',
        href: '/writing/newer-post.html',
        tags: ['Architecture'],
        featured: false,
      },
      {
        slug: 'hidden-draft',
        title: 'Secret Draft',
        summary: 'Should not appear in RSS.',
        datePublished: '2026-05-01',
        href: '/writing/hidden-draft.html',
        noindex: true,
      },
    ],
    pages: {
      index: { url: '/', title: 'Home', sitemapPriority: '1.0' },
      'older-post': { url: '/writing/older-post.html', title: 'Older & Wiser', datePublished: '2024-01-15' },
      'newer-post': { url: '/writing/newer-post.html', title: 'Newer Post', datePublished: '2026-03-10' },
      'hidden-draft': { url: '/writing/hidden-draft.html', title: 'Secret Draft', datePublished: '2026-05-01', noindex: true },
    },
  };

  it('emits valid RSS 2.0 XML sorted newest-first, omitting noindex drafts and escaping entities', () => {
    const rss = buildRss(sampleSite);
    assert.ok(rss.includes('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">'));
    assert.ok(rss.includes('<atom:link href="https://joshmateo.com/rss.xml" rel="self" type="application/rss+xml"/>'));
    assert.ok(rss.includes('<title>Older &amp; Wiser</title>'));
    assert.ok(rss.includes('<pubDate>Tue, 10 Mar 2026 12:00:00 GMT</pubDate>'));
    assert.ok(!rss.includes('Secret Draft'));
    assert.ok(rss.indexOf('Newer Post') < rss.indexOf('Older &amp; Wiser'));
  });

  it('emits <lastmod> in sitemap.xml from datePublished and skips noindex pages', () => {
    const xml = buildSitemap(sampleSite);
    assert.ok(xml.includes('<lastmod>2026-03-10</lastmod>'));
    assert.ok(xml.includes('<lastmod>2024-01-15</lastmod>'));
    assert.ok(!xml.includes('hidden-draft'));
  });

  it('caps inlined articles in llms-full.txt via maxArticles while keeping core pages', () => {
    const compiledPages = {
      index: '<main><h1>Home</h1><p>Welcome</p></main>',
      'older-post': '<main><h1>Older</h1><p>Featured article body.</p></main>',
      'newer-post': '<main><h1>Newer</h1><p>Second article body.</p></main>',
    };
    const full = buildLlmsFullTxt(sampleSite, compiledPages, { maxArticles: 1 });
    assert.ok(full.includes('Featured article body.'));
    assert.ok(!full.includes('Second article body.'));
    assert.ok(full.includes('Additional Writing (1 archived articles)'));
  });

  it('disallows machine-readable endpoints for Googlebot in robots.txt while keeping User-agent: * open', () => {
    const robots = buildRobots(sampleSite);
    assert.ok(robots.includes('User-agent: *\nAllow: /'));
    assert.ok(robots.includes('User-agent: Googlebot\nAllow: /'));
    assert.ok(robots.includes('Disallow: /llms.txt'));
    assert.ok(robots.includes('Disallow: /llms-full.txt'));
    assert.ok(robots.includes('Disallow: /writing/*.md'));
    assert.ok(robots.includes('Disallow: /rss.xml'));
  });
});

describe('Labs gate exemptions & shared OG fallback', () => {
  const validRoutes = new Set(['/', '/labs/', '/labs/demo/']);

  it('validateLabCss() allows literal colors and infinite hover animations when prefers-reduced-motion is present', () => {
    const goodCss = `
      .orb { background: #ff3b30; border: 1px solid rgba(255, 59, 48, 0.5); }
      .orb:hover { animation: spin 1s linear infinite; }
      @keyframes spin { to { transform: rotate(360deg); } }
      @media (prefers-reduced-motion: reduce) { .orb:hover { animation: none; } }
    `;
    assert.doesNotThrow(() => validateLabCss(goodCss, 'src/labs/demo/lab.css'));
  });

  it('validateLabCss() rejects animations missing prefers-reduced-motion: reduce', () => {
    const badCss = `
      .orb:hover { animation: spin 1s linear infinite; }
      @keyframes spin { to { transform: rotate(360deg); } }
    `;
    assert.throws(() => validateLabCss(badCss, 'src/labs/demo/lab.css'), /prefers-reduced-motion: reduce/);
  });

  it('validateOutput() exempts labs from infinite hover ban while still enforcing alt and noopener', () => {
    const baseLabHtml = `<!DOCTYPE html><html><head>
      <link rel="stylesheet" href="/styles/main.css?v=abc12345">
      <style>.demo:hover { animation: pulse 1s infinite; }</style>
      <script src="/scripts/core.js?v=def67890" defer></script>
    </head><body>
      <main id="main">
        <h1>Demo Lab</h1>
        <a href="https://example.com" target="_blank" rel="noopener noreferrer">Ext</a>
      </main>
    </body></html>`;

    // Non-lab rejects infinite hover inside <style>
    assert.throws(
      () => validateOutput(baseLabHtml, 'page.html', validRoutes, 'abc12345', ['/scripts/core.js?v=def67890'], '', { isLab: false }),
      /infinite animation/i
    );

    // Lab permits infinite hover
    assert.doesNotThrow(() =>
      validateOutput(baseLabHtml, 'labs/demo/index.html', validRoutes, 'abc12345', ['/scripts/core.js?v=def67890'], '', { isLab: true })
    );

    // Lab still enforces alt & noopener checks
    const badLabHtml = baseLabHtml.replace(
      'rel="noopener noreferrer"',
      ''
    );
    assert.throws(
      () => validateOutput(badLabHtml, 'labs/demo/index.html', validRoutes, 'abc12345', ['/scripts/core.js?v=def67890'], '', { isLab: true }),
      /missing rel="noopener noreferrer"/
    );
  });

  it('validateSocialMetadata() permits shared default OG image on non-featured pages while keeping titles/descriptions unique', () => {
    const data = {
      site: { defaultDescription: 'Default' },
      pages: {
        a: {
          title: 'Article A',
          description: 'Desc A',
          ogTitle: 'Article A',
          ogDescription: 'Desc A',
          ogImage: '/media/cover.png',
          ogImageWidth: 1344,
          ogImageHeight: 756,
          ogImageAlt: 'Cover',
          usesDefaultOgImage: true,
        },
        b: {
          title: 'Article B',
          description: 'Desc B',
          ogTitle: 'Article B',
          ogDescription: 'Desc B',
          ogImage: '/media/cover.png',
          ogImageWidth: 1344,
          ogImageHeight: 756,
          ogImageAlt: 'Cover',
          usesDefaultOgImage: true,
        },
      },
    };
    assert.doesNotThrow(() => validateSocialMetadata(data));

    // Duplicate title still fails
    data.pages.b.title = 'Article A';
    assert.throws(() => validateSocialMetadata(data), /duplicate title/);
  });
});
