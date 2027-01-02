import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SRC } from './utils.mjs';
import {
  readImageDimensions,
  compileArticleMarkdown,
} from './markdown.mjs';

// ---------------------------------------------------------------------------
// Zero-dependency Frontmatter Parser (Indented YAML subset + inline JSON)
// Supports:
// - Scalars (strings, quoted strings, numbers, booleans, null)
// - Inline JSON arrays/objects ([...], {...})
// - Multi-line block scalars (| and > / >-)
// - Nested maps and lists of scalars or maps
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

function countIndent(line) {
  let n = 0;
  while (n < line.length && line[n] === ' ') n += 1;
  return n;
}

function readBlockScalar(lines, startIdx, parentIndent, style) {
  const rawLines = [];
  let blockIndent = -1;
  let i = startIdx;

  while (i < lines.length) {
    const raw = lines[i];
    if (raw.trim() === '') {
      rawLines.push('');
      i += 1;
      continue;
    }
    const ind = countIndent(raw);
    if (ind <= parentIndent) break;
    if (blockIndent === -1) blockIndent = ind;
    rawLines.push(raw.slice(Math.min(ind, blockIndent)));
    i += 1;
  }

  // Trim trailing blank lines
  while (rawLines.length > 0 && rawLines[rawLines.length - 1] === '') {
    rawLines.pop();
  }

  let value = '';
  if (style.startsWith('>')) {
    const paras = [];
    let cur = [];
    for (const l of rawLines) {
      if (l === '') {
        if (cur.length) {
          paras.push(cur.join(' '));
          cur = [];
        }
      } else {
        cur.push(l.trim());
      }
    }
    if (cur.length) paras.push(cur.join(' '));
    value = paras.join('\n\n');
  } else {
    value = rawLines.join('\n');
  }

  if (!style.endsWith('-') && style === '|') {
    value += '\n';
  }
  return { value: value.trimEnd(), nextIdx: i };
}

