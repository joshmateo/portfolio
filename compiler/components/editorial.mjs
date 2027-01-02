import { REG_MARKS_HTML, renderWritingGlyph } from './shell.mjs';
import { escapeHtml, stripTagsPlain } from '../utils.mjs';
import { condenseCaseParagraphs, isMobileOptionalAsset } from '../condenser.mjs';

function renderQuotePlate({ slot, kicker, secClass, career = false }) {
  const cleaned = slot.trim().replace(/^[“"]/, '').replace(/[”"]$/, '').trim();
  const plateCls = career ? 'quote-plate quote-plate--career' : 'quote-plate';
  const plateHtml = `<div class="${plateCls}">
          <span class="quote-plate-reg quote-plate-reg--tl" aria-hidden="true"></span>
          <span class="quote-plate-reg quote-plate-reg--tr" aria-hidden="true"></span>
          <span class="quote-plate-reg quote-plate-reg--bl" aria-hidden="true"></span>
          <span class="quote-plate-reg quote-plate-reg--br" aria-hidden="true"></span>
          <div class="quote-plate-rail">
            <p class="quote-plate-kicker">${escapeHtml(kicker)}</p>
            <svg class="quote-plate-glyph" viewBox="0 0 116 92" fill="none" aria-hidden="true">
              <path class="quote-plate-stroke" d="M12 52 H46 V86 H12 Z M12 52 C12 24 26 10 46 6"/>
              <path class="quote-plate-stroke" d="M62 52 H96 V86 H62 Z M62 52 C62 24 76 10 96 6"/>
              <circle class="quote-plate-dot" cx="46" cy="6" r="2.5"/>
              <circle class="quote-plate-dot" cx="96" cy="6" r="2.5"/>
            </svg>
          </div>
          <blockquote class="quote-plate-body">${cleaned}</blockquote>
        </div>`;

  if (career) {
    return `<div class="${secClass || 'about-spine-quote-band'}">
            ${plateHtml}
          </div>`;
  }

  return `<section class="${secClass}">
      <div class="frame">
        ${plateHtml}
      </div>
    </section>`;
}

function renderWritingCard({ href, external, meta, glyph, title, hook, action }) {
  const isExternal = external === true || external === 'true';
  const extAttrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
  const rawMeta = (meta || '').trim();
  const ym = rawMeta.match(/^(.*?)\s*·\s*(\d{4})$/);
  let leftMeta = ym ? ym[1].trim() : rawMeta;
  const yearMeta = ym ? ym[2] : '';
  if (leftMeta && !isExternal && !/\b(article|keynote|talk)\b/i.test(leftMeta)) {
    leftMeta = `${leftMeta} · Article`;
  }
  return `<li>
              <a class="publication-card" href="${escapeHtml(href || '#')}"${extAttrs}>
                <div class="publication-card-meta">
                  <span class="publication-card-idx"><span class="publication-card-dot" aria-hidden="true"></span>${escapeHtml(leftMeta)}</span>${yearMeta ? `\n                  <span>${escapeHtml(yearMeta)}</span>` : ''}
                </div>
                <div class="publication-card-graphic" aria-hidden="true">
                  ${REG_MARKS_HTML}
                  ${renderWritingGlyph(glyph || '', 'publication-glyph')}
                </div>
                <div class="publication-card-body">
                  <h3 class="publication-title">${escapeHtml(title || '')}</h3>
                  <p class="publication-hook">${escapeHtml(hook || '')}</p>
                  <div class="publication-card-foot">
                    <span class="publication-card-action">${escapeHtml(action || 'Read the article →')}</span>
                  </div>
                </div>
              </a>
            </li>`;
}

