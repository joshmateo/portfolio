import path from 'node:path';
import { escapeHtml } from '../utils.mjs';

const REG_MARKS_HTML = '<span class="pr pr-tl" aria-hidden="true"></span><span class="pr pr-tr" aria-hidden="true"></span><span class="pr pr-bl" aria-hidden="true"></span><span class="pr pr-br" aria-hidden="true"></span>';

// Single source of truth for case-study, hover-plate, and About spine brand glyphs
const brandGlyphBody = {
  netflix: `<rect class="g-base g-spin-neg" x="4" y="4" width="80" height="80" stroke-width="1.4"/>
                <rect class="g-accent g-spin" x="18" y="18" width="52" height="52" stroke-width="1.6"/>
                <rect class="g-fill g-accent g-pulse" x="32" y="32" width="24" height="24" stroke-width="1.6"/>
                <circle class="g-dot g-pulse" cx="44" cy="44" r="4"/>`,
  spotify: `<g class="g-base" stroke-width="1.4">
                  <rect x="4" y="4" width="24" height="24"/>
                  <rect x="32" y="4" width="24" height="24"/>
                  <rect x="60" y="4" width="24" height="24"/>
                  <rect x="4" y="32" width="24" height="24"/>
                  <rect x="60" y="32" width="24" height="24"/>
                  <rect x="4" y="60" width="24" height="24"/>
                  <rect x="32" y="60" width="24" height="24"/>
                  <rect x="60" y="60" width="24" height="24"/>
                </g>
                <rect class="g-fill g-accent g-spin" x="32" y="32" width="24" height="24" stroke-width="1.6"/>
                <circle class="g-dot g-pulse" cx="44" cy="44" r="4.5"/>`,
  square: `<circle class="g-base g-shift" cx="34" cy="54" r="28" stroke-width="1.5"/>
                <circle class="g-accent g-spin" cx="54" cy="34" r="28" stroke-width="1.6"/>
                <circle class="g-fill g-pulse" cx="54" cy="34" r="14"/>
                <circle class="g-dot" cx="54" cy="34" r="4"/>`,
  amplify: `<rect class="g-base" x="4" y="4" width="80" height="80" stroke-width="1.5"/>
                <path class="g-accent g-spin" d="M12 76 A64 64 0 0 1 76 12" stroke-width="1.8"/>
                <path class="g-fill g-accent g-lift" d="M24 76 A40 40 0 0 1 64 36 L64 76 Z" stroke-width="1.5"/>
                <circle class="g-dot g-pulse" cx="26" cy="26" r="5"/>`,
  barbarian: `<rect class="g-base" x="4" y="4" width="80" height="80" stroke-width="1.3"/>
                <g class="g-accent g-shift" stroke-width="1.3">
                  <line x1="12" y1="84" x2="64" y2="32"/>
                  <line x1="28" y1="84" x2="80" y2="32"/>
                  <line x1="44" y1="84" x2="84" y2="44"/>
                </g>
                <rect class="g-fill g-accent g-lift" x="12" y="12" width="30" height="30" stroke-width="1.4"/>`,
  home: `<rect class="g-base g-spin-neg" x="8" y="8" width="72" height="72" stroke-width="1.4"/>
                <circle class="g-accent g-spin" cx="44" cy="44" r="24" stroke-width="1.6"/>
                <circle class="g-fill g-accent g-pulse" cx="44" cy="44" r="11" stroke-width="1.4"/>
                <circle class="g-dot g-pulse" cx="44" cy="44" r="3.8"/>`,
};

