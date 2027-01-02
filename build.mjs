#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';
import { ROOT, SRC, PUBLIC, DIST, read, write, escapeHtml } from './compiler/utils.mjs';
import { buildCss } from './compiler/tokens.mjs';
import { renderTemplate, createRegistry } from './compiler/components.mjs';
import { injectMobileEnhancements } from './compiler/condenser.mjs';
import { parseFrontmatter, loadSiteContent, loadWritingArticles, loadLabs } from './compiler/content.mjs';
import {
  renderInlineMarkdown,
  compileCaseStudyMarkdown,
  compile404Markdown,
  injectHomeContent,
  injectAboutContent,
  injectLabsArchiveContent,
  injectLabStudyNotes,
} from './compiler/markdown.mjs';
import {
  buildSitemap,
  buildRobots,
  buildRss,
  buildArticleMarkdown,
  buildLlmsTxt,
  buildLlmsFullTxt,
} from './compiler/seo.mjs';
import {
  validateOutput,
  extractNowrapClasses,
  validateLabCss,
  validateNoEmDashes,
  validateVerbatimArticles,
  validateSocialMetadata,
  validateLearnedConstraints,
  validateSourceConstraints,
  LEARNED_CONSTRAINT_WARN_AT,
} from './compiler/gates.mjs';

const WRITING_PER_PAGE = 12;

function walkHtml(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkHtml(full, base));
    else if (entry.name.endsWith('.html')) {
      out.push(path.relative(base, full).split(path.sep).join('/'));
    }
  }
  return out;
}

function walkFiles(dir, base = dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.DS_Store') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, base));
    else out.push({ rel: path.relative(base, full).split(path.sep).join('/'), full, size: fs.statSync(full).size });
  }
  return out;
}

function checkByteBudgets(compiledCss, routeStyles, jsBundles) {
  const MAIN_CSS_BUDGET_BYTES = 95 * 1024;
  const PAGE_CSS_BUDGET_BYTES = 180 * 1024;
  const CORE_JS_BUDGET_BYTES = 45 * 1024;
  const MEDIA_BUDGET_BYTES = 600 * 1024;
  const cssBytes = Buffer.byteLength(compiledCss, 'utf8');
  const coreJsBytes = jsBundles.core?.bytes || 0;
  const fmtKb = (b) => `${(b / 1024).toFixed(1)} KB`;

  if (cssBytes > MAIN_CSS_BUDGET_BYTES) {
    throw new Error(
      `CSS byte budget exceeded: dist/styles/main.css is ${fmtKb(cssBytes)} (limit ${fmtKb(MAIN_CSS_BUDGET_BYTES)})`
    );
  }
  for (const [route, bundle] of Object.entries(routeStyles || {})) {
    const combined = cssBytes + (bundle?.bytes || 0);
    if (combined > PAGE_CSS_BUDGET_BYTES) {
      throw new Error(
        `Route CSS byte budget exceeded: main.css + ${route}.css is ${fmtKb(combined)} (limit ${fmtKb(PAGE_CSS_BUDGET_BYTES)})`
      );
    }
  }
  if (coreJsBytes > CORE_JS_BUDGET_BYTES) {
    throw new Error(
      `Core JS byte budget exceeded: dist/scripts/core.js is ${fmtKb(coreJsBytes)} (limit ${fmtKb(CORE_JS_BUDGET_BYTES)})`
    );
  }

  const mediaFiles = walkFiles(path.join(PUBLIC, 'media'));
  const overBudgetMedia = mediaFiles
    .filter((f) => f.size > MEDIA_BUDGET_BYTES)
    .sort((a, b) => b.size - a.size);

  return {
    cssBytes,
    routeStyles: routeStyles || {},
    jsBundles,
    cssLimit: MAIN_CSS_BUDGET_BYTES,
    pageCssLimit: PAGE_CSS_BUDGET_BYTES,
    coreJsLimit: CORE_JS_BUDGET_BYTES,
    mediaLimit: MEDIA_BUDGET_BYTES,
    mediaCount: mediaFiles.length,
    overBudgetMedia,
    fmtKb,
  };
}

function routeBundleForPage(key, projectSlugs) {
  if (key === 'index') return 'home';
  if (key === 'about') return 'about';
  if (projectSlugs.has(key)) return 'case';
  return null;
}

function routeStyleForPage(key, projectSlugs, articleSlugs) {
  if (key === 'index') return 'home';
  if (key === 'about') return 'about';
  if (projectSlugs.has(key)) return 'case';
  if (articleSlugs.has(key)) return 'article';
  return null;
}