function parseYamlLines(lines, startIdx, minIndent, fileLabel) {
  // Peek first meaningful line to determine whether this block is an array or object
  let p = startIdx;
  while (p < lines.length && (!lines[p].trim() || lines[p].trim().startsWith('#'))) p += 1;
  if (p >= lines.length || countIndent(lines[p]) < minIndent) {
    return { value: {}, nextIdx: p };
  }

  const firstTrim = lines[p].trim();
  const isSequence = firstTrim === '-' || firstTrim.startsWith('- ');

  if (isSequence) {
    const arr = [];
    let i = p;
    const seqIndent = countIndent(lines[p]);
    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) {
        i += 1;
        continue;
      }
      const ind = countIndent(line);
      if (ind < seqIndent) break;
      if (ind > seqIndent) {
        throw new Error(`${fileLabel}: unexpected indentation on frontmatter line ${i + 2}: "${line}"`);
      }
      if (!(trimmed === '-' || trimmed.startsWith('- '))) break;

      const afterDash = line.slice(ind + 1).replace(/^\s/, '');
      const afterTrim = afterDash.trim();

      if (!afterTrim) {
        const sub = parseYamlLines(lines, i + 1, ind + 1, fileLabel);
        arr.push(sub.value);
        i = sub.nextIdx;
        continue;
      }

      // Check if `- key: val` starts an inline map item
      const inlineKv =
        !afterTrim.startsWith('"') &&
        !afterTrim.startsWith("'") &&
        !afterTrim.startsWith('[') &&
        !afterTrim.startsWith('{')
          ? afterDash.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/)
          : null;

      if (inlineKv) {
        const itemObj = {};
        const [, k, rest] = inlineKv;
        const propIndent = ind + 2;
        const restTrim = rest.trim();
        let nextI = i + 1;

        if (restTrim === '|' || restTrim === '|-' || restTrim === '>' || restTrim === '>-') {
          const blk = readBlockScalar(lines, i + 1, propIndent - 1, restTrim);
          itemObj[k] = blk.value;
          nextI = blk.nextIdx;
        } else if (restTrim === '') {
          const sub = parseYamlLines(lines, i + 1, propIndent + 1, fileLabel);
          itemObj[k] = sub.value;
          nextI = sub.nextIdx;
        } else {
          itemObj[k] = parseScalar(rest);
        }

        // Collect sibling keys indented at propIndent
        let peek = nextI;
        while (peek < lines.length && (!lines[peek].trim() || lines[peek].trim().startsWith('#'))) peek += 1;
        if (peek < lines.length && countIndent(lines[peek]) >= propIndent && !lines[peek].trim().startsWith('- ')) {
          const more = parseYamlLines(lines, peek, propIndent, fileLabel);
          if (more.value && typeof more.value === 'object' && !Array.isArray(more.value)) {
            Object.assign(itemObj, more.value);
          }
          nextI = more.nextIdx;
        }

        arr.push(itemObj);
        i = nextI;
      } else {
        arr.push(parseScalar(afterTrim));
        i += 1;
      }
    }
    return { value: arr, nextIdx: i };
  }

  // Mapping object
  const obj = {};
  let i = p;
  const mapIndent = countIndent(lines[p]);

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      i += 1;
      continue;
    }
    const ind = countIndent(line);
    if (ind < mapIndent) break;
    if (ind > mapIndent) {
      throw new Error(`${fileLabel}: unexpected indentation on frontmatter line ${i + 2}: "${line}"`);
    }

    const kv = trimmed.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) {
      throw new Error(`${fileLabel}: malformed frontmatter line ${i + 2}: "${line}"`);
    }
    const [, key, rest] = kv;
    const restTrim = rest.trim();

    if (restTrim === '|' || restTrim === '|-' || restTrim === '>' || restTrim === '>-') {
      const blk = readBlockScalar(lines, i + 1, ind, restTrim);
      obj[key] = blk.value;
      i = blk.nextIdx;
    } else if (restTrim === '') {
      // Peek next non-empty line; allow list items at same indent (`tags:\n- Foo` or `tags:\n  - Foo`)
      let peek = i + 1;
      while (peek < lines.length && (!lines[peek].trim() || lines[peek].trim().startsWith('#'))) peek += 1;
      if (peek >= lines.length) {
        obj[key] = [];
        i = peek;
      } else {
        const nextInd = countIndent(lines[peek]);
        const nextTrim = lines[peek].trim();
        if (nextInd > ind || (nextInd === ind && (nextTrim === '-' || nextTrim.startsWith('- ')))) {
          const sub = parseYamlLines(lines, peek, nextInd, fileLabel);
          obj[key] = sub.value;
          i = sub.nextIdx;
        } else {
          obj[key] = [];
          i = peek;
        }
      }
    } else {
      obj[key] = parseScalar(rest);
      i += 1;
    }
  }

  return { value: obj, nextIdx: i };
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
  const lines = rawFm.split('\n');
  const parsed = parseYamlLines(lines, 0, 0, fileLabel);
  const data = parsed.value && typeof parsed.value === 'object' && !Array.isArray(parsed.value)
    ? parsed.value
    : {};

  return { data, body };
}