// Single source of truth for Writing & Speaking illustrations (shared by index cards + article Next cards)
const writingGlyphBody = {
  'breaking-the-monotony': `<line class="p-hair" x1="36" y1="170" x2="364" y2="170"/>
                    <rect class="p-fill-bg p-hair" x="52" y="64" width="22" height="106"/>
                    <rect class="p-fill-bg p-hair" x="94" y="64" width="22" height="106"/>
                    <rect class="p-fill-bg p-hair" x="136" y="64" width="22" height="106"/>
                    <rect class="p-fill-bg p-hair" x="178" y="64" width="22" height="106"/>
                    <rect class="p-fill-bg p-hair" x="262" y="64" width="22" height="106"/>
                    <rect class="p-fill-bg p-hair" x="304" y="64" width="22" height="106"/>
                    <rect class="p-fill-bg p-hair" x="346" y="64" width="22" height="106"/>
                    <rect class="p-hair p-mono-ghost" x="220" y="64" width="22" height="106" stroke-dasharray="2 3"/>
                    <path class="p-focal p-break-arc" d="M 231 170 L 231 44 A 54 54 0 0 1 285 98" stroke-dasharray="3 3"/>
                    <g class="p-break-bar">
                      <rect class="p-fill-bg p-focal" x="220" y="64" width="22" height="106"/>
                      <line class="p-hair" x1="226" y1="80" x2="236" y2="80"/>
                      <circle class="p-focal-solid" cx="231" cy="154" r="2.2"/>
                    </g>`,
  'blending-brand-and-product': `<g class="p-blend-lens">
                      <!-- Left incoming parallel rays (brand spectrum entering the lens) -->
                      <g class="p-blend-brand">
                        <line class="p-hair" x1="56" y1="62" x2="188" y2="62" stroke-dasharray="2 3"/>
                        <line class="p-hair" x1="56" y1="78" x2="186" y2="78" stroke-dasharray="2 3"/>
                        <line class="p-hair" x1="56" y1="95" x2="185" y2="95"/>
                        <line class="p-focal" x1="56" y1="112" x2="344" y2="112"/>
                        <line class="p-hair" x1="56" y1="129" x2="185" y2="129"/>
                        <line class="p-hair" x1="56" y1="146" x2="186" y2="146" stroke-dasharray="2 3"/>
                        <line class="p-hair" x1="56" y1="162" x2="188" y2="162" stroke-dasharray="2 3"/>
                      </g>
                      <!-- Refracted rays converging through lens to a single focal synthesis point & projecting outward -->
                      <g class="p-blend-product">
                        <line class="p-hair" x1="188" y1="62" x2="344" y2="162"/>
                        <line class="p-hair" x1="186" y1="78" x2="344" y2="146"/>
                        <line class="p-hair" x1="185" y1="95" x2="344" y2="129"/>
                        <line class="p-hair" x1="185" y1="129" x2="344" y2="95"/>
                        <line class="p-hair" x1="186" y1="146" x2="344" y2="78"/>
                        <line class="p-hair" x1="188" y1="162" x2="344" y2="62"/>
                      </g>
                      <!-- Vertical optical lens element -->
                      <ellipse class="p-fill-bg p-focal" cx="188" cy="112" rx="9" ry="58"/>
                      <line class="p-hair" x1="188" y1="42" x2="188" y2="182" stroke-dasharray="2 4"/>
                      <!-- Unified focal convergence point -->
                      <circle class="p-fill-bg p-focal" cx="266" cy="112" r="5"/>
                      <circle class="p-focal-solid" cx="266" cy="112" r="2.2"/>
                    </g>`,
  'the-paradox-of-design-systems': `<line class="p-hair p-paradox-seam" x1="200" y1="22" x2="200" y2="203" stroke-dasharray="2 4"/>
                    <!-- 7 fine continuous lines: rigid straight grid (left) -> sinusoidal waves (right) -->
                    <g class="p-paradox-lines">
                      <path class="p-hair" d="M 32 42 L 200 42 Q 218 50 236 42 T 272 42 T 308 42 T 344 42 L 368 42"/>
                      <path class="p-hair" d="M 32 65 L 200 65 Q 218 73 236 65 T 272 65 T 308 65 T 344 65 L 368 65"/>
                      <path class="p-hair" d="M 32 88 L 200 88 Q 218 96 236 88 T 272 88 T 308 88 T 344 88 L 368 88"/>
                      <path class="p-hair" d="M 32 112 L 200 112 Q 218 120 236 112 T 272 112 T 308 112 T 344 112 L 368 112"/>
                      <path class="p-hair" d="M 32 136 L 200 136 Q 218 144 236 136 T 272 136 T 308 136 T 344 136 L 368 136"/>
                      <path class="p-hair" d="M 32 159 L 200 159 Q 218 167 236 159 T 272 159 T 308 159 T 344 159 L 368 159"/>
                      <path class="p-hair" d="M 32 182 L 200 182 Q 218 190 236 182 T 272 182 T 308 182 T 344 182 L 368 182"/>
                    </g>
                    <!-- Left: 3D wireframe sphere over rigid stripes -->
                    <g class="p-paradox-circle">
                      <circle class="p-fill-bg p-focal" cx="116" cy="112" r="38"/>
                      <ellipse class="p-hair" cx="116" cy="112" rx="18" ry="38"/>
                      <ellipse class="p-hair" cx="116" cy="112" rx="38" ry="13" stroke-dasharray="2 3"/>
                      <line class="p-hair" x1="116" y1="74" x2="116" y2="150" stroke-dasharray="2 3"/>
                      <circle class="p-focal-solid" cx="116" cy="112" r="2.4"/>
                    </g>
                    <!-- Right: 3D transparent wireframe cube over fluid sine waves -->
                    <g class="p-paradox-square">
                      <rect class="p-fill-bg p-hair" x="262" y="76" width="52" height="52" stroke-dasharray="2 3"/>
                      <line class="p-hair" x1="250" y1="88" x2="262" y2="76"/>
                      <line class="p-hair" x1="302" y1="88" x2="314" y2="76"/>
                      <line class="p-hair" x1="302" y1="140" x2="314" y2="128"/>
                      <line class="p-hair" x1="250" y1="140" x2="262" y2="128" stroke-dasharray="2 3"/>
                      <rect class="p-focal" x="250" y="88" width="52" height="52"/>
                      <circle class="p-focal-solid" cx="276" cy="114" r="2.4"/>
                    </g>`,
  'a-design-system-isnt-one-size-fits-all': `<!-- Isometric gridded architectural board (3 bays: circle, square, triangle) -->
                    <polygon class="p-fill-bg p-hair" points="62,156 276,62 338,90 124,184"/>
                    <polyline class="p-hair" points="62,156 62,166 124,194 338,100 338,90"/>
                    <line class="p-hair" x1="124" y1="184" x2="124" y2="194"/>
                    <!-- Internal isometric grid subdivisions across the 3 bays -->
                    <line class="p-hair" x1="133" y1="125" x2="195" y2="153" stroke-dasharray="2 3"/>
                    <line class="p-hair" x1="205" y1="93" x2="267" y2="121" stroke-dasharray="2 3"/>
                    <line class="p-hair" x1="93" y1="170" x2="307" y2="76" stroke-dasharray="2 4"/>
                    <!-- Bay 1 cutout: circular well -->
                    <ellipse class="p-hair" cx="132" cy="152" rx="20" ry="11"/>
                    <ellipse class="p-hair" cx="132" cy="158" rx="16" ry="8" stroke-dasharray="2 3"/>
                    <!-- Bay 2 cutout: matching square well -->
                    <polygon class="p-hair p-fit-target" points="200,108 224,119 200,130 176,119"/>
                    <polygon class="p-hair" points="200,114 218,122 200,130 182,122" stroke-dasharray="2 3"/>
                    <!-- Bay 3 cutout: triangular well -->
                    <polygon class="p-hair" points="258,84 288,91 264,106"/>
                    <!-- Transparent 3D wireframe square prism peg + 4 corner drop-projection guides -->
                    <g class="p-fit-peg">
                      <line class="p-hair" x1="112" y1="98" x2="112" y2="146" stroke-dasharray="2 3"/>
                      <line class="p-hair" x1="132" y1="108" x2="132" y2="154" stroke-dasharray="2 3"/>
                      <line class="p-hair" x1="152" y1="98" x2="152" y2="146" stroke-dasharray="2 3"/>
                      <!-- Hidden back edges of wireframe prism -->
                      <polyline class="p-hair" points="112,98 132,88 152,98" stroke-dasharray="2 3"/>
                      <line class="p-hair" x1="132" y1="50" x2="132" y2="88" stroke-dasharray="2 3"/>
                      <!-- Front solid wireframe prism faces -->
                      <polygon class="p-focal" points="132,50 152,60 132,70 112,60"/>
                      <polyline class="p-focal" points="112,60 112,98 132,108 152,98 152,60"/>
                      <line class="p-focal" x1="132" y1="70" x2="132" y2="108"/>
                      <circle class="p-focal-solid" cx="132" cy="60" r="2.2"/>
                    </g>`,
};

const defaultWritingGlyph = `<rect class="p-fill-bg p-hair" x="88" y="42" width="224" height="141"/>
                    <line class="p-hair" x1="88" y1="78" x2="312" y2="78"/>
                    <line class="p-hair" x1="116" y1="106" x2="264" y2="106"/>
                    <line class="p-hair" x1="116" y1="128" x2="284" y2="128"/>
                    <line class="p-hair" x1="116" y1="150" x2="220" y2="150"/>
                    <circle class="p-focal" cx="276" cy="146" r="14"/>
                    <circle class="p-focal-solid" cx="276" cy="146" r="3"/>`;

