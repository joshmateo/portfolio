import fs from 'node:fs';
import path from 'node:path';
import { PUBLIC, escapeHtml } from './utils.mjs';

// ---------------------------------------------------------------------------
// 1. Zero-Dependency Binary Image Dimension Reader (PNG, GIF, JPEG, WebP, SVG)
// ---------------------------------------------------------------------------
const imageDimCache = new Map();

function parseWebpDims(buf) {
  if (buf.length < 30) return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8 ') {
    // Lossy VP8 keyframe header starts at byte 20; sync code 0x9d 0x01 0x2a at 23..25
    if (buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      return {
        width: buf.readUInt16LE(26) & 0x3fff,
        height: buf.readUInt16LE(28) & 0x3fff,
      };
    }
  } else if (chunk === 'VP8L') {
    // Lossless VP8L signature 0x2f at byte 20
    if (buf[20] === 0x2f) {
      const bits = buf.readUInt32LE(21);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >>> 14) & 0x3fff) + 1,
      };
    }
  } else if (chunk === 'VP8X') {
    // Extended WebP (animated / alpha / ICC): 24-bit LE width-1 at 24, height-1 at 27
    const width = (buf[24] | (buf[25] << 8) | (buf[26] << 16)) + 1;
    const height = (buf[27] | (buf[28] << 8) | (buf[29] << 16)) + 1;
    return { width, height };
  }
  return null;
}

function parseJpegDims(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 8 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    let marker = buf[offset + 1];
    while (marker === 0xff && offset + 2 < buf.length) {
      offset += 1;
      marker = buf[offset + 1];
    }
    if (marker === 0xd9 || marker === 0xda) break;
    if (offset + 4 >= buf.length) break;
    const segLen = buf.readUInt16BE(offset + 2);
    if (segLen < 2) break;
    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isSof && offset + 9 <= buf.length) {
      return {
        height: buf.readUInt16BE(offset + 5),
        width: buf.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + segLen;
  }
  return null;
}

