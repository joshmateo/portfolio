import { escapeHtml, stripTagsPlain } from './utils.mjs';

// Deterministic mobile case-study copy condenser & asset curator (build-time, zero client shift)
const CASE_TRAILING_TAIL_RE = /,\s+(?:art directing|whether|including|usually while|especially|which\b|while\b).*$/i;
const CASE_LEADERSHIP_RE = /\b(?:system|systems|lead|leader|leadership|architecture|infrastructure|platform|organization|standards|guidelines|strategy|scale|structural|encore|hawkins|formalize|formalized|conviction|craft|increase|lift|upgrades|conversion|baseline|adoption|surged|invest)\b/gi;
const CASE_ORPHAN_OPENER_RE = /^(?:(?:This|That|These|Those|It)\b|\S+\s+\S+\s+also\b|\S+\s+also\b)/i;
const CASE_DANGLING_END_RE = /\b(?:and|or|but|so|the|a|an|to|of|for|with|in|on|at|by|from|into|across|about)\s*[.!?]$/i;
const CASE_FINITE_VERB_RE = /\b(?:led|shipped|designed|built|shaped|trained|taught|pushed|meant|began|created|defined|pioneered|united|helped|proved|gave|was|were|is|are|have|has|had|felt|lived|worked|became|drove|brought|took|made|kept|can|could|would|should|flip|adapt|adapts|encode|encodes|keep|keeps|pull|pulls|share|shares|compile|compiles|verify|verifies|scale|scales|define|defines|require|requires|stop|stops|regress|regresses|produce|produces|carry|carries|[a-z]{3,}ed)\b/i;

function condenseCaseParagraphs(texts) {
  const candidates = [];
  texts.forEach((pText, pIdx) => {
    const sentences = (String(pText).replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]+/g) || [])
      .map((s) => s.trim());
    sentences.forEach((raw) => {
      let clean = raw;
      if (clean.length > 210) {
        const trimmed = clean.replace(CASE_TRAILING_TAIL_RE, '.');
        if (trimmed.length >= 90) clean = trimmed;
      }
      if (clean.length > 260 && clean.includes(':')) {
        const beforeColon = clean.split(':')[0].trim();
        if (beforeColon.length >= 80 && CASE_FINITE_VERB_RE.test(beforeColon)) {
          clean = beforeColon.replace(/[,;:\s]+$/, '') + '.';
        }
      }
      const issues = [];
      if (clean.length < 95) issues.push('too-short');
      if (clean.length > 290) issues.push('too-long');
      if (CASE_ORPHAN_OPENER_RE.test(clean)) issues.push('orphan-anaphora');
      if (CASE_DANGLING_END_RE.test(clean)) issues.push('dangling-end');
      if (!CASE_FINITE_VERB_RE.test(clean)) issues.push('missing-verb');
      if (!/[.!?]$/.test(clean)) issues.push('missing-terminal-punct');
      const leadershipHits = (clean.match(CASE_LEADERSHIP_RE) || []).length;
      const sweetSpotDelta = Math.abs(195 - clean.length);
      const score = (issues.length === 0 ? 1000 : 0)
        - (issues.length * 250)
        + (leadershipHits * 85)
        + (pIdx > 0 ? 35 : 0)
        - (raw.length < 65 ? 160 : 0)
        - (CASE_ORPHAN_OPENER_RE.test(raw) ? 300 : 0)
        - (sweetSpotDelta * 0.4);
      candidates.push({ text: clean, issues, score });
    });
  });
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || { text: texts[0] || '', issues: ['empty'], score: -999 };
}

const MOBILE_KEEP_WIDE_SRCS = ['02-brand-elements.webp'];
const MOBILE_OPTIONAL_ASSET_SRCS = [
  '02-current.webp', 'workshop-01.webp', 'workshop-02.webp', 'workshop-03.webp',
  'ex-home.webp', 'ex-premium.webp', 'ex-article.webp', '05-D-Success.webp', '06-D-Account-01.webp',
  '04-editing-items.webp', '04-editing-events.webp', '04-editing-donations.webp',
  '03-explorations-templates.webp', 'edit-item-01.webp', 'edit-item-02.webp', 'edit-item-03.webp', 'edit-item-04.webp',
  '10-order-management.webp', '11-order-management.webp', '12-order-management.webp',
  'styleguide-01.webp', 'styleguide-02.webp', 'exten-01.webp', 'exten-02.webp',
  '01-amplify-homepage-full.webp', '01-amplify-homepage-nav.webp',
  '05-process-01.webp', '05-process-02.webp', '05-process-03.webp',
  '08-amplify-dev-landing.webp', '08-amplify-dev-form.webp'
];