function renderWritingGlyph(slug, cls = 'publication-glyph') {
  const body = writingGlyphBody[slug] || defaultWritingGlyph;
  return `<svg class="${cls}" viewBox="0 0 400 225" fill="none" aria-hidden="true">${body}</svg>`;
}

function renderBrandGlyph(slug, cls = 'case-hero-glyph', extraAttrs = {}) {
  const body = brandGlyphBody[slug];
  if (!body) return '';
  const dataBrandAttr = extraAttrs.dataBrand ? ` data-brand="${escapeHtml(extraAttrs.dataBrand)}"` : '';
  const hiddenAttr = extraAttrs.hidden ? ' hidden' : '';
  return `<svg class="${escapeHtml(cls)}"${dataBrandAttr} viewBox="0 0 88 88" fill="none" aria-hidden="true"${hiddenAttr}>${body}</svg>`;
}

function renderLabPanelEmblem(kind) {
  if (kind === 'glitch') {
    // Swiss drafting plate: horizontal signal-slice hairlines + pre-projected Halftone Matrix skull
    const topDots = [];
    const midDots = [];
    const botDots = [];
    const scale = 0.86;
    const toX = (x) => (200 + (x - 120) * scale).toFixed(1);
    const toY = (y) => (112 + (y - 100) * scale).toFixed(1);
    for (let y = 26; y <= 174; y += 9.2) {
      for (let x = 36; x <= 204; x += 9.2) {
        const dx = (x - 120) / 51;
        const dy = (y - 77) / 47;
        const craniumD = Math.hypot(dx, dy);
        const inCranium = craniumD <= 1.0 && y <= 113;
        const cheekL = Math.hypot((x - 84) / 20, (y - 98) / 14) <= 1.0;
        const cheekR = Math.hypot((x - 156) / 20, (y - 98) / 14) <= 1.0;
        const inCheek = (cheekL || cheekR) && y <= 115;
        const inJaw = x >= 94 && x <= 146 && y >= 106 && y <= 142;
        const toothGap = y > 122 && (Math.abs(x - 107) < 2.2 || Math.abs(x - 120) < 2.2 || Math.abs(x - 133) < 2.2);

        const b1 = Math.abs((y - 144) - (x - 120) * 0.31) < 6.2 && x >= 44 && x <= 196;
        const b2 = Math.abs((y - 144) + (x - 120) * 0.31) < 6.2 && x >= 44 && x <= 196;
        const end1 = Math.hypot(x - 46, y - 121) < 9.5 || Math.hypot(x - 194, y - 167) < 9.5;
        const end2 = Math.hypot(x - 46, y - 167) < 9.5 || Math.hypot(x - 194, y - 121) < 9.5;
        const inBones = b1 || b2 || end1 || end2;

        const eL = Math.hypot(x - 98, y - 84) < 13.5;
        const eR = Math.hypot(x - 142, y - 84) < 13.5;
        const inEye = eL || eR;
        const inNose = Math.abs(x - 120) < (y - 94) * 0.48 && y >= 96 && y <= 111;

        const sx = toX(x);
        const sy = toY(y);
        const bucket = y < 86 ? topDots : (y < 124 ? midDots : botDots);

        if ((inCranium || inCheek || (inJaw && !toothGap)) && !inEye && !inNose) {
          const dist = Math.min(1, Math.hypot((x - 102) / 64, (y - 58) / 70));
          const rim = Math.max(0, Math.min(1, (craniumD - 0.72) / 0.28));
          const shade = Math.min(1, 0.22 + dist * 0.68 + rim * 0.28);
          const r = ((1.05 + shade * 1.55) * scale).toFixed(2);
          bucket.push(`<circle class="p-focal-solid" cx="${sx}" cy="${sy}" r="${r}"/>`);
        } else if (inBones && !inCranium && !inJaw && !inCheek) {
          bucket.push(`<circle class="p-hair" cx="${sx}" cy="${sy}" r="1.45"/>`);
        }
      }
    }
    const eyeLx = toX(98);
    const eyeRx = toX(142);
    const eyeY = toY(84);
    midDots.push(
      `<circle class="p-fill-bg p-focal" cx="${eyeLx}" cy="${eyeY}" r="5.2"/>`,
      `<circle class="p-focal-solid" cx="${eyeLx}" cy="${eyeY}" r="2.1"/>`,
      `<circle class="p-fill-bg p-focal" cx="${eyeRx}" cy="${eyeY}" r="5.2"/>`,
      `<circle class="p-focal-solid" cx="${eyeRx}" cy="${eyeY}" r="2.1"/>`
    );
    return `<svg class="publication-glyph next-writing-glyph next-lab-glyph" viewBox="0 0 400 225" fill="none" aria-hidden="true">
            <line class="p-hair" x1="200" y1="24" x2="200" y2="201" stroke-dasharray="2 4"/>
            <line class="p-hair" x1="56" y1="68" x2="344" y2="68" stroke-dasharray="2 3"/>
            <line class="p-hair" x1="48" y1="100" x2="352" y2="100"/>
            <line class="p-hair" x1="48" y1="132" x2="352" y2="132"/>
            <line class="p-hair" x1="56" y1="164" x2="344" y2="164" stroke-dasharray="2 3"/>
            <g class="p-lab-slice-top">${topDots.join('')}</g>
            <g class="p-lab-slice-mid">${midDots.join('')}</g>
            <g class="p-lab-slice-bot">${botDots.join('')}</g>
          </svg>`;
  }
  // Swiss drafting plate: receding sharp-cornered orthographic glass stack
  return `<svg class="publication-glyph next-writing-glyph next-lab-glyph" viewBox="0 0 400 225" fill="none" aria-hidden="true">
            <line class="p-hair" x1="136" y1="44" x2="94" y2="72" stroke-dasharray="2 3"/>
            <line class="p-hair" x1="264" y1="44" x2="306" y2="72" stroke-dasharray="2 3"/>
            <line class="p-hair" x1="136" y1="134" x2="94" y2="184" stroke-dasharray="2 3"/>
            <line class="p-hair" x1="264" y1="134" x2="306" y2="184" stroke-dasharray="2 3"/>
            <rect class="p-fill-bg p-hair p-lab-plate-back" x="136" y="44" width="128" height="90" stroke-dasharray="2 3"/>
            <rect class="p-fill-bg p-hair p-lab-plate-mid" x="115" y="58" width="170" height="108"/>
            <g class="p-lab-plate-front">
              <rect class="p-fill-bg p-focal" x="94" y="72" width="212" height="112"/>
            </g>
          </svg>`;
}

