import { escapeHtml } from './utils.mjs';

// ---------------------------------------------------------------------------
// 4. Sitemap Generator & Build-Time Validation
// ---------------------------------------------------------------------------
function toRfc822Date(isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${String(isoDate).slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toUTCString();
}

function buildSitemap(siteData) {
  const { site, pages, projects = [], articles = [] } = siteData;
  const projectMap = Object.fromEntries(projects.map((p) => [p.slug, p]));
  const articleMap = Object.fromEntries(articles.map((a) => [a.slug, a]));

  const urls = Object.entries(pages)
    .filter(([, meta]) => !meta.noindex)
    .map(([key, meta]) => {
      const priority = meta.sitemapPriority || projectMap[key]?.sitemapPriority || '0.8';
      const lastmod = meta.datePublished || articleMap[key]?.datePublished || '';
      const lastmodLine = lastmod ? `\n    <lastmod>${escapeHtml(String(lastmod))}</lastmod>` : '';
      return `  <url>\n    <loc>${escapeHtml(`${site.domain}${meta.url}`)}</loc>${lastmodLine}\n    <priority>${priority}</priority>\n  </url>`;
    });

  return `<?xml version="1.0" encoding="UTF-8"?>\n\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n\n${urls.join('\n\n')}\n\n</urlset>\n`;
}

function buildRss(siteData) {
  const { site, articles = [] } = siteData;
  const domain = site.domain;
  const published = articles
    .filter((a) => !a.noindex)
    .slice()
    .sort((a, b) => (b.datePublished || '').localeCompare(a.datePublished || '') || a.slug.localeCompare(b.slug));

  const latestDate = published.find((a) => a.datePublished)?.datePublished || `${site.fallbackYear || 2026}-01-01`;
  const lastBuildDate = toRfc822Date(latestDate);

  const itemsXml = published
    .map((a) => {
      const link = `${domain}${a.href || `/writing/${a.slug}.html`}`;
      const pubDate = toRfc822Date(a.datePublished);
      const desc = a.summary || a.hook || a.subtitle || '';
      const categories = (Array.isArray(a.tags) ? a.tags : [])
        .map((t) => `      <category>${escapeHtml(t)}</category>`)
        .join('\n');
      return [
        '    <item>',
        `      <title>${escapeHtml(a.title)}</title>`,
        `      <link>${escapeHtml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeHtml(link)}</guid>`,
        pubDate ? `      <pubDate>${escapeHtml(pubDate)}</pubDate>` : '',
        desc ? `      <description>${escapeHtml(desc)}</description>` : '',
        categories,
        '    </item>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeHtml(site.name)} · Writing</title>`,
    `    <link>${escapeHtml(`${domain}/writing/`)}</link>`,
    `    <atom:link href="${escapeHtml(`${domain}/rss.xml`)}" rel="self" type="application/rss+xml"/>`,
    `    <description>${escapeHtml(site.defaultDescription)}</description>`,
    '    <language>en-us</language>',
    lastBuildDate ? `    <lastBuildDate>${escapeHtml(lastBuildDate)}</lastBuildDate>` : '',
    itemsXml,
    '  </channel>',
    '</rss>',
    '',
  ]
    .filter((line, idx, arr) => line !== '' || idx === arr.length - 1)
    .join('\n');
}

function buildArticleMarkdown(article, compiledHtml, siteData) {
  const domain = siteData.site.domain;
  const canonicalUrl = `${domain}${article.href || `/writing/${article.slug}.html`}`;
  const cleanHtml = compiledHtml
    .replace(/<header\b[^>]*class="[^"]*\barticle-hero\b[^"]*"[^>]*>[\s\S]*?<\/header>/gi, '')
    .replace(/<aside\b[^>]*class="[^"]*\barticle-hero-meta\b[^"]*"[^>]*>[\s\S]*?<\/aside>/gi, '');
  const bodyMd = htmlToMarkdownText(cleanHtml);

  const metaLines = [
    `# ${article.title}`,
    '',
    `- **Canonical URL:** ${canonicalUrl}`,
    `- **Author:** ${article.author || siteData.site.author}`,
    article.datePublished ? `- **Published:** ${article.datePublished}` : '',
    article.publication ? `- **Publication:** ${article.publication}` : '',
    article.readTime ? `- **Reading Time:** ${article.readTime}` : '',
    Array.isArray(article.tags) && article.tags.length > 0 ? `- **Tags:** ${article.tags.join(', ')}` : '',
    article.externalHref ? `- **Original Source:** [${article.externalLabel || 'Original'}](${article.externalHref})` : '',
    !article.externalHref && article.originalSource ? `- **Original Source:** ${article.originalSource}` : '',
    '',
    '---',
    '',
    bodyMd,
    '',
  ].filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '');

  return metaLines.join('\n');
}

function buildRobots(siteData) {
  return [
    'User-agent: *',
    'Allow: /',
    '',
    '# Keep machine-readable feeds and LLM dumps open to readers/AI crawlers without tripping Googlebot web-indexing warnings',
    'User-agent: Googlebot',
    'Allow: /',
    'Disallow: /llms.txt',
    'Disallow: /llms-full.txt',
    'Disallow: /writing/*.md',
    'Disallow: /rss.xml',
    '',
    `Sitemap: ${siteData.site.domain}/sitemap.xml`,
    `# LLM-readable site index: ${siteData.site.domain}/llms.txt`,
    '',
  ].join('\n');
}

function htmlToMarkdownText(html) {
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  let body = mainMatch ? mainMatch[1] : html;

  // Strip non-content elements (SVG graphics, scripts, styles, next-case-study banner, UI chrome)
  body = body
    .replace(/<section\b[^>]*class="next-section"[^>]*>[\s\S]*?<\/section>/gi, '')
    .replace(/<div class="poster-mobile-stage"[\s\S]*?<\/div>/gi, '')
    .replace(/<div class="hover-plate"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/gi, '')
    .replace(/<a class="scroll-toast"[\s\S]*?<\/a>/gi, '')
    .replace(/<span class="editorial-scroll-cue">[\s\S]*?<\/span>/gi, '')
    .replace(/<template\b[\s\S]*?<\/template>/gi, '')
    .replace(/<span class="arch-i"><span class="arch-i-stem">i<\/span><span class="arch-tittle"[\s\S]*?<\/span><\/span>/gi, 'i')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // Preserve external links as Markdown links
  body = body.replace(/<a\b[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, url, inner) => {
    const label = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return label ? `[${label}](${url})` : url;
  });

  // Convert structural tags to clean Markdown lines (skip bullet prefix for block-card <li> items)
  body = body
    .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => {
      const text = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return text ? `\n\n> ${text}\n\n` : '';
    })
    .replace(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, '\n\n# $1\n\n')
    .replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, '\n\n## $1\n\n')
    .replace(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi, '\n\n### $1\n\n')
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => {
      if (/<(?:h[1-6]|p|div|article)\b/i.test(inner)) return `\n\n${inner}\n\n`;
      const text = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return text ? `\n- ${text}` : '';
    })
    .replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, '\n\n$1\n\n')
    .replace(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi, (_, inner) => {
      const text = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return text ? `\n*${text}*\n` : '';
    })
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');

  // Decode HTML entities (decode &amp; LAST to prevent double-decoding)
  body = body
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&hellip;/g, '…')
    .replace(/&rarr;/g, '→')
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&amp;/g, '&');

  // Normalize whitespace per line (keep space around em dashes) and collapse blank lines
  return body
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').replace(/\s+([.,;:!?])/g, '$1').trim())
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n')
    .trim();
}