function isMobileOptionalAsset(src = '', width = 0, height = 0) {
  const s = String(src || '');
  const w = parseFloat(width) || 0;
  const h = parseFloat(height) || 0;
  const tooWide = (w > 0 && h > 0 && (w / h) >= 2.5) && !MOBILE_KEEP_WIDE_SRCS.some((name) => s.includes(name));
  return tooWide || MOBILE_OPTIONAL_ASSET_SRCS.some((name) => s.includes(name));
}

// ---------------------------------------------------------------------------
// 4b. Deterministic Mobile Enhancers & Grammar Linter (Single Source of Truth)
// ---------------------------------------------------------------------------
const MOBILE_TRAILING_TAIL_RE = /,\s+(?:art directing|whether|including|usually while|especially|which\b|while\b).*$/i;
const MOBILE_LEADERSHIP_RE = /\b(?:system|systems|lead|leader|leadership|architecture|infrastructure|platform|organization|standards|guidelines|strategy|scale|structural|encore|hawkins|formalize|conviction|craft)\b/gi;
const MOBILE_ORPHAN_OPENER_RE = /^(?:That|This|It)\s+(?:proved|meant|became|created|pushed|was|were)\b/i;
const MOBILE_DANGLING_END_RE = /\b(?:and|or|but|so|the|a|an|to|of|for|with|in|on|at|by|from|into|across|about)\s*[.!?]$/i;
const MOBILE_FINITE_VERB_RE = /\b(?:led|shipped|designed|built|shaped|trained|taught|pushed|meant|began|created|defined|pioneered|united|helped|proved|gave|guided|was|were|is|are|have|has|had|felt|lived|worked|became|shares|pulls|gives|keep|keeps|makes|make|stays|stay|adapt|adapts|flip|encodes|compiles|verify|verifies|requires|scales|produces|shifts|moves|stops|brings|holds|carries|works|work|runs|set|sets|flows|check|checks|catch|catches|ships|talk|leaves)\b/i;

function stripSafeTrailingTail(sentence) {
  let s = sentence.replace(/\s+/g, ' ').trim();
  if (s.length > 210) {
    const trimmed = s.replace(MOBILE_TRAILING_TAIL_RE, '.');
    if (trimmed.length >= 90) s = trimmed;
  }
  if (s.length > 260 && s.includes(':')) {
    const beforeColon = s.split(':')[0].trim();
    if (beforeColon.length >= 80 && MOBILE_FINITE_VERB_RE.test(beforeColon)) {
      s = beforeColon.replace(/[,;:\s]+$/, '') + '.';
    }
  }
  return s;
}

function lintCondensedSentence(text) {
  const issues = [];
  if (text.length < 95) issues.push('too-short');
  if (text.length > 290) issues.push('too-long');
  if (MOBILE_ORPHAN_OPENER_RE.test(text)) issues.push('orphan-anaphora');
  if (MOBILE_DANGLING_END_RE.test(text)) issues.push('dangling-end');
  if (!MOBILE_FINITE_VERB_RE.test(text)) issues.push('missing-verb');
  if (!/[.!?]$/.test(text)) issues.push('missing-terminal-punct');
  return issues;
}

function decodeBasicEntities(str) {
  return str
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, "'")
    .replace(/&lsquo;/g, "'")
    .replace(/&ldquo;/g, '"')
    .replace(/&rdquo;/g, '"')
    .replace(/&quot;/g, '"')
    .replace(/&ndash;/g, '–')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function condenseNarrativeParagraphs(paraTexts) {
  const candidates = [];
  paraTexts.forEach((pText, pIdx) => {
    const sentences = (pText.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]+/g) || [])
      .map((s) => s.trim());
    for (const raw of sentences) {
      const clean = stripSafeTrailingTail(raw);
      const issues = lintCondensedSentence(clean);
      const leadershipHits = (clean.match(MOBILE_LEADERSHIP_RE) || []).length;
      const sweetSpotDelta = Math.abs(195 - clean.length);
      const score = (issues.length === 0 ? 1000 : 0)
        - (issues.length * 250)
        + (leadershipHits * 85)
        + (pIdx > 0 ? 35 : 0)
        - (raw.length < 65 ? 160 : 0)
        - (MOBILE_ORPHAN_OPENER_RE.test(raw) ? 300 : 0)
        - (sweetSpotDelta * 0.4);
      candidates.push({ text: clean, issues, score });
    }
  });
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || { text: '', issues: ['empty'], score: -999 };
}