// Unified .next-section > a.next-card template shared across case studies, labs, and articles
function renderNextCard({ ariaLabel = '', href, dataBrand, topLeftHtml, kicker, title, hook = '', scope, ctaLabel, bayGraphicHtml, wrapMain = true }) {
  const ariaAttr = ariaLabel ? ` aria-label="${escapeHtml(ariaLabel)}"` : '';
  const hookHtml = hook ? `\n            <p class="next-card-hook">${escapeHtml(hook)}</p>` : '';
  const titleBlock = wrapMain
    ? `<div class="next-card-main">
            <p class="next-card-title">${escapeHtml(title)}</p>${hookHtml}
          </div>`
    : `<p class="next-card-title">${escapeHtml(title)}</p>`;

  return `
    <section class="next-section"${ariaAttr}>
      <a class="next-card" href="${escapeHtml(href)}" data-brand="${escapeHtml(dataBrand)}">
        <div class="next-card-copy">
          <div class="next-card-top">
            ${topLeftHtml}
            <h2 class="next-card-years">${escapeHtml(kicker)}</h2>
          </div>
          ${titleBlock}
          <div class="next-card-foot">
            <span class="next-card-scope">${escapeHtml(scope)}</span>
            <span class="next-card-cta">${escapeHtml(ctaLabel)} <span class="next-card-arrow" aria-hidden="true">→</span></span>
          </div>
        </div>
        <div class="next-card-bay" aria-hidden="true">
          <span class="next-bay-cross-h"></span>
          <span class="next-bay-cross-v"></span>
          ${bayGraphicHtml}
        </div>
      </a>
    </section>`;
}

function renderReturnHomeCard(site, ariaLabel = '') {
  return renderNextCard({
    ariaLabel,
    href: '/',
    dataBrand: 'home',
    topLeftHtml: `<span class="next-brand-text">${escapeHtml(site.name)}</span>`,
    kicker: 'Back to Portfolio',
    title: 'Return Home',
    hook: 'Explore selected work, writing, and design leadership.',
    scope: 'Work · Writing · About',
    ctaLabel: 'Return Home',
    bayGraphicHtml: renderBrandGlyph('home', 'next-glyph'),
  });
}

const DEFAULT_NAV = [
  { id: 'work', label: 'Work', href: '/#work', homeHref: '#work' },
  { id: 'writing', label: 'Writing', href: '/#writing', homeHref: '#writing' },
  { id: 'about', label: 'About', href: '/about.html' },
  { id: 'labs', label: 'Labs', href: '/labs/' },
  { id: 'resume', label: 'Resume', href: '/media/JoshMateo-Resume.pdf', download: 'JoshMateo-Resume.pdf', slot: 'actions' },
];

const DEFAULT_FOOTER_NAV = [
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/joshmateo/', external: true },
  { label: 'Threads', href: 'https://www.threads.net/@joshmateo', external: true },
];