function buildLlmsTxt(siteData) {
  const { site, pages, projects, writing = [], labs = [], footerNav = [] } = siteData;
  const domain = site.domain;
  const person = site.jsonLd || {};
  const publicLabs = labs.filter((l) => !l.noindex);

  const lines = [
    `# ${site.name}`,
    '',
    `> ${site.defaultDescription}`,
    '',
  ];

  if (person.jobTitle || person.worksFor?.name) {
    lines.push(`- **Current Role:** ${person.jobTitle}${person.worksFor?.name ? ` at ${person.worksFor.name}` : ''}`);
  }
  lines.push(`- **Career Arc:** ${site.careerArc || 'Netflix · Spotify · Square · Amplify · Barbarian'}`);
  if (Array.isArray(person.knowsAbout) && person.knowsAbout.length > 0) {
    lines.push(`- **Core Expertise:** ${person.knowsAbout.join(', ')}`);
  }
  lines.push('');

  lines.push('## Leadership Approach', '');
  if (Array.isArray(site.approachTenets) && site.approachTenets.length > 0) {
    for (const t of site.approachTenets) {
      lines.push(`- **${t.heading}:** ${t.copy}`);
    }
  } else {
    lines.push('- **Skip the rulebooks:** Strong foundations should create freedom, not bureaucracy. I hire experts with sharp taste, give them room to bring their own flavor, and trust their instincts.');
    lines.push("- **Work through the mud together:** Titles don't ship great products. I lead side by side with the team, working through hard problems openly and keeping the momentum real.");
    lines.push('- **Build for how it feels:** Scale only matters if people love what we ship. I build teams that experiment freely and enjoy the work, because that energy always drives better outcomes.');
  }
  lines.push('');

  lines.push('## Pages', '');
  lines.push(`- [Home](${domain}/): ${pages.index.ogDescription}`);
  lines.push(`- [About](${domain}/about.html): ${pages.about.ogDescription}`);
  lines.push(`- [Writing Archive](${domain}/writing/): Complete archive of articles and publications.`);
  if (publicLabs.length > 0) {
    lines.push(`- [Labs](${domain}/labs/): Interactive frontend and design systems experiments.`);
  }
  lines.push(`- [Resume (PDF)](${domain}/media/JoshMateo-Resume.pdf): Full career history and experience.`);
  lines.push('');

  lines.push('## Case Studies', '');
  for (const p of projects) {
    const pageMeta = pages[p.slug];
    const desc = pageMeta?.ogDescription || p.cardTitle;
    lines.push(`- [${p.label}](${domain}${p.href}): ${desc} (${p.role}, ${p.years} | ${p.scope})`);
  }
  lines.push('');

  if (writing.length > 0) {
    lines.push('## Writing & Speaking', '');
    for (const item of writing) {
      if (item.noindex) continue;
      const url = item.href
        ? (item.href.startsWith('/') ? `${domain}${item.href}` : item.href)
        : null;
      const titlePart = url ? `[${item.title}](${url})` : item.title;
      const mdPart = item.slug ? ` · [Markdown](${domain}/writing/${item.slug}.md)` : '';
      const extNote = item.externalHref
        ? ` (Originally on [${item.externalLabel || 'Medium'}](${item.externalHref}))`
        : item.originalSource
          ? ` (Originally on ${item.originalSource})`
          : '';
      lines.push(`- ${titlePart} (${item.meta || item.cardMeta || 'Article'}): ${item.summary}${extNote}${mdPart}`);
    }
    lines.push('');
  }

  lines.push('## Optional', '');
  lines.push(`- [Full Plain-Text Portfolio (llms-full.txt)](${domain}/llms-full.txt): Core pages, case studies, and featured/recent articles in a single Markdown document.`);
  lines.push(`- [RSS Feed](${domain}/rss.xml): RSS 2.0 feed of published articles.`);
  lines.push(`- [Sitemap](${domain}/sitemap.xml): XML sitemap of all public URLs.`);
  for (const link of footerNav) {
    lines.push(`- [${link.label}](${link.href})`);
  }
  lines.push(`- [Source Repository](https://github.com/joshmateo/portfolio): Two-tier design token system and static compiler powering this site.`);
  lines.push('');

  return lines.join('\n');
}