function buildWritingArchiveTemplate(pageKey, pageItems, pageNum, totalPages, totalItems, archiveMeta = {}) {
  const startIdx = (pageNum - 1) * WRITING_PER_PAGE;
  const cards = pageItems
    .map((item) => {
      return `<ui-writing-card
              meta="${escapeHtml(item.cardMeta || item.meta || 'Article')}"
              glyph="${escapeHtml(item.glyph || item.slug || '')}"
              title="${escapeHtml(item.title)}"
              hook="${escapeHtml(item.summary || item.hook || '')}"
              href="${escapeHtml(item.href || '#')}"
              action="${escapeHtml(item.action || 'Read the article →')}"
              external="${item.external ? 'true' : 'false'}"
            />`;
    })
    .join('\n            ');

  const prevHref = pageNum === 2 ? '/writing/' : pageNum > 2 ? `/writing/page/${pageNum - 1}/` : '';
  const nextHref = pageNum < totalPages ? `/writing/page/${pageNum + 1}/` : '';
  const paginationHtml = totalPages > 1
    ? `
        <nav class="writing-pagination" aria-label="Writing archive pages" style="margin-top:40px;display:flex;gap:16px;align-items:center;">
          ${prevHref ? `<a class="t-mono-link" href="${prevHref}">← Newer</a>` : ''}
          <span class="t-eyebrow">Page ${pageNum} of ${totalPages}</span>
          ${nextHref ? `<a class="t-mono-link" href="${nextHref}">Older →</a>` : ''}
        </nav>`
    : '';

  const eyebrow = archiveMeta.eyebrow || 'Archive / Writing & Speaking';
  const headingLead = archiveMeta.headingLead || 'Writing &';
  const headingEm = archiveMeta.headingEm || 'Speaking';
  const subheadHtml = archiveMeta.subhead
    ? renderInlineMarkdown(archiveMeta.subhead)
    : 'Notes on design systems, brand-to-product craft, and leading teams at scale. <a href="/rss.xml">Subscribe via RSS</a>.';

  return `<ui-layout page="${escapeHtml(pageKey)}" mode="custom" active="writing">
  <header class="case-header">
    <div class="frame grid-12">
      <p class="case-header-eyebrow">${escapeHtml(eyebrow)}</p>
      <div class="case-header-title">
        <h1 class="case-display">${escapeHtml(headingLead)} <em>${escapeHtml(headingEm)}</em></h1>
        <p class="case-subhead">${subheadHtml}</p>
      </div>
    </div>
  </header>

  <section class="writing-section" id="writing-archive">
    <div class="frame grid-12">
      <div class="writing-rail">
        <h2 class="section-num">${String(totalItems).padStart(2, '0')} / Published</h2>
      </div>
      <div class="writing-list-wrap">
        <ol class="publication-grid">
          ${cards}
        </ol>${paginationHtml}
      </div>
    </div>
  </section>
</ui-layout>`;
}

function buildLabsIndexTemplate(publicLabs) {
  const listHtml = publicLabs.length > 0
    ? publicLabs
        .map((lab) => `<li><a href="${escapeHtml(lab.url)}">${escapeHtml(lab.title)}</a></li>`)
        .join('\n          ')
    : '<li>No public specimens published yet.</li>';

  return `<ui-layout page="labs-index" mode="custom">
  <header class="case-header">
    <div class="frame grid-12">
      <p class="case-header-eyebrow">Archive / Labs</p>
      <div class="case-header-title">
        <h1 class="case-display">Design <em>Labs</em></h1>
        <p class="case-subhead">Interactive experiments in optical geometry, layout systems, and design engineering.</p>
      </div>
    </div>
  </header>
  <section class="editorial-band" id="labs-archive">
    <div class="frame grid-12">
      <div class="split-rail"><p class="t-eyebrow">01 / Published</p></div>
      <div class="split-main">
        <p class="editorial-lead">Each specimen runs in an isolated CSS layer and ES module boundary.</p>
        <p class="editorial-body">Browse published experiments below.</p>
        <ul class="arrow-list">
          ${listHtml}
        </ul>
      </div>
    </div>
  </section>
</ui-layout>`;
}

function copyFileCow(src, dest) {
  try {
    fs.copyFileSync(src, dest, fs.constants.COPYFILE_FICLONE);
  } catch {
    fs.copyFileSync(src, dest);
  }
}

function copyTreeFast(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
      if (entry.name === '.DS_Store') continue;
      copyTreeFast(path.join(src, entry.name), path.join(dest, entry.name));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    copyFileCow(src, dest);
  }
}

function loadOpalPrimitives() {
  const pkgDir = path.dirname(fileURLToPath(import.meta.resolve('@joshmateo/opal/package.json')));
  const dir = path.join(pkgDir, 'primitives');
  const out = {};
  if (!fs.existsSync(dir)) return out;
  const names = fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  for (const name of names) {
    const file = path.join(dir, name, `${name}.js`);
    if (fs.existsSync(file)) {
      const content = fs.readFileSync(file, 'utf8');
      out[name] = {
        file,
        bytes: Buffer.byteLength(content, 'utf8'),
        hash: crypto.createHash('sha256').update(content).digest('hex').slice(0, 8),
      };
    }
  }
  return out;
}

// Ships each @joshmateo/opal primitive module to <dest>/<name>.js,
// loaded on demand via hashed <script type="importmap"> + <link rel="modulepreload">.
function copyOpalPrimitives(dest) {
  for (const [name, info] of Object.entries(loadOpalPrimitives())) {
    fs.mkdirSync(dest, { recursive: true });
    copyFileCow(info.file, path.join(dest, `${name}.js`));
  }
}