function createShellComponents({ siteData, cssHash, jsHashes, themeColors = { ink: '#0c0d0f', paper: '#eae8e1' } }) {
  const { site, projects = [], articles = [], pages = {} } = siteData;
  const navItems = Array.isArray(siteData.nav) && siteData.nav.length > 0 ? siteData.nav : DEFAULT_NAV;
  const footerLinks = Array.isArray(siteData.footerNav) && siteData.footerNav.length > 0 ? siteData.footerNav : DEFAULT_FOOTER_NAV;
  const projectMap = Object.fromEntries(projects.map((p) => [p.slug, p]));
  const articleMap = Object.fromEntries(articles.map((a) => [a.slug, a]));

  const renderNextBanner = (pageKey) => {
    const idx = projects.findIndex((p) => p.slug === pageKey);
    if (idx === -1) return '';
    if (idx === projects.length - 1) return renderReturnHomeCard(site);

    const next = projects[idx + 1];
    const nameHtml = next.heroLogo
      ? `<img class="next-brand-logo next-brand-logo--${escapeHtml(next.slug)}" src="${escapeHtml(next.heroLogo)}" width="${escapeHtml(next.heroLogoW)}" height="${escapeHtml(next.heroLogoH)}" loading="lazy" decoding="async" alt="${escapeHtml(next.tag)}">`
      : `<span class="next-brand-text">${escapeHtml(next.tag)}</span>`;

    return renderNextCard({
      href: next.href,
      dataBrand: next.slug,
      topLeftHtml: nameHtml,
      kicker: 'Next Case Study',
      title: next.cardTitle,
      scope: next.scope,
      ctaLabel: 'Read Case Study',
      bayGraphicHtml: renderBrandGlyph(next.slug, 'next-glyph'),
      wrapMain: false,
    });
  };

  const renderLabNextBanner = (pageKey) => {
    if (!pageKey.startsWith('lab:')) return '';
    const slug = pageKey.slice(4);
    const orderedLabs = (siteData.labs || []).filter((l) => !l.draft);
    const idx = orderedLabs.findIndex((l) => l.slug === slug);
    if (idx === -1) return '';
    const nextLab = idx < orderedLabs.length - 1 ? orderedLabs[idx + 1] : null;

    if (!nextLab) {
      return renderNextCard({
        ariaLabel: 'Back to Design Labs',
        href: '/labs/',
        dataBrand: 'home',
        topLeftHtml: '<span class="next-brand-text">Design Labs</span>',
        kicker: 'Back to Archive',
        title: 'Return to Archive',
        hook: 'Explore all interactive 3D contour, float-glass, and signal-slice studies.',
        scope: 'Sculpt · Glitch · Optics',
        ctaLabel: 'Return to Labs',
        bayGraphicHtml: renderLabPanelEmblem('archive'),
      });
    }

    const nextNum = String(idx + 2).padStart(2, '0');
    const nextScope = Array.isArray(nextLab.tags) && nextLab.tags.length > 0
      ? nextLab.tags.slice(0, 3).join(' · ')
      : (nextLab.status || 'Interactive Study');

    return renderNextCard({
      ariaLabel: 'Next Lab Study',
      href: nextLab.url,
      dataBrand: 'home',
      topLeftHtml: `<span class="next-brand-text">Study ${nextNum}</span>`,
      kicker: 'Next Study',
      title: nextLab.title,
      hook: nextLab.description,
      scope: nextScope,
      ctaLabel: 'Enter Study',
      bayGraphicHtml: renderLabPanelEmblem(nextLab.slug),
    });
  };

  const renderArticleFooter = (article) => {
    const artIdx = articles.findIndex((a) => a.slug === article.slug);
    const nextArt = artIdx !== -1 && artIdx < articles.length - 1 ? articles[artIdx + 1] : null;
    if (!nextArt) return renderReturnHomeCard(site, 'Back to portfolio');

    const scope = `${nextArt.dateLabel || ''}${nextArt.readTime ? ` · ${nextArt.readTime}` : ''}`;
    return renderNextCard({
      ariaLabel: 'Next article',
      href: pages[nextArt.slug]?.url || `/writing/${nextArt.slug}.html`,
      dataBrand: 'writing',
      topLeftHtml: `<span class="next-brand-text">${escapeHtml(nextArt.publication || nextArt.category || 'Article')}</span>`,
      kicker: 'Next Article',
      title: nextArt.title,
      hook: nextArt.hook || '',
      scope,
      ctaLabel: 'Read Article',
      bayGraphicHtml: renderWritingGlyph(nextArt.slug, 'publication-glyph next-writing-glyph'),
    });
  };

  return {
    layout(attrs, slot) {
      const pageKey = attrs.page;
      const pageMeta = pages[pageKey];
      if (!pageMeta) throw new Error(`Missing page metadata for "${pageKey}" under src/content/`);

      const isCustom = attrs.mode === 'custom';
      const active = attrs.active || '';
      const startYear = Number(site.fallbackYear) || 2026;
      const currentYear = Math.max(startYear, new Date().getFullYear());
      const yearRange = currentYear > startYear ? `${startYear}–${currentYear}` : String(startYear);
      const description = pageMeta.description || pageMeta.ogDescription || site.defaultDescription;
      const canonical = `${site.domain}${pageMeta.url}`;
      const ogImage = `${site.domain}${pageMeta.ogImage}`;
      const ogUrl = `${site.domain}${pageMeta.url}`;
      const proj = projectMap[pageKey];
      const article = articleMap[pageKey];

      const robotsHtml = pageMeta.noindex
        ? `\n  <meta name="robots" content="noindex">`
        : '';
      const canonicalHtml = pageMeta.noindex
        ? ''
        : `\n  <link rel="canonical" href="${escapeHtml(canonical)}">`;

      const subheadHtml = attrs.subhead
        ? `\n          <p class="case-subhead">${escapeHtml(attrs.subhead)}</p>`
        : '';

      const eyebrowLabel = proj
        ? `Case Study / ${proj.tag}`
        : pageKey === '404'
          ? 'Error / 404'
          : 'Dossier';

      const topHref = pageKey === 'index' ? '#hero-stage' : '#top';
      const heroGlyphHtml = proj ? renderBrandGlyph(proj.slug, 'case-hero-glyph') : '';

      const navCrumbLogoHtml = proj
        ? (proj.heroLogo
          ? `<img class="mast-crumb-logo mast-crumb-logo--${escapeHtml(proj.slug)}" src="${escapeHtml(proj.heroLogo)}" width="${escapeHtml(proj.heroLogoW)}" height="${escapeHtml(proj.heroLogoH)}" fetchpriority="high" decoding="async" alt="${escapeHtml(proj.tag)}">`
          : `<span class="mast-crumb-tag">${escapeHtml(proj.tag)}</span>`)
        : '';
      const isLab = pageKey.startsWith('lab:');
      const labCrumbLabel = isLab ? String(pageMeta.title || 'Lab').split('|')[0].trim() : '';
      const navCrumbHtml = proj
        ? `\n        <div class="mast-case-crumb"><span class="mast-crumb-sep" aria-hidden="true">/</span>${navCrumbLogoHtml}</div>`
        : article
          ? `\n        <div class="mast-case-crumb"><span class="mast-crumb-sep" aria-hidden="true">/</span><span class="mast-crumb-tag">${escapeHtml(article.publication || article.category || 'Article')}</span></div>`
          : isLab && labCrumbLabel
            ? `\n        <div class="mast-case-crumb"><span class="mast-crumb-sep" aria-hidden="true">/</span><span class="mast-crumb-tag">${escapeHtml(labCrumbLabel)}</span></div>`
            : '';

      const primaryNavHtml = navItems
        .filter((item) => item.slot !== 'actions')
        .map((item) => {
          const href = pageKey === 'index' && item.homeHref ? item.homeHref : item.href;
          let isCurrent = false;
          if (item.id === 'work') isCurrent = (active === 'work' && pageKey !== 'index') || Boolean(proj);
          else if (item.id === 'writing') isCurrent = (active === 'writing' && pageKey !== 'index') || Boolean(article);
          else if (item.id === 'about') isCurrent = active === 'about';
          else if (item.id === 'labs') isCurrent = active === 'labs' || isLab || pageKey === 'labs-index';
          else isCurrent = active === item.id;
          return `<a href="${escapeHtml(href)}"${isCurrent ? ' aria-current="page"' : ''}>${escapeHtml(item.label)}</a>`;
        })
        .join('\n          ');

      const actionLinksHtml = navItems
        .filter((item) => item.slot === 'actions')
        .map((item) => {
          const dlAttr = item.download ? ` download="${escapeHtml(item.download)}"` : '';
          const extAttr = item.external ? ' target="_blank" rel="noopener noreferrer"' : '';
          const dlIcon = item.download
            ? '<svg class="mast-dl-icon" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M7 2.2v6.6M4.2 6.4L7 9.2l2.8-2.8M2.5 11.5h9" stroke="currentColor" stroke-width="1.2" stroke-linecap="square" stroke-linejoin="miter"/></svg>'
            : '';
          return `<a class="mast-resume-link" href="${escapeHtml(item.href)}"${dlAttr}${extAttr}>${escapeHtml(item.label)}${dlIcon}</a>`;
        })
        .join('\n        ');

      const footerNavHtml = footerLinks
        .map((link) => {
          const extAttr = link.external ? ' target="_blank" rel="noopener noreferrer"' : '';
          const arrow = link.external ? ' ↗' : '';
          return `<li><a href="${escapeHtml(link.href)}"${extAttr}>${escapeHtml(link.label)}${arrow}</a></li>`;
        })
        .join('\n          ');

      const ogImageAlt = pageMeta.ogImageAlt || pageMeta.ogTitle;
      const mimeMap = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif' };
      const ogExt = path.extname(pageMeta.ogImage).toLowerCase();
      const ogImageType = mimeMap[ogExt];
      if (!ogImageType) throw new Error(`Unsupported ogImage extension "${ogExt}" on "${pageKey}"`);
      const ogImageDimsHtml = pageMeta.ogImageWidth && pageMeta.ogImageHeight
        ? `\n  <meta property="og:image:width" content="${escapeHtml(pageMeta.ogImageWidth)}">\n  <meta property="og:image:height" content="${escapeHtml(pageMeta.ogImageHeight)}">\n  <meta property="og:image:type" content="${ogImageType}">`
        : '';
      const ogType = (proj || article) ? 'article' : pageKey === 'about' ? 'profile' : 'website';
      const articleAuthorHtml = (proj || article)
        ? `\n  <meta property="article:author" content="${escapeHtml(site.author)}">${article?.datePublished ? `\n  <meta property="article:published_time" content="${escapeHtml(article.datePublished)}">` : ''}`
        : '';

      const personNode = {
        ...site.jsonLd,
        '@id': `${site.domain}/#person`,
      };
      delete personNode['@context'];

      let jsonLdGraph = null;
      if (!pageMeta.noindex) {
        if (pageKey === 'index') {
          jsonLdGraph = {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'WebSite',
                '@id': `${site.domain}/#website`,
                url: `${site.domain}/`,
                name: site.name,
                description,
                publisher: { '@id': `${site.domain}/#person` },
              },
              personNode,
            ],
          };
        } else if (pageKey === 'about') {
          jsonLdGraph = {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'ProfilePage',
                '@id': `${canonical}#profile`,
                url: canonical,
                name: pageMeta.title,
                description,
                mainEntity: { '@id': `${site.domain}/#person` },
              },
              personNode,
            ],
          };
        } else if (proj) {
          jsonLdGraph = {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'Article',
                '@id': `${canonical}#article`,
                url: canonical,
                headline: proj.label,
                description,
                image: ogImage,
                author: { '@id': `${site.domain}/#person` },
                publisher: { '@id': `${site.domain}/#person` },
                keywords: proj.scope,
                isPartOf: { '@id': `${site.domain}/#website` },
              },
              {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'Work', item: `${site.domain}/` },
                  { '@type': 'ListItem', position: 2, name: proj.label, item: canonical },
                ],
              },
              personNode,
            ],
          };
        } else if (article) {
          const authorField = Array.isArray(article.coAuthors) && article.coAuthors.length > 0
            ? [
                ...article.coAuthors.map((c) => ({
                  '@type': 'Person',
                  name: c.name,
                  ...(c.href ? { sameAs: c.href } : {}),
                })),
                { '@id': `${site.domain}/#person` },
              ]
            : { '@id': `${site.domain}/#person` };
          const articleNode = {
            '@type': 'Article',
            '@id': `${canonical}#article`,
            url: canonical,
            headline: article.title,
            description,
            image: ogImage,
            author: authorField,
            publisher: { '@id': `${site.domain}/#person` },
            isPartOf: { '@id': `${site.domain}/#website` },
          };
          if (article.datePublished) articleNode.datePublished = article.datePublished;
          if (Array.isArray(article.tags) && article.tags.length > 0) articleNode.keywords = article.tags.join(', ');
          if (article.externalHref) {
            articleNode.sameAs = article.externalHref;
            articleNode.isBasedOn = article.externalHref;
          }
          jsonLdGraph = {
            '@context': 'https://schema.org',
            '@graph': [
              articleNode,
              {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'Writing', item: `${site.domain}/#writing` },
                  { '@type': 'ListItem', position: 2, name: article.title, item: canonical },
                ],
              },
              personNode,
            ],
          };
        }
      }

      const jsonLdHtml = jsonLdGraph
        ? `\n  <script type="application/ld+json">\n  ${JSON.stringify(jsonLdGraph).replace(/</g, '\\u003c')}\n  </script>\n`
        : '';

      const renderArticleHero = (art) => {
        const numPrefix = art.figure ? `<span>${escapeHtml(art.figure)}</span>/ ` : '';
        const dekHtml = art.subtitle
          ? `\n          <p class="article-dek">${escapeHtml(art.subtitle)}</p>`
          : '';
        const dateVal = art.dateLabel
          ? (art.datePublished ? `<time datetime="${escapeHtml(art.datePublished)}">${escapeHtml(art.dateLabel)}</time>` : escapeHtml(art.dateLabel))
          : '';
        const hasCoAuthors = Array.isArray(art.coAuthors) && art.coAuthors.length > 0;
        const authorLabel = hasCoAuthors ? 'Authors' : 'Author';
        const selfLinkedIn = (site.jsonLd?.sameAs || []).find((u) => u.includes('linkedin.com')) || 'https://www.linkedin.com/in/joshmateo/';
        const selfAuthorHtml = `<a class="article-author-link" href="${escapeHtml(selfLinkedIn)}" target="_blank" rel="noopener noreferrer">${escapeHtml(site.author)}</a>`;
        const authorValueHtml = hasCoAuthors
          ? `${art.coAuthors.map((c) => c.href
              ? `<a class="article-author-link" href="${escapeHtml(c.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(c.name)}</a>`
              : escapeHtml(c.name)
            ).join(', ')} &amp; ${selfAuthorHtml}`
          : selfAuthorHtml;
        const metaItems = [
          `<div class="article-meta-item"><span class="article-meta-label">${authorLabel}</span><span class="article-meta-value">${authorValueHtml}</span></div>`,
          dateVal ? `<div class="article-meta-item"><span class="article-meta-label">Published</span><span class="article-meta-value">${dateVal}</span></div>` : '',
          art.readTime ? `<div class="article-meta-item"><span class="article-meta-label">Reading Time</span><span class="article-meta-value">${escapeHtml(art.readTime)}</span></div>` : '',
          art.publication ? `<div class="article-meta-item"><span class="article-meta-label">Publication</span><span class="article-meta-value">${escapeHtml(art.publication)}</span></div>` : '',
          art.externalHref
            ? `<div class="article-meta-item article-meta-item--source"><span class="article-meta-label">Original Source</span><a class="article-meta-link" href="${escapeHtml(art.externalHref)}" target="_blank" rel="noopener noreferrer">Read on ${escapeHtml(art.externalLabel || 'Medium')} <span aria-hidden="true">↗</span></a></div>`
            : art.originalSource
              ? `<div class="article-meta-item article-meta-item--source"><span class="article-meta-label">Original Source</span><span class="article-meta-value">Originally on ${escapeHtml(art.originalSource)}</span></div>`
              : '',
        ].filter(Boolean).join('\n            ');

        const metaHtml = `<aside class="article-hero-meta" aria-label="Article metadata">
            ${metaItems}
          </aside>`;

        return {
          heroHtml: `    <header class="article-hero">
      <div class="frame grid-12 article-hero-grid">
        <div class="article-hero-head">
          <p class="article-eyebrow">${numPrefix}${escapeHtml(art.category || 'Article')}</p>
          <h1 class="article-title">${escapeHtml(art.title)}</h1>${dekHtml}
        </div>
      </div>
    </header>`,
          metaHtml,
        };
      };

      const headerAndMain = isCustom
        ? `  <main id="main">
