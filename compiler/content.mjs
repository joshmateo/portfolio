import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SRC } from './utils.mjs';

// ---------------------------------------------------------------------------
// Zero-dependency Frontmatter Parser (YAML-subset + inline JSON values)
// ---------------------------------------------------------------------------
function parseScalar(raw) {
  const s = raw.trim();
  if (s === '') return '';
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null') return null;
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return Number(s);
  if ((s.startsWith('[') && s.endsWith(']')) || (s.startsWith('{') && s.endsWith('}'))) {
    try {
      return JSON.parse(s);
    } catch (err) {
      throw new Error(`Invalid JSON value in frontmatter: ${s} (${err.message})`);
    }
  }
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    if (s.startsWith('"')) {
      try {
        return JSON.parse(s);
      } catch {
        return s.slice(1, -1);
      }
    }
    return s.slice(1, -1).replace(/\\'/g, "'");
  }
  return s;
}

function parseFrontmatter(source, fileLabel = '<memory>') {
  const normalized = String(source).replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { data: {}, body: normalized };
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  const endEof = endIdx === -1 && normalized.endsWith('\n---') ? normalized.length - 4 : -1;
  const closePos = endIdx !== -1 ? endIdx : endEof;
  if (closePos === -1) {
    throw new Error(`${fileLabel}: unclosed frontmatter block (missing closing "---")`);
  }

  const rawFm = normalized.slice(4, closePos);
  const body = endIdx !== -1 ? normalized.slice(endIdx + 5) : '';
  const data = {};
  const lines = rawFm.split('\n');
  let activeListKey = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (activeListKey && /^\s*-\s+/.test(line)) {
      const itemVal = line.replace(/^\s*-\s+/, '');
      data[activeListKey].push(parseScalar(itemVal));
      continue;
    }

    const kv = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) {
      throw new Error(`${fileLabel}: malformed frontmatter line ${i + 2}: "${line}"`);
    }
    const [, key, rest] = kv;
    if (rest.trim() === '') {
      data[key] = [];
      activeListKey = key;
    } else {
      data[key] = parseScalar(rest);
      activeListKey = null;
    }
  }

  return { data, body };
}