function buildLlmsFullTxt(siteData, compiledPages, { maxArticles = 5 } = {}) {
  const { site, pages, projects = [], articles = [] } = siteData;
  const domain = site.domain;
  const projectSlugs = new Set(projects.map((p) => p.slug));
  const articleMap = new Map(articles.map((a) => [a.slug, a]));

  // Select up to maxArticles featured/recent published articles so llms-full.txt stays bounded at 50+ articles
  const publishedArticles = articles
    .filter((a) => !a.noindex && compiledPages[a.slug])
    .slice()
    .sort((a, b) => {
      const fa = a.featured ? 0 : 1;
      const fb = b.featured ? 0 : 1;
      if (fa !== fb) return fa - fb;
      if (a.featured && b.featured && a.featuredOrder !== b.featuredOrder) {
        return (a.featuredOrder ?? 999) - (b.featuredOrder ?? 999);
      }
      return (b.datePublished || '').localeCompare(a.datePublished || '') || a.slug.localeCompare(b.slug);
    });
  const selectedArticleSlugs = new Set(publishedArticles.slice(0, maxArticles).map((a) => a.slug));
  const omittedCount = Math.max(0, publishedArticles.length - selectedArticleSlugs.size);

  const sections = [
    `# ${site.name} | Complete Portfolio Text`,
    '',
    `> ${site.defaultDescription}`,
    '',
    `Canonical index: ${domain}/llms.txt`,
    `RSS feed: ${domain}/rss.xml`,
    'Per-article Markdown: every published article is also available at /writing/<slug>.md.',
  ];

  for (const [key, meta] of Object.entries(pages)) {
    if (meta.noindex || meta.excludeFromLlmsFull) continue;
    const isCore = key === 'index' || key === 'about' || projectSlugs.has(key);
    const isSelectedArticle = articleMap.has(key) && selectedArticleSlugs.has(key);
    if (!isCore && !isSelectedArticle) continue;

    const html = compiledPages[key];
    if (!html) continue;
    const cleanHtml = html.replace(/<p class="about-role-mobile-summary">[\s\S]*?<\/p>/g, '');
    const text = htmlToMarkdownText(cleanHtml);
    sections.push(
      '',
      '---',
      '',
      `## Page: ${meta.title}`,
      `URL: ${domain}${meta.url}`,
      '',
      text
    );
  }

  if (omittedCount > 0) {
    sections.push(
      '',
      '---',
      '',
      `## Additional Writing (${omittedCount} archived articles)`,
      `To keep this bundle compact for LLM context windows, only the top ${maxArticles} featured/recent articles are inlined above. Read the full catalog at ${domain}/llms.txt or fetch individual /writing/<slug>.md endpoints.`
    );
  }

  return sections.join('\n') + '\n';
}

export { buildSitemap, buildRobots, buildRss, buildArticleMarkdown, buildLlmsTxt, buildLlmsFullTxt };