${slot.trim()}${isLab ? renderLabNextBanner(pageKey) : ''}
  </main>`
        : proj
          ? `  <main id="main" data-case="${escapeHtml(proj.slug)}" style="--case-accent:${escapeHtml(proj.accent || 'var(--accent-brass)')}; --case-accent-text:${escapeHtml(proj.accentText || proj.accent || 'var(--accent-brass)')};">
    <header class="case-monograph">
      <div class="frame grid-12 case-mono-grid">
        <div class="case-mono-left">
          <div class="case-mono-title-bay">
            <h1 class="case-mono-statement">${attrs.headline}</h1>${subheadHtml}
          </div>

          <div class="case-mono-bottom-bar">
            <span class="case-stage-role">${escapeHtml(proj.role)}</span>
            <span class="case-stage-meta">${escapeHtml(proj.responsibilities || proj.scope)}</span>
          </div>
        </div>

        <div class="case-mono-right" id="case-stage" data-case="${escapeHtml(proj.slug)}">
          <canvas class="case-stage-canvas" id="case-hero-canvas" data-case="${escapeHtml(proj.slug)}" aria-hidden="true"></canvas>
          ${heroGlyphHtml}
        </div>
      </div>
    </header>
${slot.trim()}${renderNextBanner(pageKey)}
  </main>`
          : article
            ? (() => {
                const { heroHtml, metaHtml } = renderArticleHero(article);
                let bodySlot = slot.trim();
                const heroBandRe = /(<div class="article-figure-band article-figure-band--hero[^"]*">[\s\S]*?<figure class="article-spread-figure grid-12">[\s\S]*?<div class="article-spread-media">[\s\S]*?<\/div>)([\s\S]*?)(<\/figure>)/;
                if (heroBandRe.test(bodySlot)) {
                  bodySlot = bodySlot.replace(heroBandRe, (_, mediaPart, capPart, closeFig) =>
                    `${mediaPart}\n          <div class="article-spread-aside">\n            ${metaHtml}${capPart.trim() ? `\n            ${capPart.trim()}` : ''}\n          </div>\n        ${closeFig}`
                  );
                } else {
                  bodySlot = `<div class="frame grid-12" style="margin-bottom:32px;">${metaHtml}</div>\n${bodySlot}`;
                }
                return `  <main id="main" class="article-main" data-article="${escapeHtml(article.slug)}">