function parseSvgDims(buf) {
  const head = buf.toString('utf8', 0, Math.min(buf.length, 4096));
  const svgTag = head.match(/<svg\b[^>]*>/i)?.[0] || '';
  const wMatch = svgTag.match(/\bwidth=["'](\d+(?:\.\d+)?)(?:px)?["']/i);
  const hMatch = svgTag.match(/\bheight=["'](\d+(?:\.\d+)?)(?:px)?["']/i);
  if (wMatch && hMatch) {
    return { width: Math.round(Number(wMatch[1])), height: Math.round(Number(hMatch[1])) };
  }
  const vbMatch = svgTag.match(/\bviewBox=["']\s*[-\d.]+\s+[-\d.]+\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s*["']/i);
  if (vbMatch) {
    return { width: Math.round(Number(vbMatch[1])), height: Math.round(Number(vbMatch[2])) };
  }
  return null;
}

export function readImageDimensions(srcUrl, publicDir = PUBLIC) {
  if (!srcUrl || !srcUrl.startsWith('/')) return null;
  const cacheKey = `${publicDir}:${srcUrl}`;
  if (imageDimCache.has(cacheKey)) return imageDimCache.get(cacheKey);

  const cleanRel = srcUrl.split('?')[0].split('#')[0].replace(/^\/+/, '');
  const diskPath = path.join(publicDir, cleanRel);
  if (!fs.existsSync(diskPath)) return null;

  const ext = path.extname(diskPath).toLowerCase();
  let dims = null;
  const fd = fs.openSync(diskPath, 'r');
  try {
    if (ext === '.svg') {
      const stat = fs.fstatSync(fd);
      const buf = Buffer.alloc(Math.min(stat.size, 4096));
      fs.readSync(fd, buf, 0, buf.length, 0);
      dims = parseSvgDims(buf);
    } else if (ext === '.jpg' || ext === '.jpeg') {
      const stat = fs.fstatSync(fd);
      const buf = Buffer.alloc(Math.min(stat.size, 65536));
      fs.readSync(fd, buf, 0, buf.length, 0);
      dims = parseJpegDims(buf);
    } else {
      const buf = Buffer.alloc(64);
      const bytesRead = fs.readSync(fd, buf, 0, 64, 0);
      const slice = buf.subarray(0, bytesRead);
      // PNG
      if (slice.length >= 24 && slice[0] === 0x89 && slice[1] === 0x50 && slice[2] === 0x4e && slice[3] === 0x47) {
        dims = { width: slice.readUInt32BE(16), height: slice.readUInt32BE(20) };
      } else if (slice.length >= 10 && slice.toString('ascii', 0, 3) === 'GIF') {
        dims = { width: slice.readUInt16LE(6), height: slice.readUInt16LE(8) };
      } else if (slice.length >= 30 && slice.toString('ascii', 0, 4) === 'RIFF' && slice.toString('ascii', 8, 12) === 'WEBP') {
        dims = parseWebpDims(slice);
      }
    }
  } finally {
    fs.closeSync(fd);
  }

  if (dims && dims.width > 0 && dims.height > 0) {
    imageDimCache.set(cacheKey, dims);
    return dims;
  }
  return null;
}

// ---------------------------------------------------------------------------
// 2. Directive Attribute & Inline Markdown Parser
// ---------------------------------------------------------------------------
export function parseDirectiveAttrs(raw = '') {
  const attrs = {};
  const str = String(raw || '').trim().replace(/^\{/, '').replace(/\}$/, '').trim();
  if (!str) return attrs;

  const re = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^\s}]+)))?/g;
  for (const m of str.matchAll(re)) {
    const key = m[1];
    if (m[2] !== undefined) {
      attrs[key] = m[2].replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    } else if (m[3] !== undefined) {
      attrs[key] = m[3].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
    } else if (m[4] !== undefined) {
      attrs[key] = m[4];
    } else {
      attrs[key] = 'true';
    }
  }
  return attrs;
}

function escapeTextContent(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Renders inline Markdown (`code`, `[label](href){attrs}`, `**bold**`, `*italic*`)
 * without external dependencies.
 *
 * Options:
 * - `emMode`: `'em'` (default `<em>`), `'serif-em'` (`<em class="serif-em">`),
 *   or `'kw-callout'` (`<span class="kw-callout">`).
 */
export function renderInlineMarkdown(input, opts = {}) {
  if (!input) return '';
  const emMode = opts.emMode || 'em';
  const src = String(input);

  // Tokenize inline code, links, bold, and italic in a single left-to-right pass
  const tokenRe = /`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)(\{[^}]+\})?|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let out = '';
  let lastIdx = 0;

  for (const m of src.matchAll(tokenRe)) {
    if (m.index > lastIdx) {
      out += escapeTextContent(src.slice(lastIdx, m.index));
    }
    if (m[1] !== undefined) {
      out += `<code>${escapeTextContent(m[1])}</code>`;
    } else if (m[2] !== undefined) {
      const labelHtml = renderInlineMarkdown(m[2], opts);
      const href = m[3];
      const extra = m[4] ? parseDirectiveAttrs(m[4]) : {};
      const isExternal = /^https?:\/\//i.test(href) || extra.external === 'true';
      const classAttr = extra.class ? ` class="${escapeHtml(extra.class)}"` : '';
      const dlAttr = extra.download ? ` download="${escapeHtml(extra.download)}"` : '';
      const extAttrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
      out += `<a${classAttr} href="${escapeHtml(href)}"${dlAttr}${extAttrs}>${labelHtml}</a>`;
    } else if (m[5] !== undefined) {
      out += `<strong>${renderInlineMarkdown(m[5], opts)}</strong>`;
    } else if (m[6] !== undefined) {
      const inner = renderInlineMarkdown(m[6], opts);
      if (emMode === 'serif-em') {
        out += `<em class="serif-em">${inner}</em>`;
      } else if (emMode === 'kw-callout') {
        out += `<span class="kw-callout">${inner}</span>`;
      } else {
        out += `<em>${inner}</em>`;
      }
    }
    lastIdx = m.index + m[0].length;
  }

  if (lastIdx < src.length) {
    out += escapeTextContent(src.slice(lastIdx));
  }
  return out;
}

// Parse standalone Markdown image line: ![alt](src "optional caption"){attrs}
export function parseMarkdownImageLine(line) {
  const m = String(line).trim().match(/^!\[((?:\\.|[^\]])*)\]\(([^)\s]+)(?:\s+"((?:\\.|[^"\\])*)")?\)(\{[^}]*\})?$/);
  if (!m) return null;
  const alt = m[1].replace(/\\\]/g, ']');
  const src = m[2];
  const caption = m[3] !== undefined ? m[3].replace(/\\"/g, '"') : '';
  const attrs = m[4] ? parseDirectiveAttrs(m[4]) : {};
  const autoDims = (!attrs.width || !attrs.height) ? readImageDimensions(src) : null;
  const width = attrs.width || (autoDims ? String(autoDims.width) : '');
  const height = attrs.height || (autoDims ? String(autoDims.height) : '');
  if (!width || !height) {
    throw new Error(`Could not determine width/height for image "${src}" (ensure file exists under public/ or pass {width=... height=...})`);
  }
  return { alt, src, caption, width, height, attrs };
}

// ---------------------------------------------------------------------------
// 3. Article Markdown Compiler (src/content/writing/<slug>/index.md)
// ---------------------------------------------------------------------------
export function compileArticleMarkdown(body, slug) {
  const trimmed = String(body || '').trim();
  // Backward-compatible pass-through if raw <ui-layout> template is ever supplied
  if (trimmed.startsWith('<ui-layout')) return trimmed;

  const lines = trimmed.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let currentHeading = '';
  let sectionItems = [];

  function flushSection() {
    if (!currentHeading && sectionItems.length === 0) return;
    const hAttr = currentHeading ? ` heading="${escapeHtml(currentHeading)}"` : '';
    blocks.push(`  <ui-article-section${hAttr}>\n    ${sectionItems.join('\n\n    ')}\n  </ui-article-section>`);
    currentHeading = '';
    sectionItems = [];
  }

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();
    if (!line) {
      i += 1;
      continue;
    }

    // Horizontal section break (---) starts a fresh unheaded section
    if (/^---+$/.test(line)) {
      flushSection();
      i += 1;
      continue;
    }

    // Section heading: ## Heading
    const h2 = line.match(/^##\s+(.+)$/);
    if (h2) {
      flushSection();
      currentHeading = h2[1].trim();
      i += 1;
      continue;
    }

    // Image figure: ![alt](src "caption"){hero wide paper}
    const img = parseMarkdownImageLine(line);
    if (img) {
      flushSection();
      const figAttrs = [];
      if (img.attrs.wide === 'true') figAttrs.push('wide="true"');
      if (img.attrs.hero === 'true' || img.attrs.priority === 'high') figAttrs.push('priority="high"');
      if (img.attrs.paper === 'true') figAttrs.push('paper="true"');
      figAttrs.push(`src="${escapeHtml(img.src)}"`);
      figAttrs.push(`width="${escapeHtml(img.width)}"`);
      figAttrs.push(`height="${escapeHtml(img.height)}"`);
      if (img.caption) figAttrs.push(`caption="${escapeHtml(img.caption)}"`);
      figAttrs.push(`alt="${escapeHtml(img.alt)}"`);
      blocks.push(`  <ui-article-figure ${figAttrs.join(' ')} />`);
      i += 1;
      continue;
    }

    // Attribution note inside section: ::note[...]
    const noteMatch = line.match(/^::note\[([\s\S]+)\]$/);
    if (noteMatch) {
      sectionItems.push(`<p class="article-note">${renderInlineMarkdown(noteMatch[1])}</p>`);
      i += 1;
      continue;
    }

    // Companion Spotify playlist: ::playlist[Title](src)
    const playlistMatch = line.match(/^::playlist\[([^\]]*)\]\(([^)]+)\)$/);
    if (playlistMatch) {
      flushSection();
      blocks.push(`  <ui-article-playlist src="${escapeHtml(playlistMatch[2].trim())}" title="${escapeHtml(playlistMatch[1].trim())}" />`);
      i += 1;
      continue;
    }

    // Interactive diagram: ::diagram[name]{caption="..." label="..."}
    const diagramMatch = line.match(/^::diagram\[([^\]]+)\](\{[^}]*\})?$/);
    if (diagramMatch) {
      flushSection();
      const dAttrs = parseDirectiveAttrs(diagramMatch[2] || '');
      const attrParts = [`name="${escapeHtml(diagramMatch[1].trim())}"`];
      if (dAttrs.caption) attrParts.push(`caption="${escapeHtml(dAttrs.caption)}"`);
      if (dAttrs.label) attrParts.push(`label="${escapeHtml(dAttrs.label)}"`);
      blocks.push(`  <ui-article-diagram ${attrParts.join(' ')} />`);
      i += 1;
      continue;
    }

    // Blockquote pull-quote: > Quote
    if (line.startsWith('>')) {
      flushSection();
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      let quoteRaw = quoteLines.join(' ').trim();
      let citeAttr = '';
      const citeTail = quoteRaw.match(/^(.*?)\s*(\{[^}]+\})$/);
      if (citeTail) {
        const qAttrs = parseDirectiveAttrs(citeTail[2]);
        if (qAttrs.cite) {
          citeAttr = ` cite="${escapeHtml(qAttrs.cite)}"`;
          quoteRaw = citeTail[1].trim();
        }
      }
      blocks.push(`  <ui-article-quote${citeAttr}>\n    ${renderInlineMarkdown(quoteRaw)}\n  </ui-article-quote>`);
      continue;
    }

    // Ordered list: 1. Item
    if (/^\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
        i += 1;
      }
      sectionItems.push(`<ol>\n      ${items.join('\n      ')}\n    </ol>`);
      continue;
    }

    // Unordered list: - Item
    if (/^-\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^-\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineMarkdown(lines[i].trim().replace(/^-\s+/, ''))}</li>`);
        i += 1;
      }
      sectionItems.push(`<ul>\n      ${items.join('\n      ')}\n    </ul>`);
      continue;
    }

    // Standard paragraph (collect consecutive non-special lines)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(?:##\s+|---+$|!\[|::|>|\d+\.\s+|-\s+)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    sectionItems.push(`<p>${renderInlineMarkdown(paraLines.join(' '))}</p>`);
  }

  flushSection();
  return `<ui-layout page="${escapeHtml(slug)}" active="writing">\n${blocks.join('\n\n')}\n</ui-layout>`;
}

