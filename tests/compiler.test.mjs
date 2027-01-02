import fs from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderTemplate, createRegistry } from '../compiler/components.mjs';
import { resolveThemeValue, contrastRatio, minifyCss, validateCssCustomProperties, validateRouteCss, buildCss } from '../compiler/tokens.mjs';
import { extractArticleCopyText, validateVerbatimArticles, validateOutput, validateLabCss, validateSocialMetadata, validateLearnedConstraints, findRootScrollbarRules, findMissingLabPreloads, findOpalPreloadIssues, findRectReadsInRaf, collectSvgClasses, findSvgTransformBoxGaps, validateSourceConstraints } from '../compiler/gates.mjs';
import { parseFrontmatter, loadSiteContent } from '../compiler/content.mjs';
import { readImageDimensions, renderInlineMarkdown, compileArticleMarkdown, compileCaseStudyMarkdown } from '../compiler/markdown.mjs';
import { injectMobileEnhancements } from '../compiler/condenser.mjs';
import { buildRss, buildRobots, buildSitemap, buildLlmsFullTxt } from '../compiler/seo.mjs';
import { CATALOG_PATH, buildSystemCatalog } from '../.agents/skills/portfolio-design-system/scripts/sync-catalog.mjs';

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

describe('validateCssCustomProperties()', () => {
  const knownTokens = new Set(['ink', 'bg', 'bg-elevated']);

  it('passes for known tokens, local declarations, and dynamic fallbacks', () => {
    const css = `
      .card {
        --local-gap: 12px;
        color: var(--ink);
        gap: var(--local-gap);
        max-height: var(--scroll-h, 520px);
      }
    `;
    assert.doesNotThrow(() => validateCssCustomProperties(css, 'card.css', knownTokens));
  });

  it('throws with file name and line number on undefined tokens and nested undefined fallbacks', () => {
    const badCss = `.a {\n  color: var(--does-not-exist);\n}\n`;
    assert.throws(
      () => validateCssCustomProperties(badCss, 'bad.css', knownTokens),
      /bad\.css:2: undefined CSS custom property "--does-not-exist"/
    );

    const nestedBadCss = `.b {\n  height: var(--dynamic, var(--also-missing));\n}\n`;
    assert.throws(
      () => validateCssCustomProperties(nestedBadCss, 'nested.css', knownTokens),
      /nested\.css:2: undefined CSS custom property "--also-missing"/
    );
  });

  it('integrates with validateLabCss() and passes src/labs/_template/lab.css', () => {
    assert.throws(
      () => validateLabCss('.x { color: var(--missing); }', 'src/labs/demo/lab.css', knownTokens),
      /src\/labs\/demo\/lab\.css:1: undefined CSS custom property "--missing"/
    );

    const { tokenNames } = buildCss(JSON.parse(fs.readFileSync('src/tokens.json', 'utf8')));
    const rawTemplateCss = fs.readFileSync('src/labs/_template/lab.css', 'utf8');
    assert.doesNotThrow(() => validateLabCss(rawTemplateCss, 'src/labs/_template/lab.css', tokenNames));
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

describe('Agent-only design system catalog', () => {
  it('references/catalog.md stays in sync with tokens, components, and styles', () => {
    const expected = buildSystemCatalog();
    const actual = fs.readFileSync(CATALOG_PATH, 'utf8');
    assert.equal(
      actual,
      expected,
      'Design system catalog is out of sync. Run: node .agents/skills/portfolio-design-system/scripts/sync-catalog.mjs'
    );
  });
});

describe('Composable <ui-*> registry components', () => {
  const minimalSite = {
    site: {
      name: 'Josh Mateo',
      domain: 'https://joshmateo.com',
      author: 'Josh Mateo',
      defaultDescription: 'Product Design Leader.',
      favicon: '/media/favicon.png',
      gtagId: 'G-TEST1234',
      fallbackYear: 2026,
    },
    nav: [
      { id: 'work', label: 'Work', href: '/#work', homeHref: '#work' },
      { id: 'writing', label: 'Writing', href: '/#writing', homeHref: '#writing' },
      { id: 'about', label: 'About', href: '/about.html' },
      { id: 'labs', label: 'Labs', href: '/labs/' },
      { id: 'resume', label: 'Resume', href: '/media/JoshMateo-Resume.pdf', download: 'JoshMateo-Resume.pdf', slot: 'actions' },
    ],
    footerNav: [
      { label: 'LinkedIn', href: 'https://www.linkedin.com/in/joshmateo/', external: true },
      { label: 'GitHub', href: 'https://github.com/joshmateo', external: true },
      { label: 'RSS', href: '/rss.xml', external: false },
    ],
    writing: [
      {
        slug: 'blending-brand-and-product',
        title: 'Blending Brand and Product',
        meta: 'Medium · 2024',
        glyph: 'blending-brand-and-product',
        summary: 'Connecting brand systems with product foundations.',
        href: '/writing/blending-brand-and-product.html',
        external: false,
        featured: true,
        featuredOrder: 1,
      },
      {
        slug: 'breaking-the-monotony',
        title: 'Breaking the Monotony',
        meta: 'DSW Day · Keynote · 2023',
        glyph: 'breaking-the-monotony',
        summary: 'Keeping design systems energized.',
        href: 'https://example.com/keynote',
        action: 'View keynote deck ↗',
        external: true,
        featured: true,
        featuredOrder: 2,
      },
      {
        slug: 'archived-note',
        title: 'Archived Note',
        meta: 'Blog · 2022',
        summary: 'Should be excluded when limit is 2.',
        href: '/writing/archived-note.html',
        external: false,
        featured: false,
      },
    ],
    projects: [],
    pages: {
      test: {
        url: '/test.html',
        title: 'Test',
        ogTitle: 'Test',
        ogDescription: 'Test',
        ogImage: '/media/cover.png',
      },
    },
  };

  const registry = createRegistry(minimalSite, 'csshash1', { core: 'jshash1' });

  it('<ui-brand-glyph> renders all 6 brands, forwards attributes, and throws on unknown name', () => {
    for (const brand of ['netflix', 'spotify', 'square', 'amplify', 'barbarian', 'home']) {
      const svg = renderTemplate(`<ui-brand-glyph name="${brand}" />`, registry);
      assert.match(svg, /^<svg class="case-hero-glyph" viewBox="0 0 88 88" fill="none" aria-hidden="true">[\s\S]+<\/svg>$/);
    }

    const forwarded = renderTemplate(
      '<ui-brand-glyph name="spotify" class="hover-plate-glyph" data-brand="spotify" hidden />',
      registry
    );
    assert.ok(forwarded.includes('class="hover-plate-glyph"'));
    assert.ok(forwarded.includes('data-brand="spotify"'));
    assert.ok(forwarded.includes(' hidden>'));

    assert.throws(
      () => renderTemplate('<ui-brand-glyph name="unknown" />', registry),
      /Unknown <ui-brand-glyph name="unknown">/
    );
  });

  it('<ui-quote variant="career"> matches <ui-career-quote> while default <ui-quote> emits .editorial-quote-band', () => {
    const viaVariant = renderTemplate(
      '<ui-quote variant="career" kicker="Reflection · Craft">Systems <em>scale</em> craft.</ui-quote>',
      registry
    );
    const viaAlias = renderTemplate(
      '<ui-career-quote kicker="Reflection · Craft">Systems <em>scale</em> craft.</ui-career-quote>',
      registry
    );
    assert.equal(viaVariant, viaAlias);
    assert.match(viaVariant, /^<div class="about-spine-quote-band">\s*<div class="quote-plate quote-plate--career">/);

    const defaultQuote = renderTemplate('<ui-quote kicker="Principle">Craft endures.</ui-quote>', registry);
    assert.match(defaultQuote, /^<section class="editorial-quote-band">/);
    assert.ok(!defaultQuote.includes('quote-plate--career'));
  });

  it('<ui-featured-writing limit="2" /> delegates to <ui-writing-card> formatting', () => {
    const html = renderTemplate('<ui-featured-writing limit="2" />', registry);
    const expectedFirstCard = renderTemplate(
      '<ui-writing-card meta="Medium · 2024" glyph="blending-brand-and-product" title="Blending Brand and Product" hook="Connecting brand systems with product foundations." href="/writing/blending-brand-and-product.html" external="false" />',
      registry
    );
    const expectedSecondCard = renderTemplate(
      '<ui-writing-card meta="DSW Day · Keynote · 2023" glyph="breaking-the-monotony" title="Breaking the Monotony" hook="Keeping design systems energized." href="https://example.com/keynote" action="View keynote deck ↗" external="true" />',
      registry
    );

    assert.ok(html.includes(expectedFirstCard));
    assert.ok(html.includes(expectedSecondCard));
    assert.ok(html.includes('Medium · Article</span>'));
    assert.ok(html.includes('<span>2024</span>'));
    assert.ok(html.includes('DSW Day · Keynote</span>'));
    assert.ok(html.includes('<span>2023</span>'));
    assert.ok(!html.includes('Archived Note'));
  });

  it('<ui-layout> renders primary masthead links and external footerNav links from siteData', () => {
    const page = renderTemplate('<ui-layout page="test" mode="custom" active="about"><p>Body</p></ui-layout>', registry);
    assert.ok(page.includes('<a href="/#work">Work</a>'));
    assert.ok(page.includes('<a href="/#writing">Writing</a>'));
    assert.ok(page.includes('<a href="/about.html" aria-current="page">About</a>'));
    assert.ok(page.includes('<a href="/labs/">Labs</a>'));
    assert.ok(page.includes('class="mast-resume-link" href="/media/JoshMateo-Resume.pdf" download="JoshMateo-Resume.pdf"'));
    assert.ok(page.includes('<li><a href="https://www.linkedin.com/in/joshmateo/" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a></li>'));
    assert.ok(page.includes('<li><a href="https://github.com/joshmateo" target="_blank" rel="noopener noreferrer">GitHub ↗</a></li>'));
    assert.ok(page.includes('<li><a href="/rss.xml">RSS</a></li>'));
  });
});

describe('Route-scoped CSS bundles & guardrails', () => {
  it('validateRouteCss() accepts valid layered rules and rejects hardcoded colors, undefined vars, and unlayered rules', () => {
    const tokenNames = new Set(['ink', 'bg', 'line']);
    const coreLocalDefs = new Set(['surface-card']);
    const validCss = `
      @layer tokens, base, layout, components, utilities, labs;
      @layer layout {
        .hero {
          --local-gap: 12px;
          color: var(--ink);
          background: var(--surface-card);
          gap: var(--local-gap);
          max-height: var(--dynamic-h, 420px);
          mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.9), transparent);
        }
      }
      @layer components {
        .card { border-color: var(--line); }
      }
    `;
    assert.doesNotThrow(() => validateRouteCss(validCss, 'src/styles/routes/home.css', tokenNames, coreLocalDefs));

    assert.throws(
      () => validateRouteCss('@layer layout { .bad { color: #ff0000; } }', 'home.css', tokenNames, coreLocalDefs),
      /Design token lint failed:[\s\S]*hardcoded color/
    );
    assert.throws(
      () => validateRouteCss('@layer components { .bad { background: rgb(12, 13, 15); } }', 'home.css', tokenNames, coreLocalDefs),
      /Design token lint failed:[\s\S]*hardcoded color/
    );
    assert.throws(
      () => validateRouteCss('@layer layout { .bad { color: var(--missing); } }', 'home.css', tokenNames, coreLocalDefs),
      /Design token lint failed:[\s\S]*undefined CSS custom property "--missing"/
    );
    assert.throws(
      () => validateRouteCss('.unlayered { color: var(--ink); }', 'home.css', tokenNames, coreLocalDefs),
      /Design token lint failed:[\s\S]*@layer layout/
    );
  });

  it('buildCss() emits routeStyles for home, about, case, and article and keeps main.css <= 95KB', () => {
    const tokens = JSON.parse(fs.readFileSync('src/tokens.json', 'utf8'));
    const { compiled, hash, coreLocalDefs, routeStyles } = buildCss(tokens);

    assert.match(hash, /^[0-9a-f]{8}$/);
    assert.ok(Buffer.byteLength(compiled, 'utf8') <= 95 * 1024);
    assert.ok(coreLocalDefs instanceof Set && coreLocalDefs.size > 0);
    // Opal structural CSS ships first (lowest precedence) so site rules always override it.
    assert.ok(compiled.includes('@layer opal,tokens,base,layout,components,utilities,labs;'));
    assert.ok(compiled.includes('@layer opal{'), 'main.css should include opal/structural.css');
    assert.ok(compiled.indexOf('@layer opal{') > 0 && compiled.includes('.sr-only'));

    for (const route of ['home', 'about', 'case', 'article']) {
      const entry = routeStyles[route];
      assert.ok(entry, `expected routeStyles.${route} to be generated`);
      assert.match(entry.hash, /^[0-9a-f]{8}$/);
      assert.ok(entry.bytes > 0);
      assert.ok(entry.compiled.includes('@layer opal,tokens,base,layout,components,utilities,labs;'));
    }
  });

  it('<ui-layout> emits matching route CSS links for object cssHash and stays backward compatible with string cssHash', () => {
    const routeSite = {
      site: {
        name: 'Josh Mateo',
        domain: 'https://joshmateo.com',
        author: 'Josh Mateo',
        defaultDescription: 'Product Design Leader.',
        favicon: '/media/favicon.png',
        gtagId: 'G-TEST1234',
        fallbackYear: 2026,
      },
      nav: [],
      footerNav: [],
      projects: [
        {
          slug: 'spotify-encore',
          label: 'Spotify Encore',
          tag: 'Spotify',
          role: 'Design Systems Lead',
          scope: 'Design System',
          href: '/work/spotify-encore.html',
        },
      ],
      articles: [
        {
          slug: 'blending-brand-and-product',
          title: 'Blending Brand and Product',
          category: 'Article',
          href: '/writing/blending-brand-and-product.html',
        },
      ],
      pages: {
        index: { url: '/', title: 'Home', ogTitle: 'Home', ogDescription: 'Home', ogImage: '/media/cover.png' },
        about: { url: '/about.html', title: 'About', ogTitle: 'About', ogDescription: 'About', ogImage: '/media/cover.png' },
        'spotify-encore': { url: '/work/spotify-encore.html', title: 'Spotify', ogTitle: 'Spotify', ogDescription: 'Spotify', ogImage: '/media/cover.png' },
        'blending-brand-and-product': { url: '/writing/blending-brand-and-product.html', title: 'Blending', ogTitle: 'Blending', ogDescription: 'Blending', ogImage: '/media/cover.png' },
        '404': { url: '/404.html', title: '404', ogTitle: '404', ogDescription: '404', ogImage: '/media/cover.png', noindex: true },
        'writing-index': { url: '/writing/', title: 'Writing', ogTitle: 'Writing', ogDescription: 'Writing', ogImage: '/media/cover.png' },
        'labs-index': { url: '/labs/', title: 'Labs', ogTitle: 'Labs', ogDescription: 'Labs', ogImage: '/media/cover.png' },
      },
    };

    const objectRegistry = createRegistry(
      routeSite,
      { main: 'main1111', home: 'home2222', about: 'abou3333', case: 'case4444', article: 'arti5555' },
      { core: 'core1111' }
    );

    const expectedByPage = [
      { tmpl: '<ui-layout page="index" mode="custom"><p>Home</p></ui-layout>', routeHref: '/styles/home.css?v=home2222' },
      { tmpl: '<ui-layout page="about" mode="custom"><p>About</p></ui-layout>', routeHref: '/styles/about.css?v=abou3333' },
      { tmpl: '<ui-layout page="spotify-encore" mode="case" headline="Encore"><p>Case</p></ui-layout>', routeHref: '/styles/case.css?v=case4444' },
      { tmpl: '<ui-layout page="blending-brand-and-product" mode="article"><p>Article</p></ui-layout>', routeHref: '/styles/article.css?v=arti5555' },
    ];

    for (const { tmpl, routeHref } of expectedByPage) {
      const html = renderTemplate(tmpl, objectRegistry);
      assert.ok(html.includes('<link rel="stylesheet" href="/styles/main.css?v=main1111">'));
      assert.ok(html.includes(`<link rel="stylesheet" href="${routeHref}">`));
    }

    for (const customPage of ['404', 'writing-index', 'labs-index']) {
      const html = renderTemplate(`<ui-layout page="${customPage}" mode="custom"><p>Custom</p></ui-layout>`, objectRegistry);
      assert.ok(html.includes('<link rel="stylesheet" href="/styles/main.css?v=main1111">'));
      assert.doesNotMatch(html, /\/styles\/(?:home|about|case|article)\.css/);
    }

    const legacyRegistry = createRegistry(routeSite, 'legacy12', { core: 'core1111' });
    const legacyHome = renderTemplate('<ui-layout page="index" mode="custom"><p>Home</p></ui-layout>', legacyRegistry);
    assert.ok(legacyHome.includes('<link rel="stylesheet" href="/styles/main.css?v=legacy12">'));
    assert.doesNotMatch(legacyHome, /\/styles\/home\.css/);
  });

  it('validateOutput() verifies route stylesheets and enforces infinite hover ban on non-index pages', () => {
    const validRoutes = new Set(['/', '/about.html']);
    const aboutHtml = `<!DOCTYPE html><html><head>
      <link rel="stylesheet" href="/styles/main.css?v=m1">
      <link rel="stylesheet" href="/styles/about.css?v=a1">
      <script src="/scripts/core.js?v=c1" defer></script>
    </head><body>
      <main id="main"><h1>About</h1></main>
    </body></html>`;

    assert.doesNotThrow(() =>
      validateOutput(
        aboutHtml,
        'about.html',
        validRoutes,
        ['/styles/main.css?v=m1', '/styles/about.css?v=a1'],
        ['/scripts/core.js?v=c1'],
        '.about-spine-item:hover { animation: lift 0.3s 1 forwards; }',
        { isLab: false }
      )
    );

    const htmlMissingRouteCss = aboutHtml.replace('<link rel="stylesheet" href="/styles/about.css?v=a1">', '');
    assert.throws(
      () =>
        validateOutput(
          htmlMissingRouteCss,
          'about.html',
          validRoutes,
          ['/styles/main.css?v=m1', '/styles/about.css?v=a1'],
          ['/scripts/core.js?v=c1'],
          ''
        ),
      /missing compiled stylesheet import \/styles\/about\.css\?v=a1/
    );

    assert.throws(
      () =>
        validateOutput(
          aboutHtml,
          'index.html',
          validRoutes,
          ['/styles/main.css?v=m1'],
          ['/scripts/core.js?v=c1'],
          ''
        ),
      /missing file on disk for \/styles\/about\.css/
    );

    assert.throws(
      () =>
        validateOutput(
          aboutHtml,
          'about.html',
          validRoutes,
          ['/styles/main.css?v=m1', '/styles/about.css?v=a1'],
          ['/scripts/core.js?v=c1'],
          '.about-spine-item:hover { animation: spin 1s infinite; }',
          { isLab: false }
        ),
      /infinite animation/i
    );

    assert.throws(
      () =>
        validateOutput(
          aboutHtml,
          'about.html',
          validRoutes,
          ['/styles/main.css?v=m1', '/styles/about.css?v=a1'],
          ['/scripts/core.js?v=c1'],
          '.next-card:is(:hover, :focus-visible) .next-glyph { animation: spin 1s infinite; }',
          { isLab: false }
        ),
      /infinite animation/i
    );
  });

  it('validateRouteCss() rejects @layer layout-custom, unclosed braces, and ignores color words or /* inside strings', () => {
    const known = new Set(['ink']);
    const safeCss = `
      @layer components {
        .tag::after { content: "red /* safe"; }
        .mark { background-image: url('/media/white-mark.svg'); color: var(--ink); }
      }
    `;
    assert.doesNotThrow(() => validateRouteCss(safeCss, 'src/styles/routes/home.css', known));

    assert.throws(
      () => validateRouteCss('@layer layout-custom { .a { color: var(--ink); } }', 'src/styles/routes/home.css', known),
      /Design token lint failed:[\s\S]*@layer layout \{ \.\.\. \} or @layer components \{ \.\.\. \}/
    );

    assert.throws(
      () => validateRouteCss('@layer layout { .a { color: var(--ink); }', 'src/styles/routes/home.css', known),
      /unclosed "\{"/
    );

    assert.throws(
      () => validateRouteCss('@layer components { .a { background: url("data:image/svg+xml;utf8,<svg fill=\'#ff0000\'/>"); } }', 'src/styles/routes/home.css', known),
      /hardcoded color/
    );
  });
});


describe('Learned Constraints hygiene cap (AGENTS.md section 6)', () => {
  it('repo files stay within the 15-bullet cap with dated bullets', () => {
    const { errors } = validateLearnedConstraints({
      'AGENTS.md': fs.readFileSync(new URL('../AGENTS.md', import.meta.url), 'utf8'),
      'design-system.md': fs.readFileSync(new URL('../.agents/rules/design-system.md', import.meta.url), 'utf8'),
    });
    assert.deepEqual(errors, []);
  });
  it('flags undated bullets and cap breaches', () => {
    const many = Array.from({ length: 16 }, (_, i) => `- [2026-01-01] rule ${i}`).join('\n');
    assert.equal(validateLearnedConstraints({ a: `### Learned Constraints\n${many}\n` }).errors.length, 1);
    assert.equal(validateLearnedConstraints({ a: '### Learned Constraints\n- no date\n' }).errors.length, 1);
  });
});

describe('Retroactive-audit gates', () => {
  it('flags root scrollbar styling but allows scoped rails', () => {
    assert.equal(findRootScrollbarRules('html { scrollbar-width: thin; }').length, 1);
    assert.equal(findRootScrollbarRules('body::-webkit-scrollbar { width: 4px; }').length, 1);
    assert.equal(findRootScrollbarRules('::-webkit-scrollbar { width: 4px; }').length, 1);
    assert.equal(findRootScrollbarRules('.media-grid--2 { scrollbar-width: thin; } .media-grid--2::-webkit-scrollbar { height: 2px; }').length, 0);
    assert.equal(findRootScrollbarRules('/* html { scrollbar-width: thin; } */ html { color: red; }').length, 0);
  });
  it('requires modulepreload for lab modules', () => {
    const script = '<script type="module" src="/labs/x/lab.js?v=1" data-lab-js></script>';
    assert.deepEqual(findMissingLabPreloads(`<head>${script}</head>`), ['/labs/x/lab.js?v=1']);
    assert.deepEqual(findMissingLabPreloads(`<head><link rel="modulepreload" href="/labs/x/lab.js?v=1">${script}</head>`), []);
  });
  it('requires hashed importmap before modulepreload and preloads active opal primitives', () => {
    const hashes = { 'carousel-rail': 'aaaa1111', dialog: 'bbbb2222' };
    const map = `<script type="importmap">{"imports":{"/scripts/opal/carousel-rail.js":"/scripts/opal/carousel-rail.js?v=aaaa1111","/scripts/opal/dialog.js":"/scripts/opal/dialog.js?v=bbbb2222"}}</script>`;
    const preloadRail = '<link rel="modulepreload" href="/scripts/opal/carousel-rail.js?v=aaaa1111">';
    assert.deepEqual(
      findOpalPreloadIssues(`<head>${map}${preloadRail}</head><body><div data-carousel="rail"></div></body>`, hashes),
      []
    );
    assert.ok(
      findOpalPreloadIssues(`<head>${preloadRail}${map}</head><body><div data-carousel="rail"></div></body>`, hashes)
        .some((e) => e.includes('before every <link rel="modulepreload">'))
    );
    assert.ok(
      findOpalPreloadIssues(`<head>${map}</head><body><dialog data-opal="dialog"></dialog></body>`, hashes)
        .some((e) => e.includes('missing <link rel="modulepreload"'))
    );
  });
});

describe('Learned-constraint gates (Tier 1)', () => {
  it('flags animation loops that read getBoundingClientRect every frame, inline or named', () => {
    assert.equal(findRectReadsInRaf('requestAnimationFrame(function loop() { const r = el.getBoundingClientRect(); requestAnimationFrame(loop); });').length, 1);
    assert.equal(findRectReadsInRaf('function tick(t) { const r = el.getBoundingClientRect(); requestAnimationFrame(tick); }\nrequestAnimationFrame(tick);').length, 1);
    assert.equal(findRectReadsInRaf('const tick = (t) => { const r = el.getBoundingClientRect(); requestAnimationFrame(tick); };\nrequestAnimationFrame(tick);').length, 1);
  });
  it('allows cached geometry, single-shot scroll throttles, and ignores comments', () => {
    assert.deepEqual(findRectReadsInRaf('function measure() { box = el.getBoundingClientRect(); }\nwindow.addEventListener("resize", measure);\nrequestAnimationFrame(function (t) { draw(box, t); });'), []);
    assert.deepEqual(findRectReadsInRaf('function spy() { top = el.getBoundingClientRect().top; }\nrequestAnimationFrame(spy);'), []);
    assert.deepEqual(findRectReadsInRaf('// requestAnimationFrame(function l() { el.getBoundingClientRect(); requestAnimationFrame(l); })\nrequestAnimationFrame(() => draw());'), []);
  });
  it('requires transform-box next to transform-origin on SVG children', () => {
    const svg = collectSvgClasses(['<div class="card"><svg class="root"><g class="ring"><rect class="bar"/></g></svg></div>']);
    assert.deepEqual([...svg].sort(), ['bar', 'ring']);
    assert.equal(findSvgTransformBoxGaps('.ring { transform-origin: 10px 10px; }', svg).length, 1);
    assert.equal(findSvgTransformBoxGaps('.glyph .bar { transform-origin: left center; }', svg).length, 1);
    assert.deepEqual(findSvgTransformBoxGaps('.ring { transform-box: view-box; transform-origin: 10px 10px; }', svg), []);
    assert.deepEqual(findSvgTransformBoxGaps('.glyph rect { transform-box: fill-box; }\n.glyph .bar { transform-origin: left center; }', svg), []);
    assert.deepEqual(findSvgTransformBoxGaps('.card { transform-origin: center; }', svg), []);
  });
  it('the real source tree satisfies both gates', async () => {
    const pathMod = await import('node:path');
    const { ROOT, SRC } = await import('../compiler/utils.mjs');
    const markupSources = [];
    const walkMarkup = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = pathMod.join(dir, entry.name);
        if (entry.isDirectory()) walkMarkup(full);
        else if (entry.name.endsWith('.html') || entry.name.endsWith('.mjs')) markupSources.push(fs.readFileSync(full, 'utf8'));
      }
    };
    walkMarkup(pathMod.join(SRC, 'pages'));
    walkMarkup(pathMod.join(ROOT, 'compiler', 'components'));
    assert.deepEqual(validateSourceConstraints(SRC, markupSources), []);
  });
});

describe('[data-unmanaged] escape hatch', () => {
  const tokenNames = new Set(['ink', 'bg']);
  const validRoutes = new Set(['/']);

  it('exempts flat, nested, and @media-wrapped [data-unmanaged] CSS while blocking prefix, pseudo-class, and comma smuggling', () => {
    const allowedCss = `
      @layer components {
        [data-unmanaged] .swatch { color: #ff00aa; background: rgba(10, 20, 30, 0.5); }
        [data-unmanaged="sandbox"] {
          .badge { border-color: orange; }
          @media (max-width: 680px) { .badge { color: #00ff88; } }
        }
        @media (max-width: 680px) {
          [data-unmanaged] .pill:is(:hover, :focus) { background: #112233; }
        }
      }
    `;
    assert.doesNotThrow(() => validateRouteCss(allowedCss, 'src/styles/routes/home.css', tokenNames));

    // Unrelated data-unmanaged-* attribute prefixes must not bypass literal-color lint
    assert.throws(
      () => validateRouteCss('@layer components { [data-unmanaged-other] .swatch { color: #ff00aa; } }', 'home.css', tokenNames),
      /hardcoded color/
    );

    // Functional pseudo-classes (:is, :not) cannot smuggle global selectors past lint
    assert.throws(
      () => validateRouteCss('@layer components { :is([data-unmanaged] .ok, .leaked) { color: #ff00aa; } }', 'home.css', tokenNames),
      /hardcoded color/
    );
    assert.throws(
      () => validateRouteCss('@layer components { :not([data-unmanaged]) { color: #ff00aa; } }', 'home.css', tokenNames),
      /hardcoded color/
    );

    // Comma-mixed selector cannot smuggle a non-unmanaged branch past literal-color lint
    assert.throws(
      () => validateRouteCss('@layer components { [data-unmanaged] .ok, .leaked { color: #ff00aa; } }', 'home.css', tokenNames),
      /hardcoded color/
    );

    // Undefined CSS custom properties still fail inside [data-unmanaged]
    assert.throws(
      () => validateRouteCss('@layer components { [data-unmanaged] .swatch { color: var(--nope); } }', 'home.css', tokenNames),
      /undefined CSS custom property "--nope"/
    );
  });

  it('exempts [data-unmanaged] selectors from infinite hover bans, ignores comments/strings, and enforces alt/noopener', () => {
    const baseHtml = `<!DOCTYPE html><html><head>
      <link rel="stylesheet" href="/styles/main.css?v=m1">
      <style>
        /* .commented:hover { animation: spin 1s infinite; } */
        [data-unmanaged] .demo:hover { content: "}"; animation: spin 1s infinite; }
      </style>
      <script src="/scripts/core.js?v=c1" defer></script>
    </head><body>
      <main id="main">
        <h1>Home</h1>
        <div data-unmanaged>
          <img src="/media/cover.png" alt="Demo" width="100" height="100" loading="lazy" decoding="async">
          <a href="https://example.com" target="_blank" rel="noopener noreferrer">Ext</a>
        </div>
      </main>
    </body></html>`;

    // Both inline <style> and compiledCss [data-unmanaged] hover rules (including braces inside quoted strings) are allowed
    assert.doesNotThrow(() =>
      validateOutput(
        baseHtml,
        'index.html',
        validRoutes,
        ['/styles/main.css?v=m1'],
        ['/scripts/core.js?v=c1'],
        '[data-unmanaged] .approach-row:hover { content: "}"; animation: spin 1s infinite; }',
        { isLab: false }
      )
    );

    // Comma-mixed, prefix, and :not() compiledCss selectors still fail
    for (const badRule of [
      '[data-unmanaged] .approach-row:hover, .approach-row:hover { animation: spin 1s infinite; }',
      '[data-unmanaged-other] .approach-row:hover { animation: spin 1s infinite; }',
      ':not([data-unmanaged]) .approach-row:hover { animation: spin 1s infinite; }',
    ]) {
      assert.throws(
        () =>
          validateOutput(
            baseHtml,
            'index.html',
            validRoutes,
            ['/styles/main.css?v=m1'],
            ['/scripts/core.js?v=c1'],
            badRule,
            { isLab: false }
          ),
        /infinite animation/i
      );
    }

    // A11y/security checks (alt, noopener) are never exempted inside [data-unmanaged]
    assert.throws(
      () =>
        validateOutput(
          baseHtml.replace('alt="Demo"', ''),
          'index.html',
          validRoutes,
          ['/styles/main.css?v=m1'],
          ['/scripts/core.js?v=c1'],
          '',
          { isLab: false }
        ),
      /empty alt/i
    );
    assert.throws(
      () =>
        validateOutput(
          baseHtml.replace('rel="noopener noreferrer"', ''),
          'index.html',
          validRoutes,
          ['/styles/main.css?v=m1'],
          ['/scripts/core.js?v=c1'],
          '',
          { isLab: false }
        ),
      /missing rel="noopener noreferrer"/i
    );
  });
});

describe('Markdown Content CMS (src/content/*.md)', () => {
  it('parses nested YAML maps, lists of maps, and multiline block scalars in parseFrontmatter()', () => {
    const raw = `---
name: "Josh Mateo"
hero:
  line1: "Shaping the"
  archWord: "architecture"
nav:
  - id: work
    label: "Work"
  - id: about
    label: "About"
summary: >-
  First folded line
  and second line.
---
Body prose.
`;
    const { data, body } = parseFrontmatter(raw, 'sample.md');
    assert.equal(data.name, 'Josh Mateo');
    assert.deepEqual(data.hero, { line1: 'Shaping the', archWord: 'architecture' });
    assert.deepEqual(data.nav, [
      { id: 'work', label: 'Work' },
      { id: 'about', label: 'About' },
    ]);
    assert.equal(data.summary, 'First folded line and second line.');
    assert.equal(body.trim(), 'Body prose.');
  });

  it('auto-detects PNG, JPEG, GIF, WebP, and SVG dimensions from public/media/', () => {
    assert.deepEqual(readImageDimensions('/media/cover.png'), { width: 1024, height: 576 });
    assert.deepEqual(readImageDimensions('/media/writing/blending-brand-and-product/02-hawkins-config.jpg'), { width: 1600, height: 900 });
    assert.deepEqual(readImageDimensions('/media/square/09-Add-To-Cart.gif'), { width: 1280, height: 900 });
    assert.deepEqual(readImageDimensions('/media/home/spotify-02.webp'), { width: 2368, height: 1332 });
    assert.deepEqual(readImageDimensions('/media/logos/spotify.svg'), { width: 512, height: 123 });
  });

  it('renders inline Markdown across em, serif-em, kw-callout, and external/internal links', () => {
    assert.equal(
      renderInlineMarkdown('Brand & *product* with **craft** and [Medium ↗](https://example.com) or [About](/about.html).'),
      'Brand &amp; <em>product</em> with <strong>craft</strong> and <a href="https://example.com" target="_blank" rel="noopener noreferrer">Medium ↗</a> or <a href="/about.html">About</a>.'
    );
    assert.equal(
      renderInlineMarkdown('Anyone can *generate*.', { emMode: 'serif-em' }),
      'Anyone can <em class="serif-em">generate</em>.'
    );
    assert.equal(
      renderInlineMarkdown('Skip the *rulebooks*.', { emMode: 'kw-callout' }),
      'Skip the <span class="kw-callout">rulebooks</span>.'
    );
  });

  it('compiles case study Markdown preserving inline <em> in lead, {bleed} gallery boundaries, and Mobile: overrides', () => {
    const md = `
## 01 / Context
Lead: Extending inventory *online* for sellers.

### Spread: Research {align=left}
Heading: Selling without friction.
Mobile: Custom short mobile summary override.

First desktop paragraph with details.

Second desktop paragraph with details.

![Cover](/media/cover.png){fig="FIG. 01"}

### Gallery {cols=2}
![One](/media/home/square.webp){fig="FIG. 02A"}
![Two](/media/home/amplify.webp){fig="FIG. 02B"}

![Full Bleed](/media/home/spotify-02.webp){bleed}
`;
    const uiHtml = compileCaseStudyMarkdown({ slug: 'square', headline: 'Test' }, md);
    assert.ok(uiHtml.includes('lead="Extending inventory <em>online</em> for sellers."'));
    assert.ok(uiHtml.includes('mobile-summary="Custom short mobile summary override."'));
    // {bleed} image must sit outside <ui-media-grid>
    const afterGrid = uiHtml.split('</ui-media-grid>')[1] || '';
    assert.ok(afterGrid.includes('<ui-media bleed="true" src="/media/home/spotify-02.webp" width="2368" height="1332" alt="Full Bleed" />'));
  });

  it('compiles article Markdown with auto image dimensions, notes, quotes, lists, and diagrams', () => {
    const md = `
![Cover alt](/media/cover.png "Visible caption"){wide hero}

::note[Originally on [Medium ↗](https://medium.com).]

Opening paragraph with *emphasis*.

> A clear point of view scales.

## First Section

1. Point one
2. Point two
`;
    const out = compileArticleMarkdown(md, 'demo-post');
    assert.ok(out.includes('<ui-article-figure wide="true" priority="high" src="/media/cover.png" width="1024" height="576" caption="Visible caption" alt="Cover alt" />'));
    assert.ok(out.includes('<p class="article-note">Originally on <a href="https://medium.com" target="_blank" rel="noopener noreferrer">Medium ↗</a>.</p>'));
    assert.ok(out.includes('<ui-article-quote>\n    A clear point of view scales.\n  </ui-article-quote>'));
    assert.ok(out.includes('<ui-article-section heading="First Section">'));
    assert.ok(out.includes('<ol>\n      <li>Point one</li>\n      <li>Point two</li>\n    </ol>'));
  });

  it('treats verbatimSha256 as opt-in and warn-only by default (never blocking casual edits)', () => {
    const html = '<main><article class="article-body"><p>Edited prose with <a href="https://example.com/orig">orig</a>.</p></article></main>';
    // 1. Omitted verbatimSha256: zero errors, zero warnings
    const unlocked = validateVerbatimArticles(
      { articles: [{ slug: 'post', externalHref: 'https://example.com/orig', verbatimSha256: '' }] },
      { post: html },
      { quiet: true }
    );
    assert.equal(unlocked.warnings.length, 0);

    // 2. Drifted verbatimSha256: returns warning without throwing by default
    const drifted = validateVerbatimArticles(
      { articles: [{ slug: 'post', externalHref: 'https://example.com/orig', verbatimSha256: 'deadbeef' }] },
      { post: html },
      { quiet: true }
    );
    assert.equal(drifted.warnings.length, 1);
    assert.match(drifted.warnings[0], /prose differs from opt-in verbatimSha256 lock/);

    // 3. Explicit strict mode throws
    assert.throws(
      () =>
        validateVerbatimArticles(
          { articles: [{ slug: 'post', externalHref: 'https://example.com/orig', verbatimSha256: 'deadbeef' }] },
          { post: html },
          { strict: true, quiet: true }
        ),
      /Verbatim article lint failed/
    );
  });

  it('honors data-mobile-summary overrides and never throws on short/casual prose in injectMobileEnhancements()', () => {
    const indexHtml = '<p class="cs-lead">Short casual punchline.</p><p class="cs-chap-copy" data-mobile-summary="Hand-tuned summary.">Long desktop chapter explanation.</p>';
    const enhanced = injectMobileEnhancements(indexHtml, 'index');
    assert.ok(enhanced.includes('<p class="cs-lead cs-mobile-summary">Short casual punchline.</p>'));
    assert.ok(enhanced.includes('<p class="cs-chap-copy cs-mobile-summary">Hand-tuned summary.</p>'));
  });

  it('rejects unreplaced <!--SLOT:*--> placeholders in validateOutput() and loads full site content', () => {
    const validRoutes = new Set(['/']);
    const slotHtml = `<!DOCTYPE html><html><head>
      <link rel="stylesheet" href="/styles/main.css?v=m1">
      <script src="/scripts/core.js?v=c1" defer></script>
    </head><body><main id="main"><h1>Home</h1><!--SLOT:missing-copy--></main></body></html>`;
    assert.throws(
      () => validateOutput(slotHtml, 'index.html', validRoutes, ['/styles/main.css?v=m1'], ['/scripts/core.js?v=c1'], ''),
      /unreplaced content slot "<!--SLOT:missing-copy-->"/
    );

    const { rawSiteData, caseStudies } = loadSiteContent();
    assert.equal(rawSiteData.site.name, 'Josh Mateo');
    assert.equal(caseStudies.length, 3);
  });
});