function injectMobileEnhancements(html, pageKey) {
  let out = html;

  if (pageKey === 'index') {
    // Clone desktop hover-plate geometric glyphs into each poster-row for mobile Visual Posters
    const glyphsByBrand = {};
    for (const m of out.matchAll(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/g)) {
      const attrs = m[1];
      if (!/\bclass="[^"]*\bhover-plate-glyph\b/.test(attrs)) continue;
      const brand = attrs.match(/\bdata-brand="([^"]+)"/)?.[1];
      if (!brand) continue;
      const cleanAttrs = attrs
        .replace(/\bhidden\b/g, '')
        .replace(/\bhover-plate-glyph\b/, 'poster-mobile-glyph')
        .replace(/\s+/g, ' ')
        .trim();
      glyphsByBrand[brand] = `<svg ${cleanAttrs}>${m[2]}</svg>`;
    }

    out = out.replace(
      /(<(?:a|div)\b([^>]*)>\s*<div class="frame grid-12">)/g,
      (full, openTag, attrs) => {
        if (!/\bclass="[^"]*\bposter-row\b/.test(attrs)) return full;
        const brand = attrs.match(/\bdata-brand="([^"]+)"/)?.[1];
        const plateLabel = attrs.match(/\bdata-plate-label="([^"]+)"/)?.[1];
        const svg = brand && glyphsByBrand[brand];
        if (!svg || !plateLabel) return full;
        return `${openTag}\n              <div class="poster-mobile-stage" aria-hidden="true">${svg}<span class="poster-mobile-fig">${plateLabel}</span></div>`;
      }
    );

    // Deterministically condense Architecture modal copy for mobile viewports (honoring optional data-mobile-summary)
    const csLintNotes = [];
    let csCopyIdx = 0;
    out = out.replace(
      /<p class="(cs-lead|cs-chap-copy)"(?:\s+data-mobile-summary="([^"]*)")?>([\s\S]*?)<\/p>/g,
      (full, cls, explicitMob, inner) => {
        csCopyIdx += 1;
        if (explicitMob && explicitMob.trim()) {
          const decodedMob = decodeBasicEntities(explicitMob.trim());
          return `<p class="${cls} cs-copy-desktop">${inner}</p>\n              <p class="${cls} cs-mobile-summary">${escapeHtml(decodedMob)}</p>`;
        }
        const plain = decodeBasicEntities(inner.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
        const result = condenseNarrativeParagraphs([plain]);
        const summaryText = result.text || plain;
        if (result.issues.length > 0) {
          csLintNotes.push(`Architecture copy #${csCopyIdx} auto-summary note (${result.issues.join(', ')}): "${summaryText}"`);
        }
        return `<p class="${cls} cs-copy-desktop">${inner}</p>\n              <p class="${cls} cs-mobile-summary">${escapeHtml(summaryText)}</p>`;
      }
    );
    if (csLintNotes.length > 0 && process.env.CONDENSER_WARN === '1') {
      console.warn(`[condenser] ${csLintNotes.join('\n[condenser] ')}`);
    }
  }

  if (pageKey === 'about') {
    // Generate deterministic condensed mobile summaries from desktop prose (honoring optional data-mobile-summary)
    const lintNotes = [];
    let chapterIdx = 0;
    out = out.replace(
      /<div class="about-role-narrative"(?:\s+data-mobile-summary="([^"]*)")?>([\s\S]*?)(<\/div>)/g,
      (full, explicitMob, inner, close) => {
        chapterIdx += 1;
        const paraTexts = [...inner.matchAll(/<p>([\s\S]*?)<\/p>/g)]
          .map((m) => decodeBasicEntities(m[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim());
        if (!paraTexts.length) return full;

        let summaryText = '';
        if (explicitMob && explicitMob.trim()) {
          summaryText = decodeBasicEntities(explicitMob.trim());
        } else {
          const result = condenseNarrativeParagraphs(paraTexts);
          summaryText = result.text || paraTexts[0];
          if (result.issues.length > 0) {
            lintNotes.push(`About chapter #${chapterIdx} auto-summary note (${result.issues.join(', ')}): "${summaryText}"`);
          }
        }
        const taggedInner = inner.replace(/<p>/g, '<p class="about-role-desktop-p">');
        return `<div class="about-role-narrative">\n                <p class="about-role-mobile-summary">${escapeHtml(summaryText)}</p>${taggedInner}${close}`;
      }
    );
    if (lintNotes.length > 0 && process.env.CONDENSER_WARN === '1') {
      console.warn(`[condenser] ${lintNotes.join('\n[condenser] ')}`);
    }
  }

  return out;
}

export { condenseCaseParagraphs, isMobileOptionalAsset, injectMobileEnhancements };