// ---------------------------------------------------------------------------
// 4. Case Study & Shared Spread/Media Markdown Helpers
// ---------------------------------------------------------------------------
export function buildUiMediaTag(img, defaultVariant = '') {
  const parts = [];
  const variant = img.attrs.variant || defaultVariant;
  if (variant) parts.push(`variant="${escapeHtml(variant)}"`);
  if (img.attrs.bleed === 'true') parts.push('bleed="true"');
  if (img.attrs.paper === 'true') parts.push('paper="true"');
  if (img.attrs.scroll) {
    parts.push('scroll="true"');
    if (img.attrs.scroll !== 'true') {
      parts.push(`scroll-height="${escapeHtml(img.attrs.scroll)}"`);
    } else if (img.attrs['scroll-height']) {
      parts.push(`scroll-height="${escapeHtml(img.attrs['scroll-height'])}"`);
    }
  }
  parts.push(`src="${escapeHtml(img.src)}"`);
  parts.push(`width="${escapeHtml(img.width)}"`);
  parts.push(`height="${escapeHtml(img.height)}"`);
  if (img.attrs.fig) parts.push(`fig="${escapeHtml(img.attrs.fig)}"`);
  parts.push(`alt="${escapeHtml(img.alt)}"`);
  return `<ui-media ${parts.join(' ')} />`;
}

function buildSpecimenTag(name, attrs = {}) {
  const clean = name.trim();
  const parts = [];
  if (attrs.fig) parts.push(`fig="${escapeHtml(attrs.fig)}"`);
  if (attrs.alt) parts.push(`alt="${escapeHtml(attrs.alt)}"`);
  const suffix = parts.length ? ` ${parts.join(' ')}` : '';
  if (clean === 'square-editor') return `<ui-square-editor${suffix} />`;
  if (clean === 'square-flow') return `<ui-square-flow${suffix} />`;
  throw new Error(`Unknown case study specimen "::specimen[${clean}]"`);
}

export function parseSpreadBlockLines(blockLines, kicker = '', headerAttrs = {}) {
  const align = headerAttrs.align || 'left';
  let heading = headerAttrs.heading || '';
  let mobileSummary = headerAttrs.mobile || '';
  const textParas = [];
  const mediaNodes = [];

  let i = 0;
  while (i < blockLines.length) {
    const line = blockLines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }
    const headingKv = line.match(/^Heading:\s*(.+)$/);
    if (headingKv && !heading) {
      heading = headingKv[1].trim();
      i += 1;
      continue;
    }
    const mobileKv = line.match(/^Mobile:\s*(.+)$/);
    if (mobileKv) {
      mobileSummary = mobileKv[1].trim();
      i += 1;
      continue;
    }
    // Inline gallery inside spread: :::gallery{cols=3} ... :::
    const galStart = line.match(/^:::gallery(\{[^}]*\})?$/);
    if (galStart) {
      const gAttrs = parseDirectiveAttrs(galStart[1] || '');
      const cols = gAttrs.cols || '2';
      const items = [];
      i += 1;
      while (i < blockLines.length && !/^:::$/.test(blockLines[i].trim())) {
        const gl = blockLines[i].trim();
        if (gl) {
          const gImg = parseMarkdownImageLine(gl);
          if (!gImg) throw new Error(`Expected image inside :::gallery, got: "${gl}"`);
          items.push(`        ${buildUiMediaTag(gImg, 'inline')}`);
        }
        i += 1;
      }
      if (i < blockLines.length && /^:::$/.test(blockLines[i].trim())) i += 1;
      mediaNodes.push(`      <ui-media-grid inline="true" cols="${escapeHtml(cols)}">\n${items.join('\n')}\n      </ui-media-grid>`);
      continue;
    }
    // Interactive specimen inside spread: ::specimen[square-editor]{fig="FIG. 03" alt="..."}
    const specMatch = line.match(/^::specimen\[([^\]]+)\](\{[^}]*\})?$/);
    if (specMatch) {
      mediaNodes.push(`      ${buildSpecimenTag(specMatch[1], parseDirectiveAttrs(specMatch[2] || ''))}`);
      i += 1;
      continue;
    }
    // Standalone image inside spread
    const img = parseMarkdownImageLine(line);
    if (img) {
      mediaNodes.push(`      ${buildUiMediaTag(img, 'inline')}`);
      i += 1;
      continue;
    }
    // Prose paragraph
    const paraLines = [];
    while (
      i < blockLines.length &&
      blockLines[i].trim() &&
      !/^(?:Heading:|Mobile:|:::gallery|::specimen\[|!\[)/.test(blockLines[i].trim())
    ) {
      paraLines.push(blockLines[i].trim());
      i += 1;
    }
    textParas.push(`      <p class="editorial-body">${renderInlineMarkdown(paraLines.join(' '))}</p>`);
  }

  const spreadAttrs = [`align="${escapeHtml(align)}"`];
  if (kicker) spreadAttrs.push(`kicker="${escapeHtml(kicker)}"`);
  if (heading) spreadAttrs.push(`heading="${escapeHtml(heading)}"`);
  if (mobileSummary) spreadAttrs.push(`mobile-summary="${escapeHtml(mobileSummary)}"`);
  if (headerAttrs.class) spreadAttrs.push(`class="${escapeHtml(headerAttrs.class)}"`);

  const textSlot = `    <ui-spread-text>\n${textParas.join('\n')}\n    </ui-spread-text>`;
  const mediaSlot = `    <ui-spread-media>\n${mediaNodes.join('\n')}\n    </ui-spread-media>`;
  const inner = align === 'right' ? `${mediaSlot}\n${textSlot}` : `${textSlot}\n${mediaSlot}`;
  return `  <ui-spread ${spreadAttrs.join(' ')}>\n${inner}\n  </ui-spread>`;
}