${heroHtml}
    <article class="article-body">
${bodySlot}
    </article>${renderArticleFooter(article)}
  </main>`;
              })()
            : `  <main id="main">
    <header class="case-header">
      <div class="frame grid-12">
        <p class="case-header-eyebrow">${escapeHtml(eyebrowLabel)}</p>
        <div class="case-header-title">
          <h1 class="case-display">${attrs.headline}</h1>${subheadHtml}
        </div>
      </div>
    </header>
${slot.trim()}${renderNextBanner(pageKey)}
  </main>`;

      const mainCssHash = typeof cssHash === 'string' ? cssHash : (cssHash?.main || '');
      const routeStyle = pageKey === 'index'
        ? 'home'
        : pageKey === 'about'
          ? 'about'
          : proj
            ? 'case'
            : article
              ? 'article'
              : null;
      const routeCssHash = routeStyle && typeof cssHash === 'object' ? cssHash?.[routeStyle] : '';
      const routeCssHtml = routeStyle && routeCssHash
        ? `\n  <link rel="stylesheet" href="/styles/${routeStyle}.css?v=${routeCssHash}">`
        : '';

      const routeBundle = pageKey === 'index' ? 'home' : pageKey === 'about' ? 'about' : proj ? 'case' : null;
      const coreJsHash = typeof jsHashes === 'string' ? jsHashes : jsHashes?.core;
      const opalHashes = (typeof jsHashes === 'object' && jsHashes?.opal) || {};
      const opalNames = Object.keys(opalHashes).sort();
      const opalImportMapHtml = opalNames.length > 0
        ? `\n  <script type="importmap">${JSON.stringify({
          imports: Object.fromEntries(
            opalNames.map((name) => [`/scripts/opal/${name}.js`, `/scripts/opal/${name}.js?v=${opalHashes[name]}`])
          ),
        }).replace(/</g, '\\u003c')}</script>`
        : '';
      const routeScriptHtml = routeBundle && jsHashes?.[routeBundle]
        ? `\n  <script defer src="/scripts/${routeBundle}.js?v=${jsHashes[routeBundle]}"></script>`
        : '';
      const labCssHtml = pageMeta.labCssHref
        ? `\n  <link rel="stylesheet" href="${escapeHtml(pageMeta.labCssHref)}" data-lab-css>`
        : '';
      const labPreloadHtml = `${pageMeta.labRouterHref ? `\n  <link rel="modulepreload" href="${escapeHtml(pageMeta.labRouterHref)}">` : ''}${pageMeta.labJsHref ? `\n  <link rel="modulepreload" href="${escapeHtml(pageMeta.labJsHref)}">` : ''}`;
      const labRouterHtml = pageMeta.labRouterHref
        ? `\n  <script type="module" src="${escapeHtml(pageMeta.labRouterHref)}" data-lab-router></script>`
        : '';
      const labJsHtml = pageMeta.labJsHref
        ? `\n  <script type="module" src="${escapeHtml(pageMeta.labJsHref)}" data-lab-js></script>`
        : '';

      const bodyHtml = `<body>
  <a class="skip-link" href="#main">Skip to main content</a>

  <div class="nav-blur-stack" aria-hidden="true"></div>

  <header class="masthead">
    <div class="frame grid-12">
      <div class="mast-brand"><a href="/">${escapeHtml(site.name)}</a></div>
      <div class="mast-center">
        <nav class="mast-nav" aria-label="Primary">
          ${primaryNavHtml}
        </nav>${navCrumbHtml}
      </div>
      <div class="mast-actions">
        ${actionLinksHtml}
        <button class="theme-toggle" id="theme-toggle" type="button" data-opal="theme-toggle" data-light="paper" data-dark="" aria-label="Paper theme" title="Switch between Ink and Paper themes" aria-pressed="false">
          <span class="theme-opt theme-opt--ink" aria-hidden="true">
            <svg class="theme-icon" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="4.5" fill="currentColor" stroke="currentColor" stroke-width="1.3"/>
            </svg>
          </span>
          <span class="theme-opt theme-opt--paper" aria-hidden="true">
            <svg class="theme-icon" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="4.5" stroke="currentColor" stroke-width="1.3"/>
            </svg>
          </span>
        </button>
      </div>
    </div>
  </header>