function createEditorialComponents({ siteData }) {
  const { writing = [] } = siteData;

  return {
    heading(attrs) {
      const numHtml = attrs.num ? `<span class="case-chapter-num">${escapeHtml(attrs.num)}</span>/ ` : '';
      const leadHtml = attrs.lead ? `\n        <p class="case-chapter-lead">${attrs.lead}</p>` : '';
      return `<section class="case-chapter">
      <div class="frame grid-12">
        <div class="case-chapter-rail">
          <h2 class="case-chapter-title">${numHtml}${escapeHtml(attrs.title)}</h2>
        </div>${leadHtml}
      </div>
    </section>`;
    },

    overview(attrs, slot) {
      const label = attrs.label || 'Overview';
      const num = attrs.num || '00';
      const leadHtml = attrs.lead ? `<p class="editorial-lead">${attrs.lead}</p>` : '';
      const cols = [];
      const colRe = /<!--UI_COL-->([\s\S]*?)<!--\/UI_COL-->/g;
      let m;
      while ((m = colRe.exec(slot)) !== null) {
        cols.push(m[1].trim());
      }
      let extraHtml = '';
      if (cols.length >= 2) {
        const plainTexts = cols.map((c) => stripTagsPlain(c));
        const combinedLen = plainTexts[0].length + plainTexts[1].length;
        const mobileText = combinedLen <= 250
          ? `${plainTexts[0]} ${plainTexts[1]}`
          : (condenseCaseParagraphs(plainTexts).text || plainTexts[1] || plainTexts[0]);
        const col0Html = cols[0].replace(/class="editorial-body"/g, 'class="editorial-body case-desktop-p"');
        const mobileP = `\n          <p class="editorial-body case-mobile-summary">${escapeHtml(mobileText)}</p>`;
        extraHtml = `\n        <div class="editorial-overview-sub">${col0Html}${mobileP}</div>`
          + cols.slice(1).map((c) => `\n        <div class="editorial-overview-sub-2">${c}</div>`).join('');
      } else if (cols.length === 1) {
        extraHtml = `\n        <div class="editorial-overview-sub">${cols[0]}</div>`;
      } else if (slot.trim()) {
        extraHtml = `\n        <div class="editorial-overview-lead" style="margin-top:24px;">${slot.trim()}</div>`;
      }
      return `<section class="editorial-band">
      <div class="frame grid-12">
        <div class="editorial-overview-rail">
          <p class="editorial-kicker"><span>${escapeHtml(num)}</span>${escapeHtml(label)}</p>
        </div>
        <div class="editorial-overview-lead">
          ${leadHtml}
        </div>${extraHtml}
      </div>
    </section>`;
    },

    col(_, slot) {
      return `<!--UI_COL-->${slot.trim()}<!--/UI_COL-->`;
    },

    'spread-text'(_, slot) {
      return `<!--UI_SPREAD_TEXT-->${slot.trim()}<!--/UI_SPREAD_TEXT-->`;
    },

    'spread-media'(_, slot) {
      return `<!--UI_SPREAD_MEDIA-->${slot.trim()}<!--/UI_SPREAD_MEDIA-->`;
    },

    spread(attrs, slot) {
      const textMatch = slot.match(/<!--UI_SPREAD_TEXT-->([\s\S]*?)<!--\/UI_SPREAD_TEXT-->/);
      const mediaMatch = slot.match(/<!--UI_SPREAD_MEDIA-->([\s\S]*?)<!--\/UI_SPREAD_MEDIA-->/);
      let textHtml = textMatch ? textMatch[1].trim() : '';
      let mediaHtml = mediaMatch ? mediaMatch[1].trim() : '';

      // Deterministically condense multi-paragraph spreads for mobile (or apply explicit mobile-summary override)
      const explicitMobile = attrs['mobile-summary'] ? String(attrs['mobile-summary']).trim() : '';
      const bodyParas = [...textHtml.matchAll(/<p class="editorial-body">([\s\S]*?)<\/p>/g)].map((m) => stripTagsPlain(m[1]));
      if (explicitMobile && bodyParas.length > 0) {
        textHtml = textHtml.replace(/class="editorial-body"/g, 'class="editorial-body case-desktop-p"')
          + `\n          <p class="editorial-body case-mobile-summary">${escapeHtml(explicitMobile)}</p>`;
      } else if (bodyParas.length > 1) {
        const res = condenseCaseParagraphs(bodyParas);
        const mobileText = res.text || bodyParas[0];
        textHtml = textHtml.replace(/class="editorial-body"/g, 'class="editorial-body case-desktop-p"')
          + `\n          <p class="editorial-body case-mobile-summary">${escapeHtml(mobileText)}</p>`;
      }

      // Zero-orphan spread guard + single-item media-grid expansion inside spreads
      let spreadMobileHide = false;
      const figs = [...mediaHtml.matchAll(/<figure\b[^>]*class="([^"]*)"/g)].map((m) => m[1]);
      const hasInteractive = mediaHtml.includes('sq-ed-plate');
      if (!hasInteractive && figs.length > 0) {
        const visibleCount = figs.filter((cls) => !cls.includes('mobile-asset-hide')).length;
        if (visibleCount === 0) {
          spreadMobileHide = true;
        } else if (visibleCount === 1 && mediaHtml.includes('media-grid')) {
          mediaHtml = mediaHtml
            .replace(/class="(media-grid[^"]*)"/, 'class="$1 mobile-single-media"')
            .replace(/\s*data-carousel="rail"/, '');
        }
      }

      const kickerHtml = attrs.kicker
        ? `<p class="editorial-kicker">${escapeHtml(attrs.kicker)}</p>\n          `
        : '';
      const headingHtml = attrs.heading
        ? `<h3 class="editorial-spread-h3">${escapeHtml(attrs.heading)}</h3>\n          `
        : '';
      const secClasses = ['editorial-band--tight', attrs.class || '', spreadMobileHide ? 'mobile-asset-hide' : ''].filter(Boolean).join(' ');
      if (attrs.align === 'right') {
        return `<section class="${secClasses}">
      <div class="frame grid-12">
        <div class="editorial-spread-media--left">
          ${mediaHtml}
        </div>
        <div class="editorial-spread-text--right">
          ${kickerHtml}${headingHtml}${textHtml}
        </div>
      </div>
    </section>`;
      }
      return `<section class="${secClasses}">
      <div class="frame grid-12">
        <div class="editorial-spread-text">
          ${kickerHtml}${headingHtml}${textHtml}
        </div>
        <div class="editorial-spread-media">
          ${mediaHtml}
        </div>
      </div>
    </section>`;
    },

    quote(attrs, slot) {
      const isCareer = attrs.variant === 'career';
      const secClasses = [
        isCareer ? 'about-spine-quote-band' : 'editorial-quote-band',
        attrs.class || '',
      ].filter(Boolean).join(' ');
      return renderQuotePlate({
        slot,
        kicker: attrs.kicker || (isCareer ? 'Reflection' : 'Key Principle'),
        secClass: secClasses,
        career: isCareer,
      });
    },

    'career-quote'(attrs, slot) {
      return renderQuotePlate({
        slot,
        kicker: attrs.kicker || 'Reflection',
        secClass: 'about-spine-quote-band',
        career: true,
      });
    },

    'index-grid'(attrs, slot) {
      const isPrinciples = attrs.variant === 'principles';
      const cols = attrs.cols === '4' ? 'editorial-index-grid editorial-index-grid--4' : attrs.cols === '2' ? 'editorial-index-grid editorial-index-grid--2' : 'editorial-index-grid';
      const gridCls = isPrinciples ? `${cols} editorial-principles-grid` : cols;
      const kickerHtml = attrs.kicker
        ? `<p class="editorial-kicker">${escapeHtml(attrs.kicker)}</p>\n        `
        : '';
      const isCarousel = attrs.cols === '4' || isPrinciples;
      const carouselAttr = isCarousel ? ' data-carousel="rail"' : '';
      const secClasses = [isPrinciples ? 'editorial-principles-band' : 'editorial-band', attrs.class || ''].filter(Boolean).join(' ');
      return `<section class="${secClasses}">
      <div class="frame">
        ${kickerHtml}<div class="${gridCls}"${carouselAttr}>
          ${slot.trim()}
        </div>
      </div>
    </section>`;
    },

    'index-item'(attrs, slot) {
      const glyphMap = {
        contextual: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- Linear 5-node hairline sequence (height 62px = 34.4% of 180px 16:9 canvas) -->
            <line class="d-hair" x1="68" y1="90" x2="108" y2="90"/>
            <line class="d-hair" x1="116" y1="90" x2="156" y2="90"/>
            <line class="d-hair" x1="164" y1="90" x2="204" y2="90"/>
            <line class="d-hair" x1="212" y1="90" x2="252" y2="90"/>
            <!-- Illuminated flow progress line (draws from start to step 4 on hover) -->
            <line class="d-focal d-ctx-progress" x1="64" y1="90" x2="201" y2="90"/>
            <circle class="d-fill-bg d-hair" cx="64" cy="90" r="3.5"/>
            <circle class="d-fill-bg d-hair" cx="112" cy="90" r="3.5"/>
            <circle class="d-fill-bg d-hair" cx="160" cy="90" r="3.5"/>
            <circle class="d-fill-bg d-hair" cx="208" cy="90" r="3.5"/>
            <circle class="d-fill-bg d-hair" cx="256" cy="90" r="3.5"/>
            <!-- Resting focal node at step 3; glides to step 4 on hover as reticle + context inputs lock in -->
            <g class="d-ctx-active">
              <circle class="d-fill-bg d-focal" cx="160" cy="90" r="6"/>
              <circle class="d-focal-solid" cx="160" cy="90" r="2.2"/>
              <g class="d-ctx-reticle">
                <rect class="d-hair" x="138" y="68" width="44" height="44" stroke-dasharray="3 3"/>
                <path class="d-focal" d="M138 73 V68 H143 M177 68 H182 V73 M182 107 V112 H177 M143 112 H138 V107"/>
              </g>
              <g class="d-ctx-inputs-top">
                <line class="d-focal" x1="160" y1="59" x2="160" y2="68"/>
                <line class="d-hair" x1="149" y1="62" x2="149" y2="68"/>
                <line class="d-hair" x1="171" y1="62" x2="171" y2="68"/>
              </g>
              <g class="d-ctx-inputs-bot">
                <line class="d-focal" x1="160" y1="112" x2="160" y2="121"/>
                <line class="d-hair" x1="149" y1="112" x2="149" y2="118"/>
                <line class="d-hair" x1="171" y1="112" x2="171" y2="118"/>
              </g>
            </g>
          </svg>`,
        simple: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- Origin dot on left -->
            <circle class="d-hair" cx="64" cy="90" r="3"/>
            <!-- Asymmetric cluster of overlapping wireframe rectangles obstructing the middle; collapses flat on hover -->
            <g class="d-simp-noise">
              <rect class="d-hair d-simp-r1" x="92" y="64" width="48" height="26"/>
              <rect class="d-hair d-simp-r2" x="114" y="75" width="56" height="32"/>
              <rect class="d-hair d-simp-r3" x="102" y="92" width="42" height="24"/>
              <rect class="d-hair d-simp-r4" x="148" y="59" width="38" height="38"/>
              <rect class="d-hair d-simp-r5" x="166" y="84" width="38" height="30"/>
            </g>
            <!-- Faint guide rail at rest; crisp white unobstructed straight signal line shoots across on hover -->
            <line class="d-hair d-simp-rail" x1="68" y1="90" x2="230" y2="90" stroke-dasharray="2 4"/>
            <line class="d-focal d-simp-beam" x1="68" y1="90" x2="226" y2="90"/>
            <polyline class="d-focal d-simp-tip" points="220,85 226,90 220,95"/>
            <!-- Target square on right (quiet outline at rest; illuminated crisp white + core on hover) -->
            <g class="d-simp-target">
              <rect class="d-fill-bg d-focal" x="234" y="78" width="24" height="24"/>
              <rect class="d-focal-solid d-simp-core" x="244" y="88" width="4" height="4"/>
            </g>
          </svg>`,
        engaging: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- Subtle axis guideline connecting the fanned layers (appears on hover) -->
            <line class="d-hair d-eng-axis" x1="88" y1="59" x2="232" y2="121" stroke-dasharray="2 4"/>
            <!-- Layer 3 (deepest) — tucked closely behind at rest; slides right & reveals geometric tokens on hover -->
            <g class="d-eng-p3">
              <rect class="d-fill-bg d-hair" x="128" y="71" width="76" height="46"/>
              <circle class="d-hair d-eng-tok" cx="184" cy="86" r="4.5"/>
              <line class="d-hair d-eng-tok" x1="172" y1="100" x2="192" y2="100"/>
              <line class="d-hair d-eng-tok" x1="172" y1="106" x2="186" y2="106"/>
              <rect class="d-hair d-eng-tok" x="140" y="82" width="12" height="12"/>
            </g>
            <!-- Layer 2 (middle) — tucked closely behind at rest; exposed cleanly on hover -->
            <g class="d-eng-p2">
              <rect class="d-fill-bg d-hair" x="124" y="68" width="76" height="46"/>
              <rect class="d-hair d-eng-tok" x="176" y="78" width="10" height="10"/>
              <line class="d-hair d-eng-tok" x1="181" y1="96" x2="181" y2="104"/>
              <line class="d-hair d-eng-tok" x1="177" y1="100" x2="185" y2="100"/>
              <circle class="d-hair d-eng-tok" cx="144" cy="99" r="3"/>
              <line class="d-hair d-eng-tok" x1="138" y1="81" x2="162" y2="81"/>
            </g>
            <!-- Layer 1 (top plane) — minimalist white focal plane centered at rest; glides left-up on hover -->
            <g class="d-eng-p1">
              <rect class="d-fill-bg d-focal" x="120" y="65" width="76" height="46"/>
              <line class="d-hair" x1="132" y1="77" x2="154" y2="77"/>
              <circle class="d-focal-solid" cx="133" cy="99" r="2"/>
            </g>
          </svg>`,
        items: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- Isometric 3x2 in-store inventory plinth -->
            <polygon class="d-fill-bg d-hair" points="75,124 177,73 245,107 143,158"/>
            <polyline class="d-hair" points="75,124 75,131 143,165 245,114 245,107"/>
            <line class="d-hair" x1="143" y1="158" x2="143" y2="165"/>
            <!-- Internal 3x2 SKU bay gridlines -->
            <line class="d-hair" x1="109" y1="141" x2="211" y2="90" stroke-dasharray="2 3"/>
            <line class="d-hair" x1="109" y1="107" x2="177" y2="141" stroke-dasharray="2 3"/>
            <line class="d-hair" x1="143" y1="90" x2="211" y2="124" stroke-dasharray="2 3"/>
            <!-- Recessed footprint socket revealed underneath active SKU on hover -->
            <polygon class="d-hair d-sq-slot" points="119,107 143,95 167,107 143,119" stroke-dasharray="2 3"/>
            <!-- Vertical dashed projection rails (live online sync on hover) -->
            <g class="d-sq-rails">
              <line class="d-hair" x1="119" y1="107" x2="119" y2="83" stroke-dasharray="2 3"/>
              <line class="d-hair" x1="167" y1="107" x2="167" y2="83" stroke-dasharray="2 3"/>
              <line class="d-hair" x1="143" y1="119" x2="143" y2="95" stroke-dasharray="2 3"/>
            </g>
            <!-- Active 3D isometric SKU cube: seated in shelf at rest, lifts into live online catalog on hover -->
            <g class="d-sq-item">
              <polygon class="d-fill-bg d-focal" points="119,81 143,93 143,119 119,107"/>
              <polygon class="d-fill-bg d-focal" points="143,93 167,81 167,107 143,119"/>
              <polygon class="d-fill-bg d-focal" points="119,81 143,69 167,81 143,93"/>
              <circle class="d-focal-solid" cx="143" cy="81" r="2.2"/>
            </g>
            <!-- Live stock & pricing readout leader emerging on hover -->
            <g class="d-sq-meta">
              <polyline class="d-focal" points="172,56 194,42 238,42"/>
              <line class="d-hair" x1="194" y1="49" x2="226" y2="49"/>
              <circle class="d-focal-solid" cx="238" cy="42" r="2"/>
            </g>
          </svg>`,
        events: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- Architectural datum ticks along perforation seam -->
            <line class="d-hair d-sq-seam" x1="194" y1="34" x2="194" y2="48"/>
            <line class="d-hair d-sq-seam" x1="194" y1="132" x2="194" y2="146"/>
            <!-- Main ticket body with left letterpress notch -->
            <path class="d-fill-bg d-hair" d="M 70 54 H 194 V 126 H 70 V 98 A 8 8 0 0 0 70 82 Z"/>
            <!-- Native event date-grid module inside ticket body -->
            <rect class="d-hair" x="88" y="68" width="30" height="30"/>
            <line class="d-hair" x1="88" y1="76" x2="118" y2="76"/>
            <line class="d-hair" x1="98" y1="76" x2="98" y2="98" stroke-dasharray="2 2"/>
            <line class="d-hair" x1="108" y1="76" x2="108" y2="98" stroke-dasharray="2 2"/>
            <line class="d-hair" x1="88" y1="87" x2="118" y2="87" stroke-dasharray="2 2"/>
            <rect class="d-focal-solid" x="101" y="80" width="4" height="4"/>
            <!-- Event metadata drafting rules (venue, schedule, tier) -->
            <line class="d-focal" x1="130" y1="74" x2="178" y2="74"/>
            <line class="d-hair" x1="130" y1="84" x2="168" y2="84"/>
            <line class="d-hair" x1="130" y1="94" x2="154" y2="94"/>
            <line class="d-hair" x1="88" y1="112" x2="178" y2="112" stroke-dasharray="2 3"/>
            <!-- Detachable admission stub with right letterpress notch -->
            <g class="d-sq-stub">
              <path class="d-fill-bg d-focal" d="M 194 54 H 250 V 82 A 8 8 0 0 0 250 98 V 126 H 194 Z"/>
              <line class="d-focal" x1="194" y1="54" x2="194" y2="126" stroke-dasharray="3 3"/>
              <circle class="d-hair" cx="220" cy="90" r="13" stroke-dasharray="2 3"/>
              <circle class="d-fill-bg d-focal" cx="220" cy="90" r="6.5"/>
              <circle class="d-focal-solid" cx="220" cy="90" r="2.2"/>
            </g>
          </svg>`,
        donations: `<svg class="editorial-principle-glyph" viewBox="0 0 320 180" fill="none" aria-hidden="true">
            <!-- Architectural datum axes -->
            <line class="d-hair" x1="160" y1="26" x2="160" y2="156" stroke-dasharray="2 4"/>
            <line class="d-hair" x1="68" y1="122" x2="252" y2="122" stroke-dasharray="2 4"/>
            <!-- Three concentric perspective contribution tier rings -->
            <ellipse class="d-hair d-sq-tier-3" cx="160" cy="122" rx="74" ry="23"/>
            <ellipse class="d-hair d-sq-tier-2" cx="160" cy="122" rx="50" ry="15.5"/>
            <ellipse class="d-hair d-sq-tier-1" cx="160" cy="122" rx="26" ry="8" stroke-dasharray="2 3"/>
            <!-- Tax ID / ledger registration brackets emerging on hover -->
            <g class="d-sq-rays">
              <path class="d-focal" d="M 86 116 V 128 M 234 116 V 128"/>
              <line class="d-hair" x1="138" y1="154" x2="182" y2="154"/>
            </g>
            <!-- 3D wireframe contribution sphere poised above basin at rest; drops into tiers on hover -->
            <g class="d-sq-don">
              <circle class="d-focal d-sq-halo" cx="160" cy="72" r="32" stroke-dasharray="3 3"/>
              <circle class="d-fill-bg d-focal" cx="160" cy="72" r="22"/>
              <ellipse class="d-hair" cx="160" cy="72" rx="10" ry="22"/>
              <ellipse class="d-hair" cx="160" cy="72" rx="22" ry="7.5" stroke-dasharray="2 3"/>
              <circle class="d-focal-solid" cx="160" cy="72" r="2.4"/>
            </g>
          </svg>`,
      };
      const glyphHtml = attrs.glyph && glyphMap[attrs.glyph]
        ? `<div class="editorial-principle-box">${REG_MARKS_HTML}${glyphMap[attrs.glyph]}</div>\n          `
        : '';
      const cleanLabel = (attrs.num || '').replace(/^\d+(?:\.\d+)?\s*(?:\/\s*)?/, '').trim();
      const numHtml = cleanLabel ? `<span class="editorial-index-num">${escapeHtml(cleanLabel)}</span>\n          ` : '';
      const titleHtml = attrs.title ? `<h3 class="editorial-index-title">${escapeHtml(attrs.title)}</h3>\n          ` : '';
      return `<div class="editorial-index-item">
          ${glyphHtml}${numHtml}${titleHtml}<p class="editorial-index-copy">${slot.trim()}</p>
        </div>`;
    },

    rail(_, slot) {
      return `<!--UI_RAIL-->${slot.trim()}<!--/UI_RAIL-->`;
    },

    split(attrs, slot) {
      let railContent = '';
      let mainContent = slot;

      const railMatch = slot.match(/<!--UI_RAIL-->([\s\S]*?)<!--\/UI_RAIL-->/);
      if (railMatch) {
        railContent = railMatch[1].trim();
        mainContent = slot.replace(railMatch[0], '').trim();
      } else if (attrs.label) {
        railContent = `<p class="t-eyebrow">${escapeHtml(attrs.label)}</p>`;
      }

      const secClasses = ['case-band', attrs.class || ''].filter(Boolean).join(' ');
      const railHtml = railContent ? `\n          <div class="split-rail">\n            ${railContent}\n          </div>` : '';
      return `<section class="${secClasses}">
      <div class="frame">
        <div class="split">${railHtml}
          <div class="split-main prose">
            ${mainContent.trim()}
          </div>
        </div>
      </div>
    </section>`;
    },

    media(attrs) {
      const img = `<img src="${escapeHtml(attrs.src)}" width="${escapeHtml(attrs.width)}" height="${escapeHtml(attrs.height)}" loading="lazy" decoding="async" alt="${escapeHtml(attrs.alt)}">`;
      const isPaper = attrs.paper === 'true' || (attrs.class || '').includes('media-paper');
      const isScroll = attrs.scroll === 'true';
      const isBleed = attrs.bleed === 'true';
      const mobileHide = isMobileOptionalAsset(attrs.src, attrs.width, attrs.height);
      const mobileCls = mobileHide ? 'mobile-asset-hide' : '';
      const extraCls = [attrs.class ? escapeHtml(attrs.class) : '', mobileCls].filter(Boolean).join(' ');
      // Keep only the figure number (e.g. "FIG. 14A"), dropping any trailing "— NAME"
      const figNum = attrs.fig ? attrs.fig.replace(/\s*[—–-]\s*.*$/, '').trim() : '';

      if (isBleed && attrs.variant !== 'inline') {
        const secClasses = ['editorial-bleed', extraCls].filter(Boolean).join(' ');
        const bleedInner = isPaper ? `<div class="editorial-paper-surface">${img}</div>` : img;
        return `<section class="${secClasses}">${bleedInner}</section>`;
      }

      if (isScroll) {
        const figLabel = figNum ? `<strong>${escapeHtml(figNum)}</strong>` : '';
        const scrollH = attrs['scroll-height'] ? ` style="--scroll-h:${escapeHtml(attrs['scroll-height'])}px;"` : '';
        const descText = attrs.alt || '';
        const scrollCap = descText
          ? `\n          <figcaption class="editorial-plate-cap"><span class="editorial-plate-desc">${escapeHtml(descText)}</span></figcaption>`
          : '';
        const scrollAria = escapeHtml(figNum ? `Scrollable specimen ${figNum}, click or press Enter to scroll` : 'Scrollable specimen, click or press Enter to scroll');
        const plateCls = ['editorial-scroll-plate', mobileCls].filter(Boolean).join(' ');
        const plate = `<figure class="${plateCls}"${scrollH}>
          ${REG_MARKS_HTML}
          <div class="editorial-scroll-chrome">
            <span>${figLabel}</span>
            <span class="editorial-scroll-cue">Click to scroll ↓</span>
          </div>
          <div class="editorial-scroll-viewport" tabindex="0" role="region" aria-label="${scrollAria}">${img}</div>${scrollCap}
        </figure>`;
        if (attrs.variant === 'inline') return plate;
        const secClasses = ['editorial-band--media', extraCls].filter(Boolean).join(' ');
        return `<section class="${secClasses}"><div class="frame">${plate}</div></section>`;
      }

      if (figNum || attrs.alt || isPaper) {
        const figHtml = figNum ? `<span class="editorial-plate-fig">${escapeHtml(figNum)}</span>` : '';
        const descText = attrs.alt || '';
        const descHtml = descText ? `<span class="editorial-plate-desc">${escapeHtml(descText)}</span>` : '';
        const capBar = (figNum || descText)
          ? `\n          <figcaption class="editorial-plate-cap">${figHtml}${descHtml}</figcaption>`
          : '';
        const plateCls = [isPaper ? 'editorial-plate editorial-plate--paper' : 'editorial-plate', mobileCls].filter(Boolean).join(' ');
        const plate = `<figure class="${plateCls}">
          <div class="editorial-plate-media">${REG_MARKS_HTML}${img}</div>${capBar}
        </figure>`;
        if (attrs.variant === 'inline') return plate;
        const secClasses = ['editorial-band--media', extraCls].filter(Boolean).join(' ');
        return `<section class="${secClasses}"><div class="frame">${plate}</div></section>`;
      }

      if (attrs.variant === 'inline') {
        const cleanCls = ['editorial-media-clean', mobileCls].filter(Boolean).join(' ');
        return `<div class="${cleanCls}">${img}</div>`;
      }
      const secClasses = ['editorial-band--media', extraCls].filter(Boolean).join(' ');
      return `<section class="${secClasses}"><div class="frame"><div class="editorial-media-clean">${img}</div></div></section>`;
    },

    'media-grid'(attrs, slot) {
      const figs = [...slot.matchAll(/<figure\b[^>]*class="([^"]*)"/g)].map((m) => m[1]);
      const visibleCount = figs.filter((cls) => !cls.includes('mobile-asset-hide')).length;
      const allHidden = figs.length > 0 && visibleCount === 0;
      const singleVisible = figs.length > 1 && visibleCount === 1;
      const secClasses = ['editorial-band--media', attrs.class ? escapeHtml(attrs.class) : '', allHidden ? 'mobile-asset-hide' : ''].filter(Boolean).join(' ');
      const baseGridCls = attrs.cols === '2' ? 'media-grid media-grid--2' : attrs.cols === '3' ? 'media-grid media-grid--3' : 'media-grid';
      const gridCls = singleVisible ? `${baseGridCls} mobile-single-media` : baseGridCls;
      const isCarousel = (attrs.cols === '2' || attrs.cols === '3') && !singleVisible;
      const carouselAttr = isCarousel ? ' data-carousel="rail"' : '';
      if (attrs.inline === 'true') {
        return `<div class="${gridCls}"${carouselAttr}>
          ${slot.trim()}
        </div>`;
      }
      const headerHtml = attrs.kicker
        ? `<div class="grid-12 editorial-grid-head"><div class="editorial-grid-head-rail"><p class="editorial-kicker" style="margin:0;">${escapeHtml(attrs.kicker)}</p></div>${attrs.intro ? `<div class="editorial-grid-head-main"><p class="editorial-grid-intro">${attrs.intro}</p></div>` : ''}</div>\n        `
        : '';
      return `<section class="${secClasses}">
      <div class="frame">
        ${headerHtml}<div class="${gridCls}"${carouselAttr}>
          ${slot.trim()}
        </div>
      </div>
    </section>`;
    },

    'writing-card'(attrs) {
      return renderWritingCard({
        href: attrs.href,
        external: attrs.external,
        meta: attrs.meta,
        glyph: attrs.glyph,
        title: attrs.title,
        hook: attrs.hook,
        action: attrs.action,
      });
    },

    'featured-writing'(attrs) {
      const limit = Number(attrs.limit || 4);
      const featuredItems = writing.filter((item) => item.featured && !item.noindex);
      const fallbackItems = writing.filter((item) => !item.featured && !item.noindex);
      const selected = [...featuredItems, ...fallbackItems].slice(0, limit);
      return selected
        .map((item) => renderWritingCard({
          href: item.href,
          external: Boolean(item.external),
          meta: item.cardMeta || item.meta,
          glyph: item.glyph || item.slug,
          title: item.title,
          hook: item.summary || item.hook,
          action: item.action,
        }))
        .join('\n            ');
    },

    'arrow-list'(attrs, slot) {
      const cls = attrs.spaced ? 'arrow-list arrow-list--spaced' : 'arrow-list';
      return `<ul class="${cls}">
        ${slot.trim()}
      </ul>`;
    },

    'article-section'(attrs, slot) {
      const headingHtml = attrs.heading
        ? `<h2 class="article-h2">${escapeHtml(attrs.heading)}</h2>\n          `
        : '';
      const secClasses = ['article-section', attrs.heading ? 'article-section--headed' : '', attrs.class || ''].filter(Boolean).join(' ');
      return `<section class="${secClasses}">
      <div class="frame grid-12">
        <div class="article-prose">
          ${headingHtml}${slot.trim()}
        </div>
      </div>
    </section>`;
    },

    'article-figure'(attrs) {
      const loadingAttr = attrs.priority === 'high' ? 'fetchpriority="high"' : 'loading="lazy"';
      const img = `<img src="${escapeHtml(attrs.src)}" width="${escapeHtml(attrs.width)}" height="${escapeHtml(attrs.height)}" ${loadingAttr} decoding="async" alt="${escapeHtml(attrs.alt)}">`;
      const capText = attrs.caption || attrs.alt || '';
      const descHtml = capText ? `<span class="editorial-plate-desc">${escapeHtml(capText)}</span>` : '';
      const isWide = attrs.wide === 'true';
      const isHero = attrs.priority === 'high';
      const isPaper = attrs.paper === 'true';
      const bandCls = [
        'article-figure-band',
        isHero ? 'article-figure-band--hero' : '',
        isWide ? 'article-figure-band--wide' : '',
        isPaper ? 'article-figure-band--paper' : '',
      ].filter(Boolean).join(' ');

      return `<div class="${bandCls}">
      <div class="frame">
        <figure class="article-spread-figure grid-12">
          <div class="article-spread-media">${REG_MARKS_HTML}${img}</div>
          <figcaption class="article-spread-cap">${descHtml}</figcaption>
        </figure>
      </div>
    </div>`;
    },

    'article-quote'(attrs, slot) {
      const cleaned = slot.trim().replace(/^[“"]/, '').replace(/[”"]$/, '').trim();
      const citeHtml = attrs.cite ? `\n          <footer class="article-quote-cite">${escapeHtml(attrs.cite)}</footer>` : '';
      const bodyTag = attrs.cite ? 'blockquote' : 'p';
      return `<div class="article-quote-band">
      <div class="frame grid-12">
        <${bodyTag} class="article-callout">${cleaned}${citeHtml}</${bodyTag}>
      </div>
    </div>`;
    },

    'article-playlist'(attrs) {
      return `<div class="article-playlist-band">
      <div class="frame grid-12">
        <div class="article-playlist-rail">
          <p class="article-playlist-kicker">Companion Playlist</p>
          <p class="article-playlist-sub">Listen while you read</p>
        </div>
        <div class="article-playlist-col">
          <iframe src="${escapeHtml(attrs.src)}" width="100%" height="152" loading="lazy" allow="encrypted-media" title="${escapeHtml(attrs.title || 'Companion Spotify playlist')}"></iframe>
        </div>
        <div class="article-playlist-aside">
          <p class="article-playlist-note">Curated for this article on Spotify.</p>
        </div>
      </div>
    </div>`;
    },
  };
}

export { createEditorialComponents };