export function compileCaseStudyMarkdown(frontmatter, body) {
  const pageKey = frontmatter.pageKey || frontmatter.slug;
  const headline = frontmatter.headline || '';
  const lines = String(body || '').trim().replace(/\r\n/g, '\n').split('\n');
  const blocks = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    // Chapter heading: ## 00 / Overview or ## 01 / Context
    const h2 = line.match(/^##\s+([0-9A-Za-z.]+)\s*\/\s*(.+)$/);
    if (h2) {
      const num = h2[1].trim();
      const title = h2[2].trim();
      i += 1;
      let lead = '';
      const overviewCols = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (!cur) {
          i += 1;
          continue;
        }
        if (/^(?:##\s+|###\s+|>\s*|!\[|::specimen\[)/.test(cur)) break;
        const leadKv = cur.match(/^Lead:\s*(.+)$/);
        if (leadKv) {
          lead = renderInlineMarkdown(leadKv[1].trim());
          i += 1;
          continue;
        }
        if (num === '00') {
          const pLines = [];
          while (
            i < lines.length &&
            lines[i].trim() &&
            !/^(?:##\s+|###\s+|>\s*|!\[|::specimen\[|Lead:)/.test(lines[i].trim())
          ) {
            pLines.push(lines[i].trim());
            i += 1;
          }
          overviewCols.push(`    <ui-col>\n      <p class="editorial-body">${renderInlineMarkdown(pLines.join(' '))}</p>\n    </ui-col>`);
        } else {
          break;
        }
      }
      const leadAttr = lead.replace(/"/g, '&quot;');
      if (num === '00') {
        blocks.push(`  <ui-overview num="${escapeHtml(num)}" label="${escapeHtml(title)}" lead="${leadAttr}">\n${overviewCols.join('\n')}\n  </ui-overview>`);
      } else {
        blocks.push(`  <ui-heading num="${escapeHtml(num)}" title="${escapeHtml(title)}" lead="${leadAttr}" />`);
      }
      continue;
    }

    // Optional section break divider (---)
    if (/^---+$/.test(line)) {
      i += 1;
      continue;
    }

    // Spread: ### Spread: Kicker {align=left}
    const spreadHdr = line.match(/^###\s+Spread(?::\s*([^{]+?))?\s*(\{[^}]*\})?$/);
    if (spreadHdr) {
      const kicker = (spreadHdr[1] || '').trim();
      const sAttrs = parseDirectiveAttrs(spreadHdr[2] || '');
      i += 1;
      const subLines = [];
      while (i < lines.length && !/^(?:##\s+|###\s+|>\s*|---+$)/.test(lines[i].trim())) {
        // Note: standalone top-level ::specimen[square-flow] can follow a spread;
        // inside a spread, square-editor is used, while square-flow is separated by blank line or ### / ::section.
        if (/^::specimen\[square-flow\]/.test(lines[i].trim())) break;
        subLines.push(lines[i]);
        i += 1;
      }
      blocks.push(parseSpreadBlockLines(subLines, kicker, sAttrs));
      continue;
    }

    // Index Grid: ### Index: Kicker {cols=4} or {variant=principles cols=3}
    const indexHdr = line.match(/^###\s+Index(?::\s*([^{]+?))?\s*(\{[^}]*\})?$/);
    if (indexHdr) {
      const kicker = (indexHdr[1] || '').trim();
      const iAttrs = parseDirectiveAttrs(indexHdr[2] || '');
      const cols = iAttrs.cols || '4';
      const isPrinciples = iAttrs.variant === 'principles';
      i += 1;
      const items = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (!cur) {
          i += 1;
          continue;
        }
        if (!cur.startsWith('- ')) break;
        // Format: - **Label** {glyph=...}: Body
        const itemMatch = cur.match(/^-\s+\*\*([^*]+)\*\*(?:\s*(\{[^}]*\}))?\s*:\s*(.+)$/);
        if (!itemMatch) {
          throw new Error(`Malformed index item in "${kicker}": "${cur}" (expected "- **Label**: Description")`);
        }
        const label = itemMatch[1].trim();
        const itemAttrs = parseDirectiveAttrs(itemMatch[2] || '');
        const itemBody = renderInlineMarkdown(itemMatch[3].trim());
        if (isPrinciples || itemAttrs.glyph) {
          items.push(`    <ui-index-item glyph="${escapeHtml(itemAttrs.glyph || label.toLowerCase())}" title="${escapeHtml(label)}">${itemBody}</ui-index-item>`);
        } else {
          items.push(`    <ui-index-item num="${escapeHtml(label)}">${itemBody}</ui-index-item>`);
        }
        i += 1;
      }
      const gridAttrs = [];
      if (isPrinciples) gridAttrs.push('variant="principles"');
      gridAttrs.push(`cols="${escapeHtml(cols)}"`);
      if (kicker) gridAttrs.push(`kicker="${escapeHtml(kicker)}"`);
      blocks.push(`  <ui-index-grid ${gridAttrs.join(' ')}>\n${items.join('\n')}\n  </ui-index-grid>`);
      continue;
    }

    // Gallery Grid: ### Gallery: Optional Kicker {cols=3} (optional Intro: ...)
    const galHdr = line.match(/^###\s+Gallery(?::\s*([^{]+?))?\s*(\{[^}]*\})?$/);
    if (galHdr) {
      const kicker = (galHdr[1] || '').trim();
      const gAttrs = parseDirectiveAttrs(galHdr[2] || '');
      const cols = gAttrs.cols || '2';
      let intro = gAttrs.intro || '';
      i += 1;
      const mediaItems = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (!cur) {
          i += 1;
          continue;
        }
        if (/^---+$/.test(cur)) {
          i += 1;
          break;
        }
        const introKv = cur.match(/^Intro:\s*(.+)$/);
        if (introKv) {
          intro = introKv[1].trim();
          i += 1;
          continue;
        }
        const gImg = parseMarkdownImageLine(cur);
        if (!gImg || gImg.attrs.bleed === 'true') break;
        mediaItems.push(`    ${buildUiMediaTag(gImg, 'inline')}`);
        i += 1;
      }
      const gridAttrs = [`cols="${escapeHtml(cols)}"`];
      if (kicker) gridAttrs.push(`kicker="${escapeHtml(kicker)}"`);
      if (intro) gridAttrs.push(`intro="${escapeHtml(intro)}"`);
      blocks.push(`  <ui-media-grid ${gridAttrs.join(' ')}>\n${mediaItems.join('\n')}\n  </ui-media-grid>`);
      continue;
    }

    // Pull Quote: > Quote
    if (line.startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(`  <ui-quote>\n    ${renderInlineMarkdown(qLines.join(' ').trim())}\n  </ui-quote>`);
      continue;
    }

    // Standalone interactive specimen: ::specimen[square-flow]{fig="FIG. 05C"}
    const specMatch = line.match(/^::specimen\[([^\]]+)\](\{[^}]*\})?$/);
    if (specMatch) {
      blocks.push(`  ${buildSpecimenTag(specMatch[1], parseDirectiveAttrs(specMatch[2] || ''))}`);
      i += 1;
      continue;
    }

    // Standalone figure plate: ![alt](src){bleed} or ![alt](src){fig="FIG. 01" scroll=600}
    const img = parseMarkdownImageLine(line);
    if (img) {
      blocks.push(`  ${buildUiMediaTag(img, '')}`);
      i += 1;
      continue;
    }

    throw new Error(`Unrecognized line in case study "${pageKey}": "${line}"`);
  }

  return `<ui-layout page="${escapeHtml(pageKey)}" headline="${escapeHtml(headline)}">\n${blocks.join('\n\n')}\n</ui-layout>`;
}

// ---------------------------------------------------------------------------
// 5. 404, Home, About, and Labs Markdown Compilers
// ---------------------------------------------------------------------------
export function compile404Markdown(frontmatter, body) {
  const headline = frontmatter.headline || 'Page not found.';
  const subhead = frontmatter.subhead || "The page you're looking for doesn't exist or has moved.";
  const eyebrow = frontmatter.eyebrow || 'Error 404';

  const lines = String(body || '').trim().replace(/\r\n/g, '\n').split('\n');
  let promptLine = '';
  const listItems = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('- ')) {
      listItems.push(`      <li>${renderInlineMarkdown(line.slice(2).trim())}</li>`);
    } else if (!promptLine) {
      promptLine = renderInlineMarkdown(line);
    }
  }

  return `<ui-layout
  page="404"
  headline="${escapeHtml(headline)}"
  subhead="${escapeHtml(subhead)}"
>
  <ui-split class="pad-bottom">
    <ui-rail>
      <p class="t-eyebrow">${escapeHtml(eyebrow)}</p>
    </ui-rail>
    <p class="t-subheading">${promptLine}</p>
    <ui-arrow-list>
${listItems.join('\n')}
    </ui-arrow-list>
  </ui-split>
</ui-layout>`;
}

function splitMarkdownSections(body, level = '##') {
  const lines = String(body || '').replace(/\r\n/g, '\n').split('\n');
  const sections = [];
  const re = new RegExp(`^${level}\\s+(.+)$`);
  let current = null;

  for (const rawLine of lines) {
    const m = rawLine.trim().match(re);
    if (m) {
      if (current) sections.push(current);
      current = { heading: m[1].trim(), lines: [] };
    } else if (current) {
      current.lines.push(rawLine);
    }
  }
  if (current) sections.push(current);
  return sections;
}

