#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SRC } from './utils.mjs';
import { loadSiteContent, loadWritingArticles } from './content.mjs';
import { createRegistry, renderTemplate } from './components.mjs';
import { extractArticleCopyText } from './gates.mjs';

const args = process.argv.slice(2);
const targetSlugIdx = args.indexOf('--slug');
const targetSlug = targetSlugIdx !== -1 ? args[targetSlugIdx + 1] : '';

const { rawSiteData } = loadSiteContent();
const articles = loadWritingArticles(rawSiteData);
const siteData = {
  ...rawSiteData,
  articles: articles.map((a) => a.articleMeta),
  pages: {
    ...rawSiteData.pages,
    ...Object.fromEntries(articles.map((a) => [a.slug, a.pageMeta])),
  },
};
const registry = createRegistry(siteData, 'rehash', { core: 'rehash', opal: {} });

let updated = 0;
for (const article of articles) {
  if (targetSlug && article.slug !== targetSlug) continue;
  const fullPath = path.join(SRC, '..', article.sourcePath);
  const raw = fs.readFileSync(fullPath, 'utf8');
  const hasLockLine = /^verbatimSha256\s*:/m.test(raw);
  if (!hasLockLine && !targetSlug) continue;

  const html = renderTemplate(article.body, registry);
  const copyText = extractArticleCopyText(html);
  const hash = crypto.createHash('sha256').update(copyText, 'utf8').digest('hex');

  let nextRaw = raw;
  if (hasLockLine) {
    nextRaw = raw.replace(/^verbatimSha256\s*:.*$/m, `verbatimSha256: "${hash}"`);
  } else {
    nextRaw = raw.replace(/\n---\n/, `\nverbatimSha256: "${hash}"\n---\n`);
  }

  if (nextRaw !== raw) {
    fs.writeFileSync(fullPath, nextRaw, 'utf8');
    console.log(`Updated verbatimSha256 in ${article.sourcePath} -> ${hash}`);
    updated += 1;
  } else {
    console.log(`Unchanged ${article.sourcePath} (${hash.slice(0, 12)}…)`);
  }
}

if (updated === 0 && targetSlug) {
  console.log(`No changes needed for slug "${targetSlug}".`);
}