function ensureDevSymlink(target, linkPath) {
  try {
    const lst = fs.lstatSync(linkPath);
    if (lst.isSymbolicLink() && fs.readlinkSync(linkPath) === target) return;
    fs.rmSync(linkPath, { recursive: true, force: true });
  } catch {
    // linkPath does not exist yet
  }
  try {
    fs.symlinkSync(target, linkPath, 'dir');
  } catch {
    // Fallback if symlinking is unavailable on the host filesystem
    if (!fs.existsSync(linkPath)) copyTreeFast(target, linkPath);
  }
}

function build({ dev = false, quiet = false } = {}) {
  const tokens = JSON.parse(read('src/tokens.json'));
  const { rawSiteData, contentDocs, caseStudies } = loadSiteContent();

  // 1. Auto-discover folder-based articles (src/content/writing/<slug>/) and labs (src/labs/<slug>/)
  const discoveredArticles = loadWritingArticles(rawSiteData);
  const discoveredLabs = loadLabs(rawSiteData, contentDocs.labs);
  const publicLabs = discoveredLabs.filter((l) => !l.noindex);

  const defaultOg = rawSiteData.site?.defaultWritingOg || {
    ogImage: '/media/cover.png',
    ogImageWidth: 1344,
    ogImageHeight: 756,
    ogImageAlt: `${rawSiteData.site?.name || 'Josh Mateo'} portfolio cover`,
  };

  // Merge external speaking/writing entries from site.md with discovered folder articles
  const mergedWriting = [
    ...(rawSiteData.writing || []),
    ...discoveredArticles
      .filter((a) => !a.articleMeta.noindex)
      .map((a) => ({
        slug: a.slug,
        num: a.articleMeta.figure || '',
        figure: a.articleMeta.figure || '',
        title: a.articleMeta.title,
        meta: a.articleMeta.cardMeta,
        cardMeta: a.articleMeta.cardMeta,
        datePublished: a.articleMeta.datePublished,
        glyph: a.articleMeta.glyph,
        href: a.articleMeta.href,
        action: 'Read the article →',
        external: false,
        featured: a.articleMeta.featured,
        featuredOrder: a.articleMeta.featuredOrder,
        summary: a.articleMeta.summary,
        hook: a.articleMeta.hook,
        externalHref: a.articleMeta.externalHref,
        externalLabel: a.articleMeta.externalLabel,
        originalSource: a.articleMeta.originalSource,
        noindex: a.articleMeta.noindex,
      })),
  ].sort((a, b) => {
    const fa = a.featured ? 0 : 1;
    const fb = b.featured ? 0 : 1;
    if (fa !== fb) return fa - fb;
    if (a.featured && b.featured && (a.featuredOrder ?? 999) !== (b.featuredOrder ?? 999)) {
      return (a.featuredOrder ?? 999) - (b.featuredOrder ?? 999);
    }
    const da = a.datePublished || '';
    const db = b.datePublished || '';
    if (da !== db) return db.localeCompare(da);
    return (a.title || '').localeCompare(b.title || '');
  });

  // Archive ordering: newest first across all non-noindex writing & speaking items
  const archiveWriting = mergedWriting
    .filter((w) => !w.noindex)
    .slice()
    .sort((a, b) => (b.datePublished || '').localeCompare(a.datePublished || '') || (a.featuredOrder ?? 999) - (b.featuredOrder ?? 999));

  const totalWritingPages = Math.max(1, Math.ceil(archiveWriting.length / WRITING_PER_PAGE));

  // Build merged pages registry (single source of truth)
  const mergedPages = { ...rawSiteData.pages };
  const pageSources = new Map();
  const caseStudyByKey = new Map(caseStudies.map((cs) => [cs.pageKey, cs]));

  for (const [key, meta] of Object.entries(rawSiteData.pages)) {
    if (key === 'index' && contentDocs.home) {
      pageSources.set(key, {
        kind: 'content-slot',
        srcRel: 'src/content/home.md',
        html: injectHomeContent(read('src/pages/index.html'), contentDocs.home, rawSiteData.projects),
        isLab: false,
      });
    } else if (key === 'about' && contentDocs.about) {
      pageSources.set(key, {
        kind: 'content-slot',
        srcRel: 'src/content/about.md',
        html: injectAboutContent(read('src/pages/about.html'), contentDocs.about),
        isLab: false,
      });
    } else if (key === '404' && contentDocs.notFound) {
      pageSources.set(key, {
        kind: 'markdown-page',
        srcRel: 'src/content/404.md',
        html: compile404Markdown(contentDocs.notFound.data, contentDocs.notFound.body),
        isLab: false,
      });
    } else if (caseStudyByKey.has(key)) {
      const cs = caseStudyByKey.get(key);
      pageSources.set(key, {
        kind: 'case-study',
        srcRel: cs.sourcePath,
        html: compileCaseStudyMarkdown(cs.frontmatter, cs.body),
        isLab: false,
      });
    } else {
      pageSources.set(key, { kind: 'static', srcRel: `src/pages/${meta.output}`, isLab: false });
    }
  }

  for (const article of discoveredArticles) {
    if (mergedPages[article.slug]) {
      throw new Error(`Duplicate page key "${article.slug}" between site pages and ${article.sourcePath}`);
    }
    mergedPages[article.slug] = article.pageMeta;
    pageSources.set(article.slug, {
      kind: 'article',
      srcRel: article.sourcePath,
      html: article.body,
      article,
      isLab: false,
    });
  }

  // Paginated /writing/ archive pages (12 items per page)
  for (let p = 1; p <= totalWritingPages; p++) {
    const pageKey = p === 1 ? 'writing-index' : `writing-page-${p}`;
    const output = p === 1 ? 'writing/index.html' : `writing/page/${p}/index.html`;
    const url = p === 1 ? '/writing/' : `/writing/page/${p}/`;
    const slice = archiveWriting.slice((p - 1) * WRITING_PER_PAGE, p * WRITING_PER_PAGE);
    const titleSuffix = p === 1 ? '' : ` (Page ${p})`;
    const pageTitle = `Writing${titleSuffix} | ${rawSiteData.site.name}`;
    const description = p === 1
      ? `Articles and speaking by ${rawSiteData.site.name} on design systems, brand-to-product craft, and product design leadership.`
      : `Page ${p} of articles and speaking by ${rawSiteData.site.name} on design systems and product design leadership.`;

    mergedPages[pageKey] = {
      output,
      url,
      title: pageTitle,
      description,
      ogTitle: pageTitle,
      ogDescription: description,
      ogImage: defaultOg.ogImage,
      ogImageWidth: defaultOg.ogImageWidth,
      ogImageHeight: defaultOg.ogImageHeight,
      ogImageAlt: defaultOg.ogImageAlt,
      usesDefaultOgImage: true,
      excludeFromLlmsFull: true,
      sitemapPriority: p === 1 ? '0.7' : '0.5',
    };
    pageSources.set(pageKey, {
      kind: 'generated',
      srcRel: `<generated:${output}>`,
      html: buildWritingArchiveTemplate(
        pageKey,
        slice,
        p,
        totalWritingPages,
        archiveWriting.length,
        rawSiteData.site.writingArchive || {}
      ),
      isLab: false,
    });
  }

  // /labs/index.html: use custom src/labs/index.html (+ isolated labs-home.css/js) if present,
  // otherwise fall back to the lightweight generated Labs catalogue.
  const customLabsHtmlPath = path.join(SRC, 'labs', 'index.html');
  const customLabsCssPath = path.join(SRC, 'labs', 'labs-home.css');
  const customLabsJsPath = path.join(SRC, 'labs', 'labs-home.js');
  const labsRouterPath = path.join(SRC, 'labs', 'labs-router.js');
  const hasLabsRouter = fs.existsSync(labsRouterPath);
  const rawLabsRouter = hasLabsRouter ? fs.readFileSync(labsRouterPath, 'utf8') : '';
  const labsRouterHash = hasLabsRouter
    ? crypto.createHash('sha256').update(rawLabsRouter).digest('hex').slice(0, 8)
    : '';
  const labsRouterHref = hasLabsRouter ? `/labs/labs-router.js?v=${labsRouterHash}` : '';

  if (fs.existsSync(customLabsHtmlPath)) {
    const rawCustomLabs = fs.readFileSync(customLabsHtmlPath, 'utf8');
    const { data: rawLabsFm, body: labsBody } = parseFrontmatter(rawCustomLabs, 'src/labs/index.html');
    const labsFm = { ...rawLabsFm, ...(contentDocs.labs?.data || {}) };
    const hydratedLabsBody = injectLabsArchiveContent(labsBody.trim(), contentDocs.labs);
    const hasHomeCss = fs.existsSync(customLabsCssPath);
    const hasHomeJs = fs.existsSync(customLabsJsPath);
    const rawHomeCss = hasHomeCss ? fs.readFileSync(customLabsCssPath, 'utf8') : '';
    const rawHomeJs = hasHomeJs ? fs.readFileSync(customLabsJsPath, 'utf8') : '';
    const scopedHomeCss = hasHomeCss
      ? `/* GENERATED BY build.mjs (isolated labs landing stylesheet) */\n@layer labs {\n${rawHomeCss.trim()}\n}\n`
      : '';
    const homeCssHash = hasHomeCss ? crypto.createHash('sha256').update(scopedHomeCss).digest('hex').slice(0, 8) : '';
    const homeJsHash = hasHomeJs ? crypto.createHash('sha256').update(rawHomeJs).digest('hex').slice(0, 8) : '';
    const labsNoindex = Boolean(labsFm.noindex) || Boolean(labsFm.draft) || publicLabs.length === 0;
    const labsTitle = labsFm.pageTitle || `${labsFm.title || 'Labs'} | ${rawSiteData.site.name}`;
    const labsDesc = labsFm.description || `Interactive frontend, motion, and design system experiments by ${rawSiteData.site.name}.`;

    mergedPages['labs-index'] = {
      output: 'labs/index.html',
      url: '/labs/',
      title: labsTitle,
      description: labsDesc,
      ogTitle: labsFm.ogTitle || labsTitle,
      ogDescription: labsFm.ogDescription || labsDesc,
      ogImage: labsFm.ogImage || defaultOg.ogImage,
      ogImageWidth: labsFm.ogImageWidth || defaultOg.ogImageWidth,
      ogImageHeight: labsFm.ogImageHeight || defaultOg.ogImageHeight,
      ogImageAlt: labsFm.ogImageAlt || defaultOg.ogImageAlt,
      usesDefaultOgImage: !labsFm.ogImage,
      excludeFromLlmsFull: true,
      sitemapPriority: '0.7',
      labCssHref: hasHomeCss ? `/labs/labs-home.css?v=${homeCssHash}` : '',
      labJsHref: hasHomeJs ? `/labs/labs-home.js?v=${homeJsHash}` : '',
      labRouterHref: labsRouterHref,
      ...(labsNoindex ? { noindex: true } : {}),
    };
    pageSources.set('labs-index', {
      kind: 'labs-home',
      srcRel: 'src/labs/index.html',
      html: hydratedLabsBody,
      isLab: true,
      labsHome: {
        hasCss: hasHomeCss,
        hasJs: hasHomeJs,
        rawCss: rawHomeCss,
        scopedCss: scopedHomeCss,
        rawJs: rawHomeJs,
      },
    });
  } else {
    mergedPages['labs-index'] = {
      output: 'labs/index.html',
      url: '/labs/',
      title: `Labs | ${rawSiteData.site.name}`,
      description: `Interactive frontend, motion, and design system experiments by ${rawSiteData.site.name}.`,
      ogTitle: `Labs | ${rawSiteData.site.name}`,
      ogDescription: `Interactive frontend, motion, and design system experiments by ${rawSiteData.site.name}.`,
      ogImage: defaultOg.ogImage,
      ogImageWidth: defaultOg.ogImageWidth,
      ogImageHeight: defaultOg.ogImageHeight,
      ogImageAlt: defaultOg.ogImageAlt,
      usesDefaultOgImage: true,
      excludeFromLlmsFull: true,
      sitemapPriority: '0.7',
      ...(publicLabs.length === 0 ? { noindex: true } : {}),
    };
    pageSources.set('labs-index', {
      kind: 'generated',
      srcRel: '<generated:labs/index.html>',
      html: buildLabsIndexTemplate(publicLabs),
      isLab: false,
    });
  }

  // Register each isolated lab under lab:<slug>
  for (const lab of discoveredLabs) {
    const pageKey = `lab:${lab.slug}`;
    mergedPages[pageKey] = {
      ...lab.pageMeta,
      labCssHref: lab.hasCss ? `/labs/${lab.slug}/lab.css?v=${lab.cssHash}` : '',
      labJsHref: lab.hasJs ? `/labs/${lab.slug}/lab.js?v=${lab.jsHash}` : '',
      labRouterHref: labsRouterHref,
      excludeFromLlmsFull: true,
    };
    pageSources.set(pageKey, {
      kind: 'lab',
      srcRel: `src/labs/${lab.slug}/index.html`,
      html: injectLabStudyNotes(lab.body, lab.dossier),
      lab,
      isLab: true,
    });
  }

  const siteData = {
    ...rawSiteData,
    articles: discoveredArticles.map((a) => a.articleMeta),
    writing: mergedWriting,
    labs: discoveredLabs,
    pages: mergedPages,
  };

  validateSocialMetadata(siteData);

  const { compiled: compiledCss, hash: cssHash, tokenNames, themeColors, routeStyles = {} } = buildCss(tokens);
  const cssHashes = {
    main: cssHash,
    ...Object.fromEntries(Object.entries(routeStyles).map(([k, v]) => [k, v.hash])),
  };
  const nowrapByStyle = {
    main: extractNowrapClasses(compiledCss),
    ...Object.fromEntries(
      Object.entries(routeStyles).map(([k, v]) => [k, extractNowrapClasses(`${compiledCss}\n${v.compiled}`)])
    ),
  };

  const jsBundles = {};
  for (const name of ['core', 'home', 'about', 'case']) {
    const content = read(`src/scripts/${name}.js`);
    jsBundles[name] = {
      bytes: Buffer.byteLength(content, 'utf8'),
      hash: crypto.createHash('sha256').update(content).digest('hex').slice(0, 8),
    };
  }
  const opalPrimitives = loadOpalPrimitives();
  const opalHashes = Object.fromEntries(Object.entries(opalPrimitives).map(([k, v]) => [k, v.hash]));
  const jsHashes = {
    ...Object.fromEntries(Object.entries(jsBundles).map(([k, v]) => [k, v.hash])),
    opal: opalHashes,
  };
  const projectSlugs = new Set((siteData.projects || []).map((p) => p.slug));
  const articleSlugs = new Set(discoveredArticles.map((a) => a.slug));

  const registry = createRegistry(siteData, cssHashes, jsHashes, themeColors);
  const validRoutes = new Set(Object.values(siteData.pages).map((p) => p.url));
  for (const p of Object.values(siteData.pages)) {
    validRoutes.add(`/${p.output}`);
  }

  // Ensure every template in src/pages/ is registered in src/content/
  const registeredStaticOutputs = new Set(Object.values(rawSiteData.pages).map((p) => p.output));
  for (const rel of walkHtml(path.join(SRC, 'pages'))) {
    if (!registeredStaticOutputs.has(rel)) {
      throw new Error(
        `Unregistered template src/pages/${rel} (add a content entry with output "${rel}" under src/content/)`
      );
    }
  }

  // Render and validate every page in memory before writing any output (atomic build)
  const pageEntries = Object.entries(siteData.pages);
  const compiledPages = {};
  const pendingWrites = [
    ['styles/main.css', compiledCss],
    ...Object.entries(routeStyles).map(([name, bundle]) => [`styles/${name}.css`, bundle.compiled]),
  ];
  const allPageErrors = [];
  const activeOutputs = new Set(pageEntries.map(([, m]) => m.output));
  const seenLegacyPaths = new Set();

  for (const [key, meta] of pageEntries) {
    const srcInfo = pageSources.get(key);
    const srcHtml = srcInfo.kind === 'static' ? read(srcInfo.srcRel) : srcInfo.html;
    for (const sm of srcHtml.matchAll(/<!--SLOT:([a-zA-Z0-9_-]+)-->/g)) {
      allPageErrors.push(`${srcInfo.srcRel}: unreplaced content slot "<!--SLOT:${sm[1]}-->"`);
    }
    const declaredPage = srcHtml.match(/<ui-layout\b[^>]*\bpage="([^"]+)"/)?.[1];
    if (declaredPage !== key) {
      allPageErrors.push(
        `${srcInfo.srcRel}: <ui-layout page="${declaredPage}"> does not match page key "${key}"`
      );
    }
    const rendered = renderTemplate(srcHtml, registry);
    // Strip whole-line internal template comments while keeping the top generated banner and inline spacing
    const strippedHtml = rendered.replace(
      /^[ \t]*<!--(?! GENERATED BY build\.mjs)[\s\S]*?-->[ \t]*\r?\n/gm,
      ''
    );
    const compiledHtml = injectMobileEnhancements(strippedHtml, key);
    const routeBundle = routeBundleForPage(key, projectSlugs);
    const routeStyle = routeStyleForPage(key, projectSlugs, articleSlugs);
    const expectedStyles = [`/styles/main.css?v=${cssHash}`];
    if (routeStyle && routeStyles[routeStyle]) {
      expectedStyles.push(`/styles/${routeStyle}.css?v=${routeStyles[routeStyle].hash}`);
    }
    const pageCompiledCss = routeStyle && routeStyles[routeStyle]
      ? `${compiledCss}\n${routeStyles[routeStyle].compiled}`
      : compiledCss;
    const expectedScripts = [`/scripts/core.js?v=${jsHashes.core}`];
    if (routeBundle) expectedScripts.push(`/scripts/${routeBundle}.js?v=${jsHashes[routeBundle]}`);
    if (meta.labRouterHref) expectedScripts.push(meta.labRouterHref);
    if (meta.labJsHref) expectedScripts.push(meta.labJsHref);

    // Guarantee zero lab JS/CSS bleed onto any non-lab page (core pages and /labs/ index)
    if (srcInfo.kind !== 'lab' && /\/labs\/[^"']+\/lab\.(?:css|js)/i.test(compiledHtml)) {
      allPageErrors.push(`${meta.output}: lab JS/CSS leaked onto non-lab page`);
    }

    if (srcInfo.isLab && srcInfo.lab?.hasCss) {
      try {
        validateLabCss(srcInfo.lab.rawCss, `src/labs/${srcInfo.lab.slug}/lab.css`, tokenNames);
      } catch (err) {
        allPageErrors.push(err.message);
      }
      pendingWrites.push([`labs/${srcInfo.lab.slug}/lab.css`, srcInfo.lab.scopedCss]);
    }
    if (srcInfo.isLab && srcInfo.lab?.hasJs) {
      pendingWrites.push([`labs/${srcInfo.lab.slug}/lab.js`, srcInfo.lab.rawJs]);
    }
    if (srcInfo.kind === 'labs-home' && srcInfo.labsHome?.hasCss) {
      try {
        validateLabCss(srcInfo.labsHome.rawCss, 'src/labs/labs-home.css', tokenNames);
      } catch (err) {
        allPageErrors.push(err.message);
      }
      pendingWrites.push(['labs/labs-home.css', srcInfo.labsHome.scopedCss]);
    }
    if (srcInfo.kind === 'labs-home' && srcInfo.labsHome?.hasJs) {
      pendingWrites.push(['labs/labs-home.js', srcInfo.labsHome.rawJs]);
    }

    try {
      validateOutput(compiledHtml, meta.output, validRoutes, expectedStyles, expectedScripts, pageCompiledCss, {
        isLab: srcInfo.isLab,
        nowrapClasses: nowrapByStyle[routeStyle || 'main'],
        cssLabel: routeStyle && routeStyles[routeStyle] ? `styles/main.css + styles/${routeStyle}.css` : 'styles/main.css',
        opalHashes,
      });
    } catch (err) {
      allPageErrors.push(err.message);
    }
    pendingWrites.push([meta.output, compiledHtml]);
    compiledPages[key] = compiledHtml;

    const legacyPaths = Array.isArray(meta.legacyFrom)
      ? meta.legacyFrom
      : meta.legacyFrom
        ? [meta.legacyFrom]
        : [];

    for (const legacyPath of legacyPaths) {
      if (activeOutputs.has(legacyPath)) {
        allPageErrors.push(
          `SEO redirect conflict: legacyFrom "${legacyPath}" collides with an active page output.`
        );
        continue;
      }
      if (seenLegacyPaths.has(legacyPath)) {
        allPageErrors.push(
          `SEO redirect conflict: duplicate legacyFrom "${legacyPath}".`
        );
        continue;
      }
      seenLegacyPaths.add(legacyPath);

      const targetUrl = meta.url;
      const canonicalUrl = `${siteData.site.domain}${targetUrl}`;
      // Static-host permanent redirect: canonical + instant meta refresh + JS replace, WITHOUT noindex
      const redirectHtml = `<!DOCTYPE html>
<!-- GENERATED BY build.mjs - DO NOT EDIT DIRECTLY -->
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta http-equiv="refresh" content="0; url=${escapeHtml(canonicalUrl)}">
  <script>window.location.replace(${JSON.stringify(targetUrl)} + window.location.search + window.location.hash);</script>
  <title>Redirecting to ${escapeHtml(meta.title)}</title>
</head>
<body>
  <p>Redirecting to <a href="${escapeHtml(canonicalUrl)}">${escapeHtml(meta.title)}</a>…</p>
</body>
</html>
`;
      if (/<meta[^>]+name="robots"[^>]+noindex/i.test(redirectHtml)) {
        allPageErrors.push(
          `SEO redirect error on ${legacyPath}: redirect stubs must not emit noindex.`
        );
      }
      pendingWrites.push([legacyPath, redirectHtml]);
    }
  }

  allPageErrors.push(...validateSourceConstraints(SRC, Object.values(compiledPages)));

  if (allPageErrors.length > 0) {
    throw new Error(allPageErrors.join('\n\n'));
  }

  validateVerbatimArticles(siteData, compiledPages);
  validateNoEmDashes(siteData, compiledPages);

  // Per-article Markdown siblings (/writing/<slug>.md)
  let articleMdCount = 0;
  for (const article of discoveredArticles) {
    if (article.articleMeta.noindex) continue;
    const md = buildArticleMarkdown(article.articleMeta, compiledPages[article.slug], siteData);
    pendingWrites.push([`writing/${article.slug}.md`, md]);
    articleMdCount++;
  }

  const rssXml = buildRss(siteData);
  const llmsFullTxt = buildLlmsFullTxt(siteData, compiledPages);
  pendingWrites.push(['rss.xml', rssXml]);
  pendingWrites.push(['sitemap.xml', buildSitemap(siteData)]);
  pendingWrites.push(['robots.txt', buildRobots(siteData)]);
  pendingWrites.push(['llms.txt', buildLlmsTxt(siteData)]);
  pendingWrites.push(['llms-full.txt', llmsFullTxt]);

  // Emit shared labs AJAX transition router when present
  if (hasLabsRouter) {
    pendingWrites.push(['labs/labs-router.js', rawLabsRouter]);
  }

  // Emit per-lab author-curated specimens.json files when present
  for (const lab of discoveredLabs) {
    const specPath = path.join(SRC, 'labs', lab.slug, 'specimens.json');
    if (fs.existsSync(specPath)) {
      pendingWrites.push([`labs/${lab.slug}/specimens.json`, fs.readFileSync(specPath, 'utf8')]);
    }
  }

  const budgets = checkByteBudgets(compiledCss, routeStyles, jsBundles);

  if (dev) {
    // Fast dev inner-loop: symlink large static dirs (media/, fonts/) and write compiled files in-place
    fs.mkdirSync(DIST, { recursive: true });
    if (fs.existsSync(PUBLIC)) {
      for (const entry of fs.readdirSync(PUBLIC)) {
        if (entry === '.DS_Store') continue;
        const srcEntry = path.join(PUBLIC, entry);
        const destEntry = path.join(DIST, entry);
        if (entry === 'media' || entry === 'fonts') {
          ensureDevSymlink(srcEntry, destEntry);
        } else {
          copyTreeFast(srcEntry, destEntry);
        }
      }
    }
    const scriptsSrc = path.join(SRC, 'scripts');
    if (fs.existsSync(scriptsSrc)) {
      copyTreeFast(scriptsSrc, path.join(DIST, 'scripts'));
    }
    copyOpalPrimitives(path.join(DIST, 'scripts', 'opal'));
    for (const lab of discoveredLabs) {
      if (!lab.lib) continue;
      const libSrc = path.join(SRC, 'lib', lab.lib);
      if (fs.existsSync(libSrc)) {
        copyTreeFast(libSrc, path.join(DIST, 'labs', lab.slug, 'engine'));
      }
    }
    for (const [relPath, content] of pendingWrites) {
      write(relPath, content, DIST);
    }
  } else {
    // Production atomic build: stage into sibling temp directory using APFS CoW, then swap into dist/
    const distNext = `${DIST}-next`;
    const distPrev = `${DIST}-prev`;
    fs.rmSync(distNext, { recursive: true, force: true });
    fs.mkdirSync(distNext, { recursive: true });

    try {
      if (fs.existsSync(PUBLIC)) {
        for (const entry of fs.readdirSync(PUBLIC)) {
          if (entry === '.DS_Store') continue;
          copyTreeFast(path.join(PUBLIC, entry), path.join(distNext, entry));
        }
      }
      const scriptsSrc = path.join(SRC, 'scripts');
      if (fs.existsSync(scriptsSrc)) {
        copyTreeFast(scriptsSrc, path.join(distNext, 'scripts'));
      }
      copyOpalPrimitives(path.join(distNext, 'scripts', 'opal'));
      for (const lab of discoveredLabs) {
        if (!lab.lib) continue;
        const libSrc = path.join(SRC, 'lib', lab.lib);
        if (fs.existsSync(libSrc)) {
          copyTreeFast(libSrc, path.join(distNext, 'labs', lab.slug, 'engine'));
        }
      }

      for (const [relPath, content] of pendingWrites) {
        write(relPath, content, distNext);
      }
    } catch (err) {
      fs.rmSync(distNext, { recursive: true, force: true });
      throw err;
    }

    fs.rmSync(distPrev, { recursive: true, force: true });
    const hadDist = fs.existsSync(DIST);
    if (hadDist) fs.renameSync(DIST, distPrev);
    try {
      fs.renameSync(distNext, DIST);
    } catch (err) {
      if (hadDist && !fs.existsSync(DIST) && fs.existsSync(distPrev)) {
        fs.renameSync(distPrev, DIST);
      }
      throw err;
    }
    fs.rmSync(distPrev, { recursive: true, force: true });
  }

  if (!quiet) {
    const routeCssLabel = Object.keys(routeStyles).length > 0
      ? `, route CSS: ${Object.keys(routeStyles).map((k) => `${k}.css (v=${routeStyles[k].hash})`).join(', ')}`
      : '';
    console.log(
      `Built dist/ — styles/main.css (v=${cssHash})${routeCssLabel}, ${pageEntries.length} HTML pages (${discoveredArticles.length} articles, ${discoveredLabs.length} labs), ${articleMdCount} article .md files, ${seenLegacyPaths.size} legacy redirects, rss.xml, sitemap.xml, robots.txt, llms.txt, and llms-full.txt (${budgets.fmtKb(Buffer.byteLength(llmsFullTxt, 'utf8'))}).`
    );
    const largestMedia = budgets.overBudgetMedia[0];
    const mediaNote = budgets.overBudgetMedia.length > 0
      ? `${budgets.overBudgetMedia.length}/${budgets.mediaCount} public/media files > ${budgets.fmtKb(budgets.mediaLimit)} (largest: ${largestMedia.rel} at ${budgets.fmtKb(largestMedia.size)})`
      : `all ${budgets.mediaCount} public/media files <= ${budgets.fmtKb(budgets.mediaLimit)}`;
    const routeCssSummary = Object.entries(budgets.routeStyles)
      .map(([n, b]) => `${n}.css: ${budgets.fmtKb(b.bytes)} (${budgets.fmtKb(budgets.cssBytes + b.bytes)} / ${budgets.fmtKb(budgets.pageCssLimit)})`)
      .join(', ');
    const jsSummary = ['core', 'home', 'about', 'case']
      .map((n) => (n === 'core'
        ? `core.js: ${budgets.fmtKb(budgets.jsBundles.core.bytes)} / ${budgets.fmtKb(budgets.coreJsLimit)}`
        : `${n}.js: ${budgets.fmtKb(budgets.jsBundles[n].bytes)}`))
      .join(', ');
    console.log(
      `Budgets — main.css: ${budgets.fmtKb(budgets.cssBytes)} / ${budgets.fmtKb(budgets.cssLimit)}${routeCssSummary ? `, ${routeCssSummary}` : ''}, ${jsSummary}, media: ${mediaNote}.`
    );

    // Non-failing hygiene warning (AGENTS.md section 6). The hard check lives in `npm test`.
    {
      const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
      const lc = validateLearnedConstraints({
        'AGENTS.md': read('AGENTS.md'),
        '.agents/rules/design-system.md': read('.agents/rules/design-system.md'),
      });
      if (lc.errors.length || lc.total >= LEARNED_CONSTRAINT_WARN_AT) {
        console.warn(`⚠ Learned Constraints: ${lc.total}/15 bullets. Graduate recurring patterns to Tier 1 or prune gated ones.`);
        lc.errors.forEach((e) => console.warn(`  - ${e}`));
      }
    }
  }
  return { cssHash, routeCssHashes: Object.fromEntries(Object.entries(routeStyles).map(([k, v]) => [k, v.hash])), pageCount: pageEntries.length };
}

export { build };

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  build();
}
