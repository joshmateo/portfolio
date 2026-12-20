#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SRC, PUBLIC, DIST, read, write, escapeHtml } from './compiler/utils.mjs';
import { buildCss } from './compiler/tokens.mjs';
import { renderTemplate, createRegistry } from './compiler/components.mjs';
import { injectMobileEnhancements } from './compiler/condenser.mjs';
import { buildSitemap, buildRobots, buildLlmsTxt, buildLlmsFullTxt } from './compiler/seo.mjs';
import {
  validateOutput,
  validateNoEmDashes,
  validateVerbatimArticles,
  validateSocialMetadata,
} from './compiler/gates.mjs';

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

function checkByteBudgets(compiledCss, jsBundles) {
  const CSS_BUDGET_BYTES = 180 * 1024;
  const CORE_JS_BUDGET_BYTES = 45 * 1024;
  const MEDIA_BUDGET_BYTES = 600 * 1024;
  const cssBytes = Buffer.byteLength(compiledCss, 'utf8');
  const coreJsBytes = jsBundles.core?.bytes || 0;
  const fmtKb = (b) => `${(b / 1024).toFixed(1)} KB`;

  if (cssBytes > CSS_BUDGET_BYTES) {
    throw new Error(
      `CSS byte budget exceeded: dist/styles/main.css is ${fmtKb(cssBytes)} (limit ${fmtKb(CSS_BUDGET_BYTES)})`
    );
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
    jsBundles,
    cssLimit: CSS_BUDGET_BYTES,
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

function main() {
  const tokens = JSON.parse(read('src/tokens.json'));
  const siteData = JSON.parse(read('src/data/site.json'));
  validateSocialMetadata(siteData);

  const { compiled: compiledCss, hash: cssHash } = buildCss(tokens);

  const jsBundles = {};
  for (const name of ['core', 'home', 'about', 'case']) {
    const content = read(`src/scripts/${name}.js`);
    jsBundles[name] = {
      bytes: Buffer.byteLength(content, 'utf8'),
      hash: crypto.createHash('sha256').update(content).digest('hex').slice(0, 8),
    };
  }
  const jsHashes = Object.fromEntries(Object.entries(jsBundles).map(([k, v]) => [k, v.hash]));
  const projectSlugs = new Set((siteData.projects || []).map((p) => p.slug));

  const registry = createRegistry(siteData, cssHash, jsHashes);
  const validRoutes = new Set(Object.values(siteData.pages).map((p) => p.url));
  for (const p of Object.values(siteData.pages)) {
    validRoutes.add(`/${p.output}`);
  }

  // Ensure every template in src/pages/ (including work/ and writing/) is registered in site.json
  const registeredOutputs = new Set(Object.values(siteData.pages).map((p) => p.output));
  for (const rel of walkHtml(path.join(SRC, 'pages'))) {
    if (!registeredOutputs.has(rel)) {
      throw new Error(
        `Unregistered template src/pages/${rel} (add an entry with output "${rel}" to src/data/site.json or remove the file)`
      );
    }
  }

  // Render and validate every page in memory before writing any output (atomic build)
  const pageEntries = Object.entries(siteData.pages);
  const compiledPages = {};
  const pendingWrites = [['styles/main.css', compiledCss]];
  const allPageErrors = [];
  const activeOutputs = new Set(pageEntries.map(([, m]) => m.output));
  const seenLegacyPaths = new Set();

  for (const [key, meta] of pageEntries) {
    const srcRel = `src/pages/${meta.output}`;
    const srcHtml = read(srcRel);
    const declaredPage = srcHtml.match(/<ui-layout\b[^>]*\bpage="([^"]+)"/)?.[1];
    if (declaredPage !== key) {
      allPageErrors.push(
        `${srcRel}: <ui-layout page="${declaredPage}"> does not match page key "${key}"`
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
    const expectedScripts = [`/scripts/core.js?v=${jsHashes.core}`];
    if (routeBundle) expectedScripts.push(`/scripts/${routeBundle}.js?v=${jsHashes[routeBundle]}`);
    try {
      validateOutput(compiledHtml, meta.output, validRoutes, cssHash, expectedScripts, compiledCss);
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
          `SEO redirect conflict in site.json: legacyFrom "${legacyPath}" collides with an active page output.`
        );
        continue;
      }
      if (seenLegacyPaths.has(legacyPath)) {
        allPageErrors.push(
          `SEO redirect conflict in site.json: duplicate legacyFrom "${legacyPath}".`
        );
        continue;
      }
      seenLegacyPaths.add(legacyPath);

      const targetUrl = meta.url;
      const canonicalUrl = `${siteData.site.domain}${targetUrl}`;
      // Static-host permanent redirect: canonical + instant meta refresh + JS replace, WITHOUT noindex
      // (Google warns against mixing noindex with rel="canonical" or redirects).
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

  if (allPageErrors.length > 0) {
    throw new Error(allPageErrors.join('\n\n'));
  }

  validateVerbatimArticles(siteData, compiledPages);
  validateNoEmDashes(siteData, compiledPages);

  pendingWrites.push(['sitemap.xml', buildSitemap(siteData)]);
  pendingWrites.push(['robots.txt', buildRobots(siteData)]);
  pendingWrites.push(['llms.txt', buildLlmsTxt(siteData)]);
  pendingWrites.push(['llms-full.txt', buildLlmsFullTxt(siteData, compiledPages)]);

  const budgets = checkByteBudgets(compiledCss, jsBundles);

  // Stage complete build into a sibling temp directory, then swap atomically into dist/
  const distNext = `${DIST}-next`;
  const distPrev = `${DIST}-prev`;
  fs.rmSync(distNext, { recursive: true, force: true });
  fs.mkdirSync(distNext, { recursive: true });

  try {
    // Copy static passthrough files from public/ (CNAME, media/) and runtime scripts from src/scripts/
    const skipDotfiles = (src) => path.basename(src) !== '.DS_Store';
    if (fs.existsSync(PUBLIC)) {
      for (const entry of fs.readdirSync(PUBLIC)) {
        if (entry === '.DS_Store') continue;
        fs.cpSync(path.join(PUBLIC, entry), path.join(distNext, entry), {
          recursive: true,
          filter: skipDotfiles,
        });
      }
    }
    const scriptsSrc = path.join(SRC, 'scripts');
    if (fs.existsSync(scriptsSrc)) {
      fs.cpSync(scriptsSrc, path.join(distNext, 'scripts'), {
        recursive: true,
        filter: skipDotfiles,
      });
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

  console.log(
    `Built dist/ — styles/main.css (v=${cssHash}), ${pageEntries.length} HTML pages, ${seenLegacyPaths.size} legacy redirects, sitemap.xml, robots.txt, llms.txt, and llms-full.txt.`
  );
  const largestMedia = budgets.overBudgetMedia[0];
  const mediaNote = budgets.overBudgetMedia.length > 0
    ? `${budgets.overBudgetMedia.length}/${budgets.mediaCount} public/media files > ${budgets.fmtKb(budgets.mediaLimit)} (largest: ${largestMedia.rel} at ${budgets.fmtKb(largestMedia.size)})`
    : `all ${budgets.mediaCount} public/media files <= ${budgets.fmtKb(budgets.mediaLimit)}`;
  const jsSummary = ['core', 'home', 'about', 'case']
    .map((n) => (n === 'core'
      ? `core.js: ${budgets.fmtKb(budgets.jsBundles.core.bytes)} / ${budgets.fmtKb(budgets.coreJsLimit)}`
      : `${n}.js: ${budgets.fmtKb(budgets.jsBundles[n].bytes)}`))
    .join(', ');
  console.log(
    `Budgets — main.css: ${budgets.fmtKb(budgets.cssBytes)} / ${budgets.fmtKb(budgets.cssLimit)}, ${jsSummary}, media: ${mediaNote}.`
  );
}

main();