${headerAndMain}

  <footer>
    <div class="vinyl-bleed-clip">
      <div class="vinyl-bleed">
        <svg class="vinyl-disc" viewBox="0 0 240 240" role="img" data-copyright-start="${site.fallbackYear}" aria-label="Copyright Josh Mateo, ${yearRange}, Seattle, WA">
          <defs>
            <path id="vinyl-outer-track" d="M 120,120 m -98,0 a 98,98 0 1,1 196,0 a 98,98 0 1,1 -196,0" />
            <path id="vinyl-mid-track" d="M 120,120 m -74,0 a 74,74 0 1,1 148,0 a 74,74 0 1,1 -148,0" />
          </defs>
          <g class="vinyl-ring-outer">
            <text class="vinyl-text-outer">
              <textPath href="#vinyl-outer-track" startOffset="0%" textLength="602" lengthAdjust="spacing" data-copyright-start="${site.fallbackYear}">© JOSH MATEO · ${yearRange} · SEATTLE, WA · © JOSH MATEO · ${yearRange} · SEATTLE, WA ·</textPath>
            </text>
          </g>
          <g class="vinyl-ring-mid">
            <text class="vinyl-text-mid">
              <textPath href="#vinyl-mid-track" startOffset="0%" textLength="452" lengthAdjust="spacing">craft · intelligence · architecture · seattle ·</textPath>
            </text>
          </g>
        </svg>
      </div>
    </div>

    <div class="frame grid-12">
      <p class="footer-mobile-meta" data-copyright-start="${site.fallbackYear}">© Josh Mateo · ${yearRange} · Seattle, WA</p>
      <div class="footer-col-left">
        <a class="footer-top-link" href="${topHref}">Top ↑</a>
      </div>
      <div class="footer-col-right">
        <ul class="footer-links footer-links--inline">
          ${footerNavHtml}
        </ul>
      </div>
    </div>
  </footer>

  <script defer src="/scripts/core.js?v=${coreJsHash}"></script>${routeScriptHtml}${labRouterHtml}${labJsHtml}
</body>`;

      const usedOpalNames = opalNames.filter((name) => (
        name === 'carousel-rail'
          ? /\bdata-carousel="rail"/.test(bodyHtml)
          : new RegExp(`\\bdata-opal="${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(bodyHtml)
      ));
      const opalPreloadHtml = usedOpalNames
        .map((name) => `\n  <link rel="modulepreload" href="/scripts/opal/${name}.js?v=${opalHashes[name]}">`)
        .join('');

      return `<!DOCTYPE html>
<!-- GENERATED BY build.mjs — edit src/ instead -->
<html lang="en" id="top">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="author" content="${escapeHtml(site.author)}">
  <meta name="description" content="${escapeHtml(description)}">${robotsHtml}${canonicalHtml}
  <link rel="icon" type="image/png" href="${escapeHtml(site.favicon)}">
  <link rel="alternate" type="text/plain" href="/llms.txt" title="LLMs.txt">
  <link rel="alternate" type="application/rss+xml" href="/rss.xml" title="${escapeHtml(site.name)} · Writing">
  <meta name="theme-color" content="${escapeHtml(themeColors.ink)}" data-ink="${escapeHtml(themeColors.ink)}" data-paper="${escapeHtml(themeColors.paper)}">
  <script>
    (function(){try{var s=localStorage.getItem('jm-theme');var p=s==='paper'||(!s&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches);if(p){document.documentElement.setAttribute('data-theme','paper');var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',m.getAttribute('data-paper')||${JSON.stringify(themeColors.paper).replace(/</g, '\\u003c')});}}catch(e){}})();
  </script>
  <link rel="preload" href="/fonts/ibm-plex-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/ibm-plex-serif-400i-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/ibm-plex-mono-400-latin.woff2" as="font" type="font/woff2" crossorigin>${opalImportMapHtml}${opalPreloadHtml}${labPreloadHtml}
  <link rel="stylesheet" href="/styles/main.css?v=${mainCssHash}">${routeCssHtml}${labCssHtml}${jsonLdHtml}
  <meta property="og:locale" content="en_US">
  <meta property="og:site_name" content="${escapeHtml(site.name)}">
  <meta property="og:title" content="${escapeHtml(pageMeta.ogTitle)}">
  <meta property="og:description" content="${escapeHtml(pageMeta.ogDescription)}">
  <meta property="og:image" content="${escapeHtml(ogImage)}">${ogImageDimsHtml}
  <meta property="og:image:alt" content="${escapeHtml(ogImageAlt)}">
  <meta property="og:url" content="${escapeHtml(ogUrl)}">
  <meta property="og:type" content="${ogType}">${articleAuthorHtml}

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:url" content="${escapeHtml(ogUrl)}">
  <meta name="twitter:title" content="${escapeHtml(pageMeta.ogTitle)}">
  <meta name="twitter:description" content="${escapeHtml(pageMeta.ogDescription)}">
  <meta name="twitter:image" content="${escapeHtml(ogImage)}">
  <meta name="twitter:image:alt" content="${escapeHtml(ogImageAlt)}">

  <!-- Google tag (gtag.js) deferred off critical load path -->
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', ${JSON.stringify(site.gtagId)});
    (function(){
      var loaded = false;
      function loadGtag(){
        if (loaded) return;
        loaded = true;
        var s = document.createElement('script');
        s.async = true;
        s.fetchPriority = 'low';
        s.src = 'https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(site.gtagId)}';
        document.head.appendChild(s);
      }
      window.addEventListener('load', function(){
        if ('requestIdleCallback' in window) requestIdleCallback(loadGtag, { timeout: 2500 });
        else setTimeout(loadGtag, 1500);
      }, { once: true });
    })();
  </script>

  <title>${escapeHtml(pageMeta.title)}</title>
</head>

${bodyHtml}
</html>
`;
    },

    'brand-glyph'(attrs) {
      const name = attrs.name;
      if (!brandGlyphBody[name]) {
        throw new Error(`Unknown <ui-brand-glyph name="${name}">`);
      }
      return renderBrandGlyph(name, attrs.class || 'case-hero-glyph', {
        dataBrand: attrs['data-brand'],
        hidden: Boolean(attrs.hidden),
      });
    },

    'writing-glyph'(attrs) {
      return renderWritingGlyph(attrs.name, attrs.class || 'publication-glyph');
    },
  };
}

export { REG_MARKS_HTML, renderBrandGlyph, renderWritingGlyph, createShellComponents };