// ---------------------------------------------------------------------------
// Content Auto-Discovery: Writing Articles (src/content/writing/<slug>/)
// ---------------------------------------------------------------------------
function loadWritingArticles(siteData) {
  const writingRoot = path.join(SRC, 'content', 'writing');
  if (!fs.existsSync(writingRoot)) return [];

  const defaultOg = siteData.site?.defaultWritingOg || {
    ogImage: '/media/cover.png',
    ogImageWidth: 1344,
    ogImageHeight: 756,
    ogImageAlt: `${siteData.site?.name || 'Josh Mateo'} writing`,
  };

  const discovered = [];
  for (const entry of fs.readdirSync(writingRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const slug = entry.name;
    const filePath = path.join(writingRoot, slug, 'index.html');
    if (!fs.existsSync(filePath)) continue;

    const raw = fs.readFileSync(filePath, 'utf8');
    const { data, body } = parseFrontmatter(raw, `src/content/writing/${slug}/index.html`);
    if (!data.title) {
      throw new Error(`src/content/writing/${slug}/index.html: frontmatter missing required "title"`);
    }

    const featured = Boolean(data.featured);
    const hasCustomOg = Boolean(data.ogImage);
    const ogImage = hasCustomOg ? data.ogImage : defaultOg.ogImage;
    const ogImageWidth = hasCustomOg ? data.ogImageWidth : defaultOg.ogImageWidth;
    const ogImageHeight = hasCustomOg ? data.ogImageHeight : defaultOg.ogImageHeight;
    const ogImageAlt = data.ogImageAlt || (hasCustomOg ? data.title : defaultOg.ogImageAlt);

    const output = `writing/${slug}.html`;
    const url = `/${output}`;
    const pageTitle = data.pageTitle || `${data.title} | ${siteData.site?.name || 'Josh Mateo'}`;
    const ogTitle = data.ogTitle || pageTitle;
    const ogDescription = data.ogDescription || data.summary || data.description || data.hook || '';
    const description = data.description || ogDescription;

    const articleMeta = {
      slug,
      figure: data.figure || '',
      category: data.category || 'Article',
      title: data.title,
      subtitle: data.subtitle || '',
      hook: data.hook || '',
      summary: data.summary || ogDescription,
      cardMeta: data.cardMeta || `${data.publication || data.category || 'Article'}${data.datePublished ? ` · ${String(data.datePublished).slice(0, 4)}` : ''}`,
      glyph: data.glyph || slug,
      author: data.author || siteData.site?.author || 'Josh Mateo',
      coAuthors: Array.isArray(data.coAuthors) ? data.coAuthors : [],
      publication: data.publication || '',
      datePublished: data.datePublished ? String(data.datePublished) : '',
      dateLabel: data.dateLabel || '',
      readTime: data.readTime || '',
      externalHref: data.externalHref || '',
      externalLabel: data.externalLabel || '',
      originalSource: data.originalSource || '',
      verbatimSha256: data.verbatimSha256 || '',
      featured,
      featuredOrder: typeof data.featuredOrder === 'number' ? data.featuredOrder : 999,
      tags: Array.isArray(data.tags) ? data.tags : [],
      noindex: Boolean(data.noindex),
      href: url,
    };

    const pageMeta = {
      output,
      url,
      legacyFrom: Array.isArray(data.legacyFrom)
        ? data.legacyFrom
        : data.legacyFrom
          ? [data.legacyFrom]
          : [],
      title: pageTitle,
      description,
      ogTitle,
      ogDescription,
      ogImage,
      ogImageWidth,
      ogImageHeight,
      ogImageAlt,
      usesDefaultOgImage: !hasCustomOg && !featured,
      datePublished: articleMeta.datePublished,
      sitemapPriority: data.sitemapPriority ? String(data.sitemapPriority) : '0.8',
      ...(articleMeta.noindex ? { noindex: true } : {}),
    };

    discovered.push({
      slug,
      sourcePath: `src/content/writing/${slug}/index.html`,
      body: body.trim(),
      articleMeta,
      pageMeta,
    });
  }

  // Sort newest first by datePublished, with deterministic tie-breaking by featuredOrder then slug
  discovered.sort((a, b) => {
    const da = a.articleMeta.datePublished || '';
    const db = b.articleMeta.datePublished || '';
    if (da !== db) return db.localeCompare(da);
    if (a.articleMeta.featuredOrder !== b.articleMeta.featuredOrder) {
      return a.articleMeta.featuredOrder - b.articleMeta.featuredOrder;
    }
    return a.slug.localeCompare(b.slug);
  });

  return discovered;
}

// ---------------------------------------------------------------------------
// Labs Auto-Discovery (src/labs/<slug>/)
// ---------------------------------------------------------------------------
function loadLabs(siteData) {
  const labsRoot = path.join(SRC, 'labs');
  if (!fs.existsSync(labsRoot)) return [];

  const defaultOg = siteData.site?.defaultWritingOg || {
    ogImage: '/media/cover.png',
    ogImageWidth: 1344,
    ogImageHeight: 756,
    ogImageAlt: `${siteData.site?.name || 'Josh Mateo'} Labs`,
  };

  const labs = [];
  for (const entry of fs.readdirSync(labsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    const slug = entry.name;
    const dir = path.join(labsRoot, slug);
    const htmlPath = path.join(dir, 'index.html');
    if (!fs.existsSync(htmlPath)) continue;

    const raw = fs.readFileSync(htmlPath, 'utf8');
    const { data, body } = parseFrontmatter(raw, `src/labs/${slug}/index.html`);
    if (!data.title) {
      throw new Error(`src/labs/${slug}/index.html: frontmatter missing required "title"`);
    }

    const cssPath = path.join(dir, 'lab.css');
    const jsPath = path.join(dir, 'lab.js');
    const hasCss = fs.existsSync(cssPath);
    const hasJs = fs.existsSync(jsPath);
    const rawCss = hasCss ? fs.readFileSync(cssPath, 'utf8') : '';
    const rawJs = hasJs ? fs.readFileSync(jsPath, 'utf8') : '';

    // Scope lab CSS inside @layer labs so it never collides with core tokens/components
    const scopedCss = hasCss
      ? `/* GENERATED BY build.mjs (isolated lab stylesheet) */\n@layer labs {\n${rawCss.trim()}\n}\n`
      : '';
    const cssHash = hasCss ? crypto.createHash('sha256').update(scopedCss).digest('hex').slice(0, 8) : '';
    const jsHash = hasJs ? crypto.createHash('sha256').update(rawJs).digest('hex').slice(0, 8) : '';

    const output = `labs/${slug}/index.html`;
    const url = `/labs/${slug}/`;
    const isDraft = Boolean(data.draft) || slug.startsWith('_');
    const noindex = Boolean(data.noindex) || isDraft;
    const pageTitle = data.pageTitle || `${data.title} | Labs · ${siteData.site?.name || 'Josh Mateo'}`;
    const description = data.description || `${data.title} interactive experiment by ${siteData.site?.name || 'Josh Mateo'}.`;

    labs.push({
      slug,
      title: data.title,
      description,
      datePublished: data.datePublished ? String(data.datePublished) : '',
      tags: Array.isArray(data.tags) ? data.tags : [],
      status: data.status || (isDraft ? 'Draft' : 'Experiment'),
      order: data.order != null ? Number(data.order) : 999,
      draft: isDraft,
      noindex,
      output,
      url,
      body: body.trim(),
      hasCss,
      hasJs,
      lib: data.lib ? String(data.lib) : '',
      rawCss,
      scopedCss,
      cssHash,
      rawJs,
      jsHash,
      pageMeta: {
        output,
        url,
        title: pageTitle,
        description,
        ogTitle: data.ogTitle || pageTitle,
        ogDescription: data.ogDescription || description,
        ogImage: data.ogImage || defaultOg.ogImage,
        ogImageWidth: data.ogImageWidth || defaultOg.ogImageWidth,
        ogImageHeight: data.ogImageHeight || defaultOg.ogImageHeight,
        ogImageAlt: data.ogImageAlt || defaultOg.ogImageAlt,
        usesDefaultOgImage: !data.ogImage,
        datePublished: data.datePublished ? String(data.datePublished) : '',
        sitemapPriority: '0.6',
        ...(noindex ? { noindex: true } : {}),
      },
    });
  }

  labs.sort((a, b) => (a.order - b.order) || (b.datePublished || '').localeCompare(a.datePublished || '') || a.slug.localeCompare(b.slug));
  return labs;
}

export { parseFrontmatter, loadWritingArticles, loadLabs };