function buildHomePosterListHtml(hawkins, projects) {
  const items = [];
  if (hawkins && hawkins.name) {
    items.push(`        <li class="poster-item">
          <div class="poster-row poster-row--static"
               role="group"
               aria-label="${escapeHtml(hawkins.ariaLabel || hawkins.name)}"
               data-brand="netflix"
               data-plate-case="netflix-hawkins"
               data-plate-label="${escapeHtml(hawkins.plateLabel || 'FIG. 00 / NETFLIX · HAWKINS')}"
               data-plate-action="${escapeHtml(hawkins.plateAction || 'NDA · On Request')}">
            <div class="frame grid-12">
              <div class="poster-project">
                <h3 class="poster-project-name">${escapeHtml(hawkins.name)}</h3>
              </div>
              <div class="poster-logo-col">
                <img class="poster-logo poster-logo--netflix" src="/media/logos/netflix.svg" width="126" height="34" loading="lazy" decoding="async" alt="Netflix">
              </div>
              <p class="poster-desc">${renderInlineMarkdown(hawkins.description || '')}</p>
              <div class="poster-end">
                <span class="poster-nda">${escapeHtml(hawkins.badge || 'NDA')}</span>
                <svg class="poster-link-icon poster-link-icon--lock" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                  <rect x="6.5" y="12.5" width="15" height="10.5" rx="1.5" stroke="currentColor" stroke-width="1.5"/>
                  <path d="M9.75 12.5V9.5a4.25 4.25 0 0 1 8.5 0v3" stroke="currentColor" stroke-width="1.5"/>
                  <circle cx="14" cy="17.75" r="1.4" fill="currentColor"/>
                </svg>
              </div>
            </div>
          </div>
        </li>`);
  }

  for (const proj of projects) {
    const logoInkAttr = proj.logoInk ? `\n             data-logo-ink="${escapeHtml(proj.logoInk)}"` : '';
    items.push(`        <li class="poster-item">
          <a class="poster-row" href="${escapeHtml(proj.href)}"
             data-brand="${escapeHtml(proj.slug)}"${logoInkAttr}
             data-plate-case="${escapeHtml(proj.slug)}"
             data-plate-label="${escapeHtml(proj.plateLabel)}"
             data-plate-action="${escapeHtml(proj.plateAction || 'Inspect →')}">
            <div class="frame grid-12">
              <div class="poster-project">
                <h3 class="poster-project-name">${escapeHtml(proj.posterName || proj.label)}</h3>
              </div>
              <div class="poster-logo-col">
                <img class="poster-logo poster-logo--${escapeHtml(proj.slug)}" src="${escapeHtml(proj.heroLogo)}" width="${escapeHtml(proj.posterLogoW)}" height="${escapeHtml(proj.posterLogoH)}" loading="lazy" decoding="async" alt="${escapeHtml(proj.tag)}">
              </div>
              <p class="poster-desc">${renderInlineMarkdown(proj.posterDesc || '')}</p>
              <div class="poster-end">
                <svg class="poster-link-icon" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                  <g class="icon-arrow">
                    <path d="M5 14h17.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"/>
                    <path d="M16.5 7.5L23 14l-6.5 6.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter"/>
                  </g>
                </svg>
              </div>
            </div>
          </a>
        </li>`);
  }

  return items.join('\n\n');
}

export function injectHomeContent(templateHtml, homeDoc, projects = []) {
  if (!homeDoc) return templateHtml;
  const fm = homeDoc.data || {};
  const h2Sections = splitMarkdownSections(homeDoc.body || '', '##');
  const approachSec = h2Sections.find((s) => /^approach$/i.test(s.heading));
  const archSec = h2Sections.find((s) => /^under the hood$/i.test(s.heading));

  // Parse Approach manifesto + 3 tenets
  let manifestoHtml = '';
  const tenets = [];
  if (approachSec) {
    const preLines = [];
    let idx = 0;
    while (idx < approachSec.lines.length && !approachSec.lines[idx].trim().startsWith('### ')) {
      if (approachSec.lines[idx].trim()) preLines.push(approachSec.lines[idx].trim());
      idx += 1;
    }
    if (preLines.length) {
      manifestoHtml = `<p class="manifesto-copy">${renderInlineMarkdown(preLines.join(' '), { emMode: 'serif-em' })}</p>`;
    }
    const subSecs = splitMarkdownSections(approachSec.lines.slice(idx).join('\n'), '###');
    for (const t of subSecs) {
      let statement = '';
      const copyParts = [];
      for (const raw of t.lines) {
        const line = raw.trim();
        if (!line) continue;
        const hMatch = line.match(/^Heading:\s*(.+)$/);
        if (hMatch) {
          statement = renderInlineMarkdown(hMatch[1].trim(), { emMode: 'kw-callout' });
        } else {
          copyParts.push(line);
        }
      }
      tenets.push({
        eyebrow: t.heading,
        statement,
        copy: renderInlineMarkdown(copyParts.join(' ')),
      });
    }
  }

  // Parse Under the Hood (#architecture) intro + 6 chapters
  let archEyebrow = 'Under the Hood';
  let archHeadingHtml = '';
  const archLeads = [];
  const archChapters = [];

  if (archSec) {
    let idx = 0;
    let currentPara = [];
    const flushLead = (mobileOverride = '') => {
      if (!currentPara.length) return;
      archLeads.push({
        html: renderInlineMarkdown(currentPara.join(' '), { emMode: 'serif-em' }),
        mobile: mobileOverride,
      });
      currentPara = [];
    };

    while (idx < archSec.lines.length && !archSec.lines[idx].trim().startsWith('### ')) {
      const line = archSec.lines[idx].trim();
      if (!line) {
        flushLead();
        idx += 1;
        continue;
      }
      const eyeKv = line.match(/^Eyebrow:\s*(.+)$/);
      if (eyeKv) {
        archEyebrow = eyeKv[1].trim();
        idx += 1;
        continue;
      }
      const headKv = line.match(/^Heading:\s*(.+)$/);
      if (headKv) {
        archHeadingHtml = renderInlineMarkdown(headKv[1].trim(), { emMode: 'serif-em' });
        idx += 1;
        continue;
      }
      const mobKv = line.match(/^Mobile:\s*(.+)$/);
      if (mobKv) {
        if (currentPara.length) {
          flushLead(mobKv[1].trim());
        } else if (archLeads.length) {
          archLeads[archLeads.length - 1].mobile = mobKv[1].trim();
        }
        idx += 1;
        continue;
      }
      currentPara.push(line);
      idx += 1;
    }
    flushLead();

    const chapSecs = splitMarkdownSections(archSec.lines.slice(idx).join('\n'), '###');
    for (const c of chapSecs) {
      let titleHtml = '';
      let mobile = '';
      const copyLines = [];
      for (const raw of c.lines) {
        const line = raw.trim();
        if (!line) continue;
        const hKv = line.match(/^Heading:\s*(.+)$/);
        const mKv = line.match(/^Mobile:\s*(.+)$/);
        if (hKv) titleHtml = renderInlineMarkdown(hKv[1].trim(), { emMode: 'serif-em' });
        else if (mKv) mobile = mKv[1].trim();
        else copyLines.push(line);
      }
      archChapters.push({
        numLabel: c.heading,
        titleHtml,
        copyHtml: renderInlineMarkdown(copyLines.join(' '), { emMode: 'serif-em' }),
        mobile,
      });
    }
  }

  const hero = fm.hero || {};
  const sections = fm.sections || {};
  const archFoot = fm.architectureFooter || {};
  const gates = Array.isArray(archFoot.gates) ? archFoot.gates : [];

  const heroHtml = [
    `<span class="hero-step hero-step--1">${escapeHtml(hero.line1 || 'Shaping the')}</span>`,
    `          <span class="hero-step hero-step--2"><a class="hero-arch-link" id="hero-arch-door" href="#architecture" data-opal-open="architecture" aria-label="${escapeHtml(hero.archWord || 'architecture')}" aria-haspopup="dialog" aria-controls="architecture" aria-expanded="false"><em class="serif-em">${escapeHtml(hero.archWord || 'architecture')}</em></a></span>`,
    `          <span class="hero-step hero-step--3">${escapeHtml(hero.line3 || 'for quality.')}</span>`,
  ].join('\n');

  const archIntroParts = [
    `<span class="cs-eyebrow">${escapeHtml(archEyebrow)}</span>`,
    `              <h2 class="cs-h1" id="cs-modal-title">${archHeadingHtml}</h2>`,
    ...archLeads.map((p) => {
      const mAttr = p.mobile ? ` data-mobile-summary="${escapeHtml(p.mobile)}"` : '';
      return `              <p class="cs-lead"${mAttr}>${p.html}</p>`;
    }),
  ];

  const gatesHtml = gates
    .map((label, i) => `                  <ui-cs-gate num="${i + 1}" label="${escapeHtml(label)}" />`)
    .join('\n');

  let out = templateHtml;
  const replacements = {
    'home-hero': heroHtml,
    'scroll-label': escapeHtml(hero.scrollLabel || 'Scroll to explore'),
    'section-approach': escapeHtml(sections.approach || '01 / Approach'),
    'approach-manifesto': manifestoHtml,
    'section-work': escapeHtml(sections.work || '02 / Selected Work'),
    'poster-list-items': buildHomePosterListHtml(fm.hawkins, projects),
    'section-writing': escapeHtml(sections.writing || '03 / Writing & Speaking'),
    'arch-intro': archIntroParts.join('\n'),
    'arch-gates': gatesHtml,
    'arch-gate-foot': `<span class="cs-gate-log" id="cs-gate-log">${escapeHtml(archFoot.gatePassLog || 'All 6 checks passing · ready to ship.')}</span>\n                  <button type="button" class="cs-gate-reset-link" id="cs-gate-reset" hidden>${escapeHtml(archFoot.gateResetLabel || 'Restore all checks')}</button>`,
    'arch-repo-foot': `<span class="cs-mono">${escapeHtml(archFoot.tagline || "It's fun to build things 🤓")}</span>\n                <a class="cs-repo-link" href="${escapeHtml(archFoot.repoHref || 'https://github.com/joshmateo/portfolio')}" target="_blank" rel="noopener noreferrer">${escapeHtml(archFoot.repoLabel || 'View on GitHub ↗')}</a>`,
  };

  tenets.forEach((t, idx) => {
    replacements[`tenet-${idx}-head`] = `<p class="approach-eyebrow"><span>${escapeHtml(t.eyebrow)}</span></p>\n              <h3 class="approach-statement">${t.statement}</h3>`;
    replacements[`tenet-${idx}-copy`] = `<p class="approach-copy">${t.copy}</p>`;
  });

  archChapters.forEach((c, idx) => {
    const mAttr = c.mobile ? ` data-mobile-summary="${escapeHtml(c.mobile)}"` : '';
    replacements[`arch-chap-${idx + 1}`] = `<span class="cs-chap-num">${escapeHtml(c.numLabel)}</span>\n              <h3 class="cs-chap-title">${c.titleHtml}</h3>\n              <p class="cs-chap-copy"${mAttr}>${c.copyHtml}</p>`;
  });

  for (const [slotName, val] of Object.entries(replacements)) {
    out = out.replace(`<!--SLOT:${slotName}-->`, () => val);
  }
  return out;
}