// ---------------------------------------------------------------------------
// Content Auto-Discovery: Writing Articles (src/content/writing/<slug>/)
// Supports pure Markdown `index.md` (preferred) and legacy `index.html`
// ---------------------------------------------------------------------------
function loadWritingArticles(siteData, srcDir = SRC) {
  const writingRoot = path.join(srcDir, 'content', 'writing');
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
    const mdPath = path.join(writingRoot, slug, 'index.md');
    const htmlPath = path.join(writingRoot, slug, 'index.html');
    const isMd = fs.existsSync(mdPath);
    const filePath = isMd ? mdPath : htmlPath;
    if (!fs.existsSync(filePath)) continue;

    const relLabel = `src/content/writing/${slug}/${isMd ? 'index.md' : 'index.html'}`;
    const raw = fs.readFileSync(filePath, 'utf8');
    const { data, body } = parseFrontmatter(raw, relLabel);
    if (!data.title) {
      throw new Error(`${relLabel}: frontmatter missing required "title"`);
    }

    const featured = Boolean(data.featured);
    const hasCustomOg = Boolean(data.ogImage);
    const ogImage = hasCustomOg ? data.ogImage : defaultOg.ogImage;
    const autoOgDims = hasCustomOg && (!data.ogImageWidth || !data.ogImageHeight)
      ? readImageDimensions(ogImage)
      : null;
    const ogImageWidth = hasCustomOg
      ? (data.ogImageWidth || autoOgDims?.width || defaultOg.ogImageWidth)
      : defaultOg.ogImageWidth;
    const ogImageHeight = hasCustomOg
      ? (data.ogImageHeight || autoOgDims?.height || defaultOg.ogImageHeight)
      : defaultOg.ogImageHeight;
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

    const compiledTemplate = isMd ? compileArticleMarkdown(body, slug) : body.trim();

    discovered.push({
      slug,
      sourcePath: relLabel,
      rawBody: body.trim(),
      body: compiledTemplate,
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
// Case Studies Auto-Discovery (src/content/work/*.md)
// ---------------------------------------------------------------------------
function loadCaseStudies(srcDir = SRC) {
  const workDir = path.join(srcDir, 'content', 'work');
  if (!fs.existsSync(workDir)) return [];

  const studies = [];
  for (const entry of fs.readdirSync(workDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.md') || entry.name.startsWith('.')) continue;
    const fileSlug = entry.name.replace(/\.md$/, '');
    const relLabel = `src/content/work/${entry.name}`;
    const raw = fs.readFileSync(path.join(workDir, entry.name), 'utf8');
    const { data, body } = parseFrontmatter(raw, relLabel);
    const pageKey = data.slug || fileSlug;
    const output = data.output || `work/${fileSlug}.html`;
    const url = data.url || `/${output}`;

    const cardDims = data.cardImage && (!data.cardImageWidth || !data.cardImageHeight)
      ? readImageDimensions(data.cardImage)
      : null;
    const ogDims = data.ogImage && (!data.ogImageWidth || !data.ogImageHeight)
      ? readImageDimensions(data.ogImage)
      : null;
    const logoDims = data.heroLogo && (!data.heroLogoW || !data.heroLogoH)
      ? readImageDimensions(data.heroLogo)
      : null;

    const project = {
      slug: pageKey,
      tag: data.tag || pageKey,
      figure: String(data.figure || ''),
      years: data.years || '',
      role: data.role || '',
      responsibilities: data.responsibilities || '',
      scope: data.scope || '',
      accent: data.accent || `var(--brand-${pageKey})`,
      accentText: data.accentText || `var(--brand-${pageKey}-text)`,
      heroLead: data.heroLead || '',
      heroEm: data.heroEm || '',
      heroTitle: data.heroTitle || '',
      heroLogo: data.heroLogo || `/media/logos/${pageKey}.svg`,
      heroLogoW: data.heroLogoW || logoDims?.width || 120,
      heroLogoH: data.heroLogoH || logoDims?.height || 30,
      label: data.label || data.heroTitle || pageKey,
      posterName: data.posterName || data.heroTitle || data.label || pageKey,
      posterDesc: data.posterDesc || data.headline || '',
      posterLogoW: data.posterLogoW || data.heroLogoW || logoDims?.width || 120,
      posterLogoH: data.posterLogoH || data.heroLogoH || logoDims?.height || 30,
      logoInk: data.logoInk || '',
      plateLabel: data.plateLabel || `FIG. ${String(data.figure || '01')} / ${(data.tag || pageKey).toUpperCase()} · ${(data.posterName || data.label || '').toUpperCase()}`,
      plateAction: data.plateAction || 'Inspect →',
      cardTitle: data.cardTitle || '',
      href: url,
      cardImage: data.cardImage || '',
      cardImageWidth: data.cardImageWidth || cardDims?.width || 2368,
      cardImageHeight: data.cardImageHeight || cardDims?.height || 1332,
      cardAlt: data.cardAlt || '',
      sitemapPriority: data.sitemapPriority ? String(data.sitemapPriority) : '0.9',
    };

    const pageMeta = {
      output,
      url,
      legacyFrom: Array.isArray(data.legacyFrom)
        ? data.legacyFrom
        : data.legacyFrom
          ? [data.legacyFrom]
          : [],
      title: data.title || `${project.label} | Josh Mateo`,
      ...(data.description ? { description: data.description } : {}),
      ogTitle: data.ogTitle || data.title || `${project.label} | Josh Mateo`,
      ogDescription: data.ogDescription || data.description || data.headline || '',
      ogImage: data.ogImage || '/media/cover.png',
      ogImageWidth: data.ogImageWidth || ogDims?.width || 1200,
      ogImageHeight: data.ogImageHeight || ogDims?.height || 627,
      ogImageAlt: data.ogImageAlt || `${project.label} case study preview by Josh Mateo`,
      ...(data.sitemapPriority ? { sitemapPriority: String(data.sitemapPriority) } : {}),
    };

    studies.push({
      pageKey,
      fileSlug,
      sourcePath: relLabel,
      frontmatter: { ...data, slug: pageKey },
      body,
      project,
      pageMeta,
    });
  }

  studies.sort((a, b) => String(a.project.figure).localeCompare(String(b.project.figure)));
  return studies;
}

// ---------------------------------------------------------------------------
// Unified Site Content Loader (src/content/{site,home,about,404,labs}.md + work/*.md)
// Falls back to legacy src/data/site.json if src/content/site.md is absent.
// ---------------------------------------------------------------------------
function buildPageMetaFromFrontmatter(data, defaults = {}) {
  const ogImage = data.ogImage || defaults.ogImage || '/media/cover.png';
  const autoOg = (!data.ogImageWidth || !data.ogImageHeight) ? readImageDimensions(ogImage) : null;
  const meta = {
    output: data.output || defaults.output,
    url: data.url || defaults.url,
    ...(data.legacyFrom
      ? { legacyFrom: Array.isArray(data.legacyFrom) ? data.legacyFrom : [data.legacyFrom] }
      : {}),
    title: data.title || defaults.title || 'Josh Mateo',
    ...(data.description ? { description: data.description } : {}),
    ogTitle: data.ogTitle || data.title || defaults.ogTitle || 'Josh Mateo',
    ogDescription: data.ogDescription || data.description || defaults.ogDescription || '',
    ogImage,
    ogImageWidth: data.ogImageWidth || autoOg?.width || defaults.ogImageWidth || 1344,
    ogImageHeight: data.ogImageHeight || autoOg?.height || defaults.ogImageHeight || 756,
    ogImageAlt: data.ogImageAlt || defaults.ogImageAlt || 'Josh Mateo portfolio cover',
  };
  if (data.sitemapPriority) meta.sitemapPriority = String(data.sitemapPriority);
  if (data.noindex) meta.noindex = true;
  return meta;
}

function loadSiteContent(srcDir = SRC) {
  const siteMdPath = path.join(srcDir, 'content', 'site.md');
  if (!fs.existsSync(siteMdPath)) {
    const legacyJsonPath = path.join(srcDir, 'data', 'site.json');
    const rawSiteData = JSON.parse(fs.readFileSync(legacyJsonPath, 'utf8'));
    return {
      rawSiteData,
      contentDocs: {},
      caseStudies: [],
    };
  }

  const siteDoc = parseFrontmatter(fs.readFileSync(siteMdPath, 'utf8'), 'src/content/site.md');
  const homePath = path.join(srcDir, 'content', 'home.md');
  const aboutPath = path.join(srcDir, 'content', 'about.md');
  const notFoundPath = path.join(srcDir, 'content', '404.md');
  const labsPath = path.join(srcDir, 'content', 'labs.md');

  const homeDoc = fs.existsSync(homePath)
    ? parseFrontmatter(fs.readFileSync(homePath, 'utf8'), 'src/content/home.md')
    : null;
  const aboutDoc = fs.existsSync(aboutPath)
    ? parseFrontmatter(fs.readFileSync(aboutPath, 'utf8'), 'src/content/about.md')
    : null;
  const notFoundDoc = fs.existsSync(notFoundPath)
    ? parseFrontmatter(fs.readFileSync(notFoundPath, 'utf8'), 'src/content/404.md')
    : null;
  const labsDoc = fs.existsSync(labsPath)
    ? parseFrontmatter(fs.readFileSync(labsPath, 'utf8'), 'src/content/labs.md')
    : null;

  const caseStudies = loadCaseStudies(srcDir);

  const pages = {};
  if (homeDoc) {
    pages.index = buildPageMetaFromFrontmatter(homeDoc.data, { output: 'index.html', url: '/' });
  }
  if (aboutDoc) {
    pages.about = buildPageMetaFromFrontmatter(aboutDoc.data, { output: 'about.html', url: '/about.html' });
  }
  for (const study of caseStudies) {
    pages[study.pageKey] = study.pageMeta;
  }
  if (notFoundDoc) {
    pages['404'] = buildPageMetaFromFrontmatter(notFoundDoc.data, { output: '404.html', url: '/404.html' });
  }

  const sd = siteDoc.data;
  const defaultOgImg = sd.defaultWritingOg?.ogImage || '/media/cover.png';
  const defaultOgDims = (!sd.defaultWritingOg?.ogImageWidth || !sd.defaultWritingOg?.ogImageHeight)
    ? readImageDimensions(defaultOgImg)
    : null;

  // Extract Leadership Approach tenets from home.md and Career Arc companies from about.md for llms.txt
  const approachTenets = [];
  if (homeDoc?.body) {
    const appMatch = homeDoc.body.match(/^##\s+Approach\s*\n([\s\S]*?)(?=^##\s+|\s*$)/m);
    if (appMatch) {
      for (const m of appMatch[1].matchAll(/^###\s+([^\n]+)\n([\s\S]*?)(?=^###\s+|\s*$)/gm)) {
        let heading = '';
        const copyLines = [];
        for (const raw of m[2].split('\n')) {
          const t = raw.trim();
          if (!t) continue;
          const hk = t.match(/^Heading:\s*(.+)$/);
          if (hk) heading = hk[1].replace(/\*/g, '').replace(/\.$/, '').trim();
          else copyLines.push(t.replace(/\*/g, ''));
        }
        if (heading && copyLines.length) {
          approachTenets.push({ heading, copy: copyLines.join(' ') });
        }
      }
    }
  }

  const careerCompanies = [];
  if (aboutDoc?.body) {
    const carMatch = aboutDoc.body.match(/^##\s+Career\s*\n([\s\S]*?)(?=^##\s+|\s*$)/m);
    if (carMatch) {
      for (const m of carMatch[1].matchAll(/^###\s+([^{\n]+)/gm)) {
        careerCompanies.push(m[1].trim());
      }
    }
  }

  const rawSiteData = {
    site: {
      name: sd.name || 'Josh Mateo',
      domain: sd.domain || 'https://joshmateo.com',
      author: sd.author || sd.name || 'Josh Mateo',
      defaultDescription: sd.defaultDescription || '',
      keywords: sd.keywords || '',
      favicon: sd.favicon || '/media/favicon.png',
      defaultWritingOg: {
        ogImage: defaultOgImg,
        ogImageWidth: sd.defaultWritingOg?.ogImageWidth || defaultOgDims?.width || 1024,
        ogImageHeight: sd.defaultWritingOg?.ogImageHeight || defaultOgDims?.height || 576,
        ogImageAlt: sd.defaultWritingOg?.ogImageAlt || `${sd.name || 'Josh Mateo'}, Product Design Leader`,
      },
      gtagId: sd.gtagId || '',
      fallbackYear: sd.fallbackYear || 2026,
      writingArchive: sd.writingArchive || {},
      approachTenets,
      careerArc: careerCompanies.length ? careerCompanies.join(' · ') : '',
      jsonLd: sd.jsonLd || {
        '@context': 'https://schema.org',
        '@type': 'Person',
        name: sd.name || 'Josh Mateo',
        url: sd.domain || 'https://joshmateo.com',
        jobTitle: sd.jobTitle || 'Senior Manager, Product Design',
        worksFor: {
          '@type': 'Organization',
          name: sd.employer || 'Netflix',
        },
        sameAs: Array.isArray(sd.sameAs) ? sd.sameAs : [],
        knowsAbout: Array.isArray(sd.knowsAbout) ? sd.knowsAbout : [],
      },
    },
    nav: Array.isArray(sd.nav) ? sd.nav : [],
    footerNav: Array.isArray(sd.footerNav) ? sd.footerNav : [],
    writing: Array.isArray(sd.externalWriting) ? sd.externalWriting : (Array.isArray(sd.writing) ? sd.writing : []),
    projects: caseStudies.map((s) => s.project),
    pages,
  };

  return {
    rawSiteData,
    contentDocs: {
      site: siteDoc,
      home: homeDoc,
      about: aboutDoc,
      notFound: notFoundDoc,
      labs: labsDoc,
    },
    caseStudies,
  };
}

// ---------------------------------------------------------------------------
// Labs Auto-Discovery (src/labs/<slug>/ merged with optional src/content/labs.md)
// ---------------------------------------------------------------------------
function loadLabs(siteData, labsContentDoc = null, srcDir = SRC) {
  const labsRoot = path.join(srcDir, 'labs');
  if (!fs.existsSync(labsRoot)) return [];

  const defaultOg = siteData.site?.defaultWritingOg || {
    ogImage: '/media/cover.png',
    ogImageWidth: 1344,
    ogImageHeight: 756,
    ogImageAlt: `${siteData.site?.name || 'Josh Mateo'} Labs`,
  };

  // Optional dossier overrides keyed by slug from src/content/labs.md
  const studyOverrides = {};
  if (Array.isArray(labsContentDoc?.data?.studies)) {
    for (const s of labsContentDoc.data.studies) {
      if (s && s.slug) studyOverrides[s.slug] = s;
    }
  }

  const labs = [];
  for (const entry of fs.readdirSync(labsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    const slug = entry.name;
    const dir = path.join(labsRoot, slug);
    const htmlPath = path.join(dir, 'index.html');
    if (!fs.existsSync(htmlPath)) continue;

    const raw = fs.readFileSync(htmlPath, 'utf8');
    const { data: fmData, body } = parseFrontmatter(raw, `src/labs/${slug}/index.html`);
    const data = { ...fmData, ...(studyOverrides[slug] || {}) };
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
      order: typeof data.order === 'number' ? data.order : 999,
      draft: isDraft,
      noindex,
      output,
      url,
      body: body.trim(),
      hasCss,
      scopedCss,
      cssHash,
      hasJs,
      rawJs,
      jsHash,
      dossier: studyOverrides[slug] || null,
      pageMeta: {
        output,
        url,
        legacyFrom: Array.isArray(data.legacyFrom)
          ? data.legacyFrom
          : data.legacyFrom
            ? [data.legacyFrom]
            : [],
        title: pageTitle,
        description,
        ogTitle: data.ogTitle || pageTitle,
        ogDescription: data.ogDescription || description,
        ogImage: data.ogImage || defaultOg.ogImage,
        ogImageWidth: data.ogImage ? data.ogImageWidth : defaultOg.ogImageWidth,
        ogImageHeight: data.ogImage ? data.ogImageHeight : defaultOg.ogImageHeight,
        ogImageAlt: data.ogImageAlt || (data.ogImage ? data.title : defaultOg.ogImageAlt),
        usesDefaultOgImage: !data.ogImage,
        datePublished: data.datePublished ? String(data.datePublished) : '',
        sitemapPriority: data.sitemapPriority ? String(data.sitemapPriority) : '0.6',
        ...(noindex ? { noindex: true } : {}),
      },
    });
  }

  labs.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    const da = a.datePublished || '';
    const db = b.datePublished || '';
    if (da !== db) return db.localeCompare(da);
    return a.slug.localeCompare(b.slug);
  });

  return labs;
}

export {
  parseFrontmatter,
  loadSiteContent,
  loadCaseStudies,
  loadWritingArticles,
  loadLabs,
};
