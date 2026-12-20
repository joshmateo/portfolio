import { escapeHtml } from './utils.mjs';

// ---------------------------------------------------------------------------
// 4. Sitemap Generator & Build-Time Validation
// ---------------------------------------------------------------------------
function buildSitemap(siteData) {
  const { site, pages, projects } = siteData;
  const projectMap = Object.fromEntries(projects.map((p) => [p.slug, p]));

  const urls = Object.entries(pages)
    .filter(([, meta]) => !meta.noindex)
    .map(([key, meta]) => {
      const priority = meta.sitemapPriority || projectMap[key]?.sitemapPriority || '0.8';
      return `  <url>\n    <loc>${escapeHtml(`${site.domain}${meta.url}`)}</loc>\n    <priority>${priority}</priority>\n  </url>`;
    });

  return `<?xml version="1.0" encoding="UTF-8"?>\n\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n\n${urls.join('\n\n')}\n\n</urlset>\n`;
}

function buildRobots(siteData) {
  return [
    'User-agent: *',
    'Allow: /',
    '',
    '# Keep plain-text LLM dumps open to AI crawlers without tripping Googlebot duplicate warnings',
    'User-agent: Googlebot',
    'Allow: /',
    'Disallow: /llms.txt',
    'Disallow: /llms-full.txt',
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
  const { site, pages, projects, writing = [], footerNav = [] } = siteData;
  const domain = site.domain;
  const person = site.jsonLd || {};

  const lines = [
    `# ${site.name}`,
    '',
    `> ${site.defaultDescription}`,
    '',
  ];

  if (person.jobTitle || person.worksFor?.name) {
    lines.push(`- **Current Role:** ${person.jobTitle}${person.worksFor?.name ? ` at ${person.worksFor.name}` : ''}`);
  }
  lines.push('- **Career Arc:** Netflix · Spotify · Square · Amplify · The Barbarian Group');
  if (Array.isArray(person.knowsAbout) && person.knowsAbout.length > 0) {
    lines.push(`- **Core Expertise:** ${person.knowsAbout.join(', ')}`);
  }
  lines.push('');

  lines.push('## Leadership Approach', '');
  lines.push('- **Skip the rulebooks:** Strong foundations should create freedom, not bureaucracy. Hire experts with sharp taste, give them room to bring their own flavor, and trust their instincts.');
  lines.push('- **Work through the mud together:** Titles do not ship great products. Lead side by side with the team, working through hard problems openly and keeping momentum real.');
  lines.push('- **Build for how it feels:** Scale only matters if people love what ships. Build teams that experiment freely and enjoy the work, because that energy drives better outcomes.');
  lines.push('');

  lines.push('## Pages', '');
  lines.push(`- [Home](${domain}/): ${pages.index.ogDescription}`);
  lines.push(`- [About](${domain}/about.html): ${pages.about.ogDescription}`);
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
      const url = item.href
        ? (item.href.startsWith('/') ? `${domain}${item.href}` : item.href)
        : null;
      const titlePart = url ? `[${item.title}](${url})` : item.title;
      const extNote = item.externalHref
        ? ` (Originally on [${item.externalLabel || 'Medium'}](${item.externalHref}))`
        : item.originalSource
          ? ` (Originally on ${item.originalSource})`
          : '';
      lines.push(`- ${titlePart} (${item.meta}): ${item.summary}${extNote}`);
    }
    lines.push('');
  }

  lines.push('## Optional', '');
  lines.push(`- [Full Plain-Text Portfolio (llms-full.txt)](${domain}/llms-full.txt): Complete text of all pages and case studies in a single Markdown document.`);
  lines.push(`- [Sitemap](${domain}/sitemap.xml): XML sitemap of all public URLs.`);
  for (const link of footerNav) {
    lines.push(`- [${link.label}](${link.href})`);
  }
  lines.push(`- [Source Repository](https://github.com/joshmateo/portfolio): Two-tier design token system and static compiler powering this site.`);
  lines.push('');

  return lines.join('\n');
}

function buildLlmsFullTxt(siteData, compiledPages) {
  const { site, pages } = siteData;
  const domain = site.domain;
  const sections = [
    `# ${site.name} | Complete Portfolio Text`,
    '',
    `> ${site.defaultDescription}`,
    '',
    `Canonical index: ${domain}/llms.txt`,
  ];

  for (const [key, meta] of Object.entries(pages)) {
    if (meta.noindex) continue;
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

  return sections.join('\n') + '\n';
}

export { buildSitemap, buildRobots, buildLlmsTxt, buildLlmsFullTxt };