const ABOUT_ROLE_LOGOS = {
  netflix: { src: '/media/logos/netflix.svg', width: 120, height: 32, alt: 'Netflix' },
  spotify: { src: '/media/logos/spotify.svg', width: 512, height: 123, alt: 'Spotify' },
  square: { src: '/media/logos/square.svg', width: 140, height: 36, alt: 'Square' },
  amplify: { src: '/media/logos/amplify.svg', width: 140, height: 36, alt: 'Amplify' },
};

function renderAboutCareerSpine(lines) {
  const nodes = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    // Career reflection quote: > Kicker: Quote text
    if (line.startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const rawQuote = qLines.join(' ').trim();
      const kMatch = rawQuote.match(/^([^:]+):\s*(.+)$/);
      const kicker = kMatch ? kMatch[1].trim() : 'Reflection';
      const qText = kMatch ? kMatch[2].trim() : rawQuote;
      nodes.push(`          <ui-career-quote kicker="${escapeHtml(kicker)}">${renderInlineMarkdown(qText)}</ui-career-quote>`);
      continue;
    }

    // Role block: ### Netflix {brand=netflix}
    const roleHdr = line.match(/^###\s+([^{]+?)(?:\s*(\{[^}]*\}))?$/);
    if (roleHdr) {
      const companyName = roleHdr[1].trim();
      const rAttrs = parseDirectiveAttrs(roleHdr[2] || '');
      const brand = (rAttrs.brand || companyName.toLowerCase().replace(/[^a-z0-9]+/g, '')).trim();
      i += 1;

      let years = '';
      let roleTitle = '';
      let headlineHtml = '';
      let mobileSummary = '';
      const tracks = [];
      const narrativeParas = [];
      let caseLinkHtml = '';

      while (i < lines.length && !/^(?:###\s+|>\s*)/.test(lines[i].trim())) {
        const cur = lines[i].trim();
        if (!cur) {
          i += 1;
          continue;
        }
        const yKv = cur.match(/^Years:\s*(.+)$/);
        const tKv = cur.match(/^Title:\s*(.+)$/);
        const hKv = cur.match(/^Headline:\s*(.+)$/);
        const mKv = cur.match(/^Mobile:\s*(.+)$/);
        if (yKv) {
          years = yKv[1].trim();
          i += 1;
          continue;
        }
        if (tKv) {
          roleTitle = tKv[1].trim();
          i += 1;
          continue;
        }
        if (hKv) {
          headlineHtml = renderInlineMarkdown(hKv[1].trim());
          i += 1;
          continue;
        }
        if (mKv) {
          mobileSummary = mKv[1].trim();
          i += 1;
          continue;
        }

        // Sub-track: #### 2026–Present · Leading Design Intelligence
        const trackHdr = cur.match(/^####\s+([^·|]+?)\s*[·|]\s*(.+)$/);
        if (trackHdr) {
          const trackDate = trackHdr[1].trim();
          const trackName = trackHdr[2].trim();
          i += 1;
          const tLines = [];
          while (
            i < lines.length &&
            lines[i].trim() &&
            !/^(?:###\s+|####\s+|>\s*)/.test(lines[i].trim())
          ) {
            tLines.push(lines[i].trim());
            i += 1;
          }
          tracks.push({
            date: trackDate,
            name: trackName,
            copyHtml: renderInlineMarkdown(tLines.join(' ')),
          });
          continue;
        }

        // Standalone link line: [Read Spotify case study →](/work/spotify-encore.html)
        const linkOnly = cur.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (linkOnly) {
          caseLinkHtml = `<a class="about-role-link" href="${escapeHtml(linkOnly[2].trim())}">${escapeHtml(linkOnly[1].trim())}</a>`;
          i += 1;
          continue;
        }

        // Narrative paragraph
        const pLines = [];
        while (
          i < lines.length &&
          lines[i].trim() &&
          !/^(?:###\s+|####\s+|>\s*|Years:|Title:|Headline:|Mobile:|\[[^\]]+\]\([^)]+\)$)/.test(lines[i].trim())
        ) {
          pLines.push(lines[i].trim());
          i += 1;
        }
        narrativeParas.push(`<p>${renderInlineMarkdown(pLines.join(' '))}</p>`);
      }

      const logoInfo = ABOUT_ROLE_LOGOS[brand];
      const logoOrWordmark = logoInfo
        ? `<img class="about-exp-logo about-exp-logo--${escapeHtml(brand)}" src="${escapeHtml(logoInfo.src)}" width="${logoInfo.width}" height="${logoInfo.height}" loading="lazy" decoding="async" alt="${escapeHtml(logoInfo.alt)}">`
        : `<p class="about-role-wordmark">${escapeHtml(companyName)}</p>`;

      let bodyInner = '';
      if (tracks.length > 0) {
        const tracksHtml = tracks
          .map(
            (tr) => `                <div class="about-role-track">
                  <span class="about-role-track-date">${escapeHtml(tr.date)}</span>
                  <h4 class="about-role-track-name">${escapeHtml(tr.name)}</h4>
                  <p>${tr.copyHtml}</p>
                </div>`
          )
          .join('\n');
        bodyInner = `              <div class="about-role-tracks">\n${tracksHtml}\n              </div>`;
      } else {
        const mAttr = mobileSummary ? ` data-mobile-summary="${escapeHtml(mobileSummary)}"` : '';
        const narItems = [...narrativeParas, ...(caseLinkHtml ? [caseLinkHtml] : [])]
          .map((item) => `                ${item}`)
          .join('\n');
        bodyInner = `              <div class="about-role-narrative"${mAttr}>\n${narItems}\n              </div>`;
      }

      nodes.push(`          <article class="about-spine-item about-role--${escapeHtml(brand)}">
            <div class="about-spine-rail">
              <div class="about-spine-node" aria-hidden="true">
                <ui-brand-glyph name="${escapeHtml(brand)}" class="about-glyph" />
              </div>
              <div class="about-spine-meta">
                <p class="about-role-years">${escapeHtml(years)}</p>
                ${logoOrWordmark}
                <p class="about-role-title">${escapeHtml(roleTitle)}</p>
              </div>
            </div>
            <div class="about-spine-body">
              <h3 class="about-role-headline">${headlineHtml}</h3>
${bodyInner}
            </div>
          </article>`);
      continue;
    }

    i += 1;
  }

  return nodes.join('\n\n');
}

function renderAboutElsewhere(sectionHeading, lines, elsewhereMeta = {}) {
  const numMatch = sectionHeading.match(/^([0-9A-Za-z.]+)\s*\/\s*(.+)$/);
  const chapNum = numMatch ? numMatch[1].trim() : '02';
  const chapLabel = numMatch ? numMatch[2].trim() : sectionHeading;

  let leadCopy = '';
  const bodyBlocks = [];
  let artistsCellHtml = '';
  let rotationCellHtml = '';

  let i = 0;
  while (i < lines.length && !/^(?:###\s+|>\s*)/.test(lines[i].trim())) {
    const cur = lines[i].trim();
    if (cur) leadCopy = leadCopy ? `${leadCopy} ${cur}` : cur;
    i += 1;
  }

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    // Spread: ### Spread: Kicker {align=left}
    const spreadHdr = line.match(/^###\s+Spread(?::\s*([^{]+?))?\s*(\{[^}]*\})?$/);
    if (spreadHdr) {
      const kicker = (spreadHdr[1] || '').trim();
      const sAttrs = parseDirectiveAttrs(spreadHdr[2] || '');
      i += 1;
      const subLines = [];
      while (i < lines.length && !/^(?:###\s+|>\s*)/.test(lines[i].trim())) {
        subLines.push(lines[i]);
        i += 1;
      }
      bodyBlocks.push(parseSpreadBlockLines(subLines, kicker, sAttrs));
      continue;
    }

    // Pull quote: > Quote
    if (line.startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      bodyBlocks.push(`      <ui-quote>\n        ${renderInlineMarkdown(qLines.join(' ').trim())}\n      </ui-quote>`);
      continue;
    }

    // Ledger cell: ### 02.4 / Collected Tattoo Artists or ### 02.5 / On Rotation
    const cellHdr = line.match(/^###\s+([0-9.]+)\s*\/\s*(.+)$/);
    if (cellHdr) {
      const cellNum = cellHdr[1].trim();
      const cellTitle = cellHdr[2].trim();
      i += 1;
      const pLines = [];
      const listLinks = [];
      let playlistTag = '';

      while (i < lines.length && !/^(?:###\s+|>\s*)/.test(lines[i].trim())) {
        const cur = lines[i].trim();
        if (!cur) {
          i += 1;
          continue;
        }
        if (cur.startsWith('- ')) {
          const lm = cur.slice(2).trim().match(/^\[([^\]]+)\]\(([^)]+)\)$/);
          if (lm) {
            listLinks.push(`                  <li><a href="${escapeHtml(lm[2].trim())}" target="_blank" rel="noopener noreferrer"><span>${escapeHtml(lm[1].trim())}</span><span class="about-coda-artist-arrow" aria-hidden="true">↗</span></a></li>`);
          }
          i += 1;
          continue;
        }
        const plMatch = cur.match(/^::playlist\[([^\]]*)\]\(([^)]+)\)$/);
        if (plMatch) {
          playlistTag = `<iframe src="${escapeHtml(plMatch[2].trim())}" width="100%" height="80" loading="lazy" allow="encrypted-media" title="${escapeHtml(plMatch[1].trim() || "Josh Mateo's playlist")}"></iframe>`;
          i += 1;
          continue;
        }
        pLines.push(cur);
        i += 1;
      }

      if (listLinks.length > 0) {
        artistsCellHtml = `            <div class="about-coda-cell">
              <div>
                <h3 class="editorial-kicker"><span>${escapeHtml(cellNum)}</span>${escapeHtml(cellTitle)}</h3>
                <p class="editorial-body">${renderInlineMarkdown(pLines.join(' '))}</p>
                <ul class="about-coda-artists">
${listLinks.join('\n')}
                </ul>
              </div>
            </div>`;
      } else if (playlistTag) {
        rotationCellHtml = `            <div class="about-coda-cell">
              <div>
                <h3 class="editorial-kicker"><span>${escapeHtml(cellNum)}</span>${escapeHtml(cellTitle)}</h3>
                <p class="editorial-body">${renderInlineMarkdown(pLines.join(' '))}</p>
              </div>
              <div class="about-spotify-frame">
                ${playlistTag}
              </div>
            </div>`;
      }
      continue;
    }

    i += 1;
  }

  const currentCity = elsewhereMeta.currentCity || 'Seattle, WA';
  const pastCities = Array.isArray(elsewhereMeta.pastCities) ? elsewhereMeta.pastCities : [];
  const pastHtml = pastCities.map((c) => `                <li class="is-past">${escapeHtml(c)}</li>`).join('\n');

  const headerHtml = `      <section class="case-chapter">
        <div class="frame grid-12">
          <div class="case-chapter-rail">
            <h2 class="case-chapter-title"><span class="case-chapter-num">${escapeHtml(chapNum)}</span>/ ${escapeHtml(chapLabel)}</h2>
          </div>
          <div class="case-chapter-lead about-coda-lead">
            <p class="case-chapter-lead-copy">${renderInlineMarkdown(leadCopy)}</p>
            <div class="about-coda-route">
              <span class="about-coda-current"><svg class="about-coda-pin" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 14.2S3.2 9.9 3.2 6.4a4.8 4.8 0 1 1 9.6 0C12.8 9.9 8 14.2 8 14.2Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="miter"/><circle cx="8" cy="6.4" r="1.5" stroke="currentColor" stroke-width="1.2"/></svg>${escapeHtml(currentCity)}</span>
              <ul class="about-coda-cities" aria-label="Previous cities lived">
${pastHtml}
              </ul>
            </div>
          </div>
        </div>
      </section>`;

  const ledgerHtml = (artistsCellHtml || rotationCellHtml)
    ? `      <section class="about-coda-ledger" aria-label="Collected artists and playlist">
        <div class="frame">
          <div class="about-coda-grid about-coda-grid--2">
${[artistsCellHtml, rotationCellHtml].filter(Boolean).join('\n\n')}
          </div>
        </div>
      </section>`
    : '';

  return [headerHtml, ...bodyBlocks, ledgerHtml].filter(Boolean).join('\n\n');
}

export function injectAboutContent(templateHtml, aboutDoc) {
  if (!aboutDoc) return templateHtml;
  const fm = aboutDoc.data || {};
  const hero = fm.hero || {};
  const stats = Array.isArray(fm.stats) ? fm.stats : [];
  const portrait = fm.portrait || {};

  const h2Secs = splitMarkdownSections(aboutDoc.body || '', '##');
  const expSec = h2Secs.find((s) => /experience/i.test(s.heading));
  const careerSec = h2Secs.find((s) => /^career$/i.test(s.heading));
  const elsewhereSec = h2Secs.find((s) => /elsewhere/i.test(s.heading));

  // Stats cells
  const statsHtml = stats
    .map((st) => {
      const tenureAttr = st.tenureStart ? ` data-tenure-start="${escapeHtml(st.tenureStart)}"` : '';
      return `            <div class="hero-meta-cell">
              <dt class="bay-label">${escapeHtml(st.label)}</dt>
              <dd class="bay-copy"><strong${tenureAttr}>${escapeHtml(st.value)}</strong><br>${escapeHtml(st.detail)}</dd>
            </div>`;
    })
    .join('\n');

  // Experience intro
  let expLeftHtml = '';
  if (expSec) {
    const paras = [];
    let resumeLinkHtml = '';
    let cur = [];
    const flushP = () => {
      if (!cur.length) return;
      paras.push(cur.join(' '));
      cur = [];
    };
    for (const raw of expSec.lines) {
      const line = raw.trim();
      if (!line) {
        flushP();
        continue;
      }
      const linkOnly = line.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkOnly) {
        flushP();
        resumeLinkHtml = `<a class="resume-link" href="${escapeHtml(linkOnly[2].trim())}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkOnly[1].trim())}</a>`;
        continue;
      }
      cur.push(line);
    }
    flushP();

    const pTags = paras.map((p, idx) =>
      idx === 0
        ? `            <p class="about-exp-lead">${renderInlineMarkdown(p, { emMode: 'serif-em' })}</p>`
        : `            <p class="about-intro-sub">${renderInlineMarkdown(p)}</p>`
    );
    if (resumeLinkHtml) pTags.push(`            ${resumeLinkHtml}`);

    expLeftHtml = `          <div class="about-exp-top">
            <h2 class="case-chapter-title">${escapeHtml(expSec.heading)}</h2>
          </div>
          <div class="about-exp-mid">
${pTags.join('\n')}
          </div>`;
  }

  const spineHtml = careerSec ? renderAboutCareerSpine(careerSec.lines) : '';
  const elsewhereHtml = elsewhereSec
    ? renderAboutElsewhere(elsewhereSec.heading, elsewhereSec.lines, fm.elsewhere || {})
    : '';

  const replacements = {
    'about-hero-step1': escapeHtml(hero.line1 || 'I make things'),
    'about-hero-step2-prefix': renderInlineMarkdown(hero.line2 || 'for the *internet*', { emMode: 'serif-em' }),
    'about-meta-cells': statsHtml,
    'about-exp-left': expLeftHtml,
    'about-portrait-alt': escapeHtml(portrait.alt || 'Portrait of Josh Mateo smiling'),
    'about-portrait-cap': `<span class="editorial-plate-fig">${escapeHtml(portrait.fig || 'FIG. 00')}</span>\n            <span class="editorial-plate-desc">${escapeHtml(portrait.caption || 'Josh Mateo portrait relief. Hover or touch to bloom layers.')}</span>`,
    'about-career-spine': spineHtml,
    'about-elsewhere': elsewhereHtml,
  };

  let out = templateHtml;
  for (const [slotName, val] of Object.entries(replacements)) {
    out = out.replace(`<!--SLOT:${slotName}-->`, () => val);
  }
  return out;
}

export function injectLabsArchiveContent(labsHtml, labsDoc) {
  if (!labsDoc?.data?.studies) return labsHtml;
  const studies = labsDoc.data.studies;
  const first = studies[0];
  if (!first) return labsHtml;

  let out = labsHtml;
  const toolsHtml = Array.isArray(first.tools)
    ? first.tools.map((t) => `                <li>${escapeHtml(t)}</li>`).join('\n')
    : '';

  // Hydrate initial SSR card for study 01 + embed JSON dossier payload so labs-home.js stays in sync
  const replacements = {
    'labs-init-num': escapeHtml(first.id || '01'),
    'labs-init-h1': escapeHtml((first.title || 'SCULPT').toUpperCase()),
    'labs-init-domain': escapeHtml(first.domain || 'TOPOGRAPHY'),
    'labs-init-status': escapeHtml(first.cardStatus || 'ACTIVE'),
    'labs-init-desc': escapeHtml(first.description || ''),
    'labs-init-tools': toolsHtml,
    'labs-init-spec0': escapeHtml(first.specs?.[0] || ''),
    'labs-init-spec1': escapeHtml(first.specs?.[1] || ''),
    'labs-init-fps': escapeHtml(first.fps || ''),
    'labs-dossier-json': `<script id="labs-dossier-data" type="application/json">${JSON.stringify(
      studies.map((s) => ({
        slug: s.slug,
        id: s.id,
        name: s.title,
        domain: s.domain,
        status: s.cardStatus || 'ACTIVE',
        desc: s.description,
        inquiry: s.inquiry,
        fps: s.fps,
        specs: s.specs,
        tools: s.tools,
      }))
    ).replace(/<\//g, '<\\/')}</script>`,
  };

  for (const [slotName, val] of Object.entries(replacements)) {
    out = out.replace(`<!--SLOT:${slotName}-->`, () => val);
  }
  return out;
}

export function injectLabStudyNotes(labBodyHtml, dossier) {
  if (!dossier || !Array.isArray(dossier.notes) || dossier.notes.length === 0) {
    return labBodyHtml;
  }
  const parasHtml = dossier.notes
    .map((p) => `          <p>${renderInlineMarkdown(p)}</p>`)
    .join('\n');
  return labBodyHtml.replace('<!--SLOT:lab-study-notes-->', () => parasHtml);
}
