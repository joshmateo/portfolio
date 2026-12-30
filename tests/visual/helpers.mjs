import { GUARD_SELECTORS } from './collisions.config.mjs';

const FROZEN_TIME = new Date('2026-06-01T12:00:00Z');

export const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 375, height: 812 },
  narrow: { width: 320, height: 568 },
};

export const CRITICAL_VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  laptopShort: { width: 1280, height: 720 },
  tabletLandscape: { width: 1180, height: 700 },
  tabletSeam: { width: 1025, height: 660 },
  tabletLandscapeCompact: { width: 1024, height: 660 },
  tabletPortrait: { width: 820, height: 1180 },
  tabletPortraitClassic: { width: 768, height: 1024 },
  mobileSeam: { width: 680, height: 900 },
  mobile: { width: 375, height: 812 },
  narrow: { width: 320, height: 568 },
};

/**
 * Configure a Playwright page for deterministic visual & a11y testing:
 * - Freezes Date/timers at 2026-06-01T12:00:00Z (locks dynamic tenure & delayed toasts/peeks)
 * - Blocks third-party network hosts (Google Analytics, Spotify embeds)
 * - Pre-seeds theme preference in localStorage before page scripts execute
 */
export async function preparePage(page, { theme = 'ink', viewport = VIEWPORTS.desktop, freezeClock = true } = {}) {
  await page.setViewportSize(viewport);
  await page.emulateMedia({
    reducedMotion: 'reduce',
    colorScheme: theme === 'paper' ? 'light' : 'dark',
  });

  if (freezeClock) {
    await page.clock.install({ time: FROZEN_TIME });
    await page.clock.pauseAt(FROZEN_TIME);
  }

  await page.addInitScript((savedTheme) => {
    try {
      window.localStorage.setItem('jm-theme', savedTheme);
    } catch (_) {}
  }, theme);

  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.includes('googletagmanager.com') || url.includes('google-analytics.com')) {
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    }
    if (url.includes('open.spotify.com')) {
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Spotify Embed Stub</title>' });
    }
    return route.continue();
  });
}

/**
 * Navigate to a local route and wait for network, self-hosted fonts, and initial paint to settle.
 */
export async function gotoStable(page, urlPath, { clockFrozen = true } = {}) {
  await page.goto(urlPath, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  if (clockFrozen) {
    // Advance just 60ms so rAF initial renders and ResizeObserver callbacks settle
    // while staying well before 1400ms rest-peek and 2000ms scroll-toast timers.
    await page.clock.runFor(60);
  } else {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    );
  }
}

/**
 * Resize the Playwright viewport and wait in real Node wall-clock time until Chromium's
 * compositor commits CSS `100dvh`/`@media` layout units (not just `window.innerHeight`),
 * then drain ResizeObserver + rAF ticks (even when `page.clock` freezes page timers/rAF).
 */
export async function setViewportStable(page, vp, { clockFrozen = true } = {}) {
  await page.setViewportSize(vp);
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const settled = await page.evaluate(async ({ width, height }) => {
      const probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;inset:0;width:100%;height:100vh;height:100dvh;visibility:hidden;pointer-events:none;z-index:-1;';
      (document.body || document.documentElement).appendChild(probe);
      void document.documentElement.offsetHeight;
      const pr = probe.getBoundingClientRect();
      probe.remove();

      const vwOk = window.innerWidth === width && window.innerHeight === height;
      const mqOk = window.matchMedia(`(width: ${width}px) and (height: ${height}px)`).matches;
      const cssVpOk = Math.abs(pr.height - height) <= 1.5
        && Math.abs(pr.width - document.documentElement.clientWidth) <= 1.5;
      if (!vwOk || !mqOk || !cssVpOk) return false;

      // Yield two MessageChannel turns (not hijacked by page.clock) so pending resize & ResizeObserver tasks fire
      for (let t = 0; t < 2; t += 1) {
        await new Promise((r) => {
          const mc = new MessageChannel();
          mc.port1.onmessage = r;
          mc.port2.postMessage(0);
        });
      }
      void document.documentElement.offsetHeight;
      return true;
    }, vp);
    if (settled) break;
    await new Promise((r) => setTimeout(r, 16));
  }
  if (clockFrozen) {
    await page.clock.runFor(80);
    await page.clock.runFor(80);
  } else {
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    );
  }
}

/**
 * Inspect the current page layout for horizontal overflow, masthead/footer collisions,
 * hero overlaps, clipped fixed-stage panels, sticky lab bays taller than the viewport,
 * and Square specimen internal overflow. Returns an array of violation strings.
 */
export async function collectViewportCollisions(page, routePath) {
  const guards = [...(GUARD_SELECTORS['*'] || []), ...(GUARD_SELECTORS[routePath] || [])];
  return page.evaluate(({ route, guards }) => {
    const out = [];

    // Liveness: a guard whose selector matches nothing would pass vacuously.
    for (const sel of guards) {
      if (!document.querySelector(sel)) out.push(`dead collision guard: ${sel} matches nothing on ${route}`);
    }
    const cw = document.documentElement.clientWidth;
    const sw = document.documentElement.scrollWidth;
    const vh = window.innerHeight;
    if (sw > cw + 1) {
      out.push(`horizontal overflow: scrollWidth=${sw} > clientWidth=${cw}`);
    }

    const vis = (el) => {
      if (!el) return false;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0.5 && r.height > 0.5;
    };
    const rect = (sel) => {
      const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
      return vis(el) ? el.getBoundingClientRect() : null;
    };
    const ov = (a, b, pad = 1.5) => (
      Boolean(a && b)
      && a.left < b.right - pad
      && a.right > b.left + pad
      && a.top < b.bottom - pad
      && a.bottom > b.top + pad
    );

    // 1. Masthead collisions & multi-line nav wrap
    const mh = rect('.masthead');
    const mastRightLimit = mh ? Math.min(cw, mh.right) : cw;
    const mb = rect('.mast-brand');
    const mc = rect('.mast-center') || rect('.mast-nav');
    const ma = rect('.mast-actions');
    if (ov(mb, mc)) out.push(`masthead brand overlaps nav (${mb.right.toFixed(0)} > ${mc.left.toFixed(0)})`);
    if (ov(mc, ma)) out.push(`masthead nav overlaps actions (${mc.right.toFixed(0)} > ${ma.left.toFixed(0)})`);
    if (ov(mb, ma)) out.push(`masthead brand overlaps actions (${mb.right.toFixed(0)} > ${ma.left.toFixed(0)})`);
    if (ma && ma.right > mastRightLimit + 1.5) out.push(`masthead actions overflow right (${ma.right.toFixed(0)} > ${mastRightLimit.toFixed(0)})`);
    const navLinks = [...document.querySelectorAll('.mast-nav a')].filter(vis).map((a) => a.getBoundingClientRect());
    if (navLinks.length > 1) {
      const y0 = navLinks[0].top;
      if (navLinks.some((r) => Math.abs(r.top - y0) > 8)) {
        out.push('masthead nav wrapped onto multiple lines');
      }
    }

    // 2. Footer collisions
    const fl = rect('.footer-col-left');
    const fr = rect('.footer-col-right');
    if (ov(fl, fr)) out.push(`footer left overlaps right (${fl.right.toFixed(0)} > ${fr.left.toFixed(0)})`);
    if (fr && fr.right > cw + 1.5) out.push(`footer right overflows viewport (${fr.right.toFixed(0)} > ${cw})`);

    // 3. Hero & display heading overflow / meta-band collision
    document.querySelectorAll('.hero-step, .hero-h1, .case-title, .article-title').forEach((el) => {
      if (!vis(el)) return;
      const r = el.getBoundingClientRect();
      if (r.right > cw + 2 || r.left < -2) {
        out.push(`heading .${String(el.className).trim().split(/\s+/)[0]} overflows horizontally [${r.left.toFixed(0)}, ${r.right.toFixed(0)}] vs ${cw}`);
      }
    });
    const h1 = rect('.hero-h1');
    const hMeta = rect('.hero-meta-band');
    if (ov(h1, hMeta)) out.push(`hero h1 overlaps hero-meta-band (${h1.bottom.toFixed(0)} > ${hMeta.top.toFixed(0)})`);

    // 4. /labs/ spatial stage (List + Grid views)
    if (route === '/labs/') {
      const isDesktopSplit = window.matchMedia('(min-width: 1025px)').matches;
      const topC = document.querySelector('.dm-float-card--top');
      if (vis(topC) && topC.scrollHeight > topC.clientHeight + 2) {
        out.push(`.dm-float-card--top clipped: scrollHeight=${topC.scrollHeight} > clientHeight=${topC.clientHeight}`);
      }
      const idxRows = document.querySelector('.dm-index-rows');
      if (vis(idxRows) && idxRows.scrollHeight > idxRows.clientHeight + 2) {
        out.push(`.dm-index-rows clipped with 3 items: scrollHeight=${idxRows.scrollHeight} > clientHeight=${idxRows.clientHeight}`);
      }

      const botC = rect('.dm-float-card--bottom');
      const hit = rect('.dm-center-hit');
      const vsw = rect('.dm-view-switch');
      const rail = rect('.dm-float-rail');
      const foot = document.querySelector('footer');
      const vinyl = rect('.vinyl-bleed');

      if (ov(hit, vsw)) out.push(`.dm-center-hit overlaps .dm-view-switch (${hit.bottom.toFixed(0)} > ${vsw.top.toFixed(0)})`);
      if (ov(hit, botC)) out.push(`.dm-center-hit overlaps .dm-float-card--bottom (${hit.bottom.toFixed(0)} > ${botC.top.toFixed(0)})`);
      if (isDesktopSplit && ov(hit, rail)) out.push(`.dm-center-hit overlaps desktop right rail (${hit.right.toFixed(0)} > ${rail.left.toFixed(0)})`);
      if (hit && (hit.left < -1 || hit.right > cw + 1)) out.push(`.dm-center-hit exceeds viewport width [${hit.left.toFixed(0)}, ${hit.right.toFixed(0)}] vs ${cw}`);
      if (hit && hit.top < 64) out.push(`.dm-center-hit overlaps masthead (top=${hit.top.toFixed(0)} < 64)`);
      if (botC && botC.bottom > vh + 1) out.push(`.dm-float-card--bottom clipped below viewport (${botC.bottom.toFixed(0)} > ${vh})`);
      if (foot && vis(foot) && botC && ov(botC, vinyl)) out.push(`.dm-float-card--bottom overlaps .vinyl-bleed (${botC.bottom.toFixed(0)} > ${vinyl.top.toFixed(0)})`);
      const footerLinks = [...document.querySelectorAll('footer a')].filter(vis).map((a) => a.getBoundingClientRect());
      for (const flk of footerLinks) {
        if (ov(botC, flk)) out.push(`.dm-float-card--bottom overlaps footer link (${botC.bottom.toFixed(0)} > ${flk.top.toFixed(0)})`);
        if (ov(vsw, flk)) out.push('.dm-view-switch overlaps footer link');
      }

      const gridWrap = document.querySelector('.dm-grid-hits');
      if (gridWrap && !gridWrap.hidden && vis(gridWrap)) {
        const gridHits = [...document.querySelectorAll('.dm-grid-hit')].filter(vis);
        gridHits.forEach((el, idx) => {
          const hr = el.getBoundingClientRect();
          if (ov(hr, vsw)) out.push(`grid hit ${idx} overlaps .dm-view-switch`);
          if (isDesktopSplit && ov(hr, rail)) out.push(`grid hit ${idx} overlaps desktop right rail (${hr.right.toFixed(0)} > ${rail.left.toFixed(0)})`);
          if (!isDesktopSplit && ov(hr, botC)) out.push(`grid hit ${idx} overlaps mobile bottom index card (${hr.bottom.toFixed(0)} > ${botC.top.toFixed(0)})`);
          if (hr.left < -1 || hr.right > cw + 1) out.push(`grid hit ${idx} exceeds viewport [${hr.left.toFixed(0)}, ${hr.right.toFixed(0)}] vs ${cw}`);
        });
      }
    }

    // 5. Sticky lab workbench stage check
    if (route === '/labs/sculpt/' || route === '/labs/glitch/' || route === '/labs/optics/') {
      const bay = document.querySelector('.gs-stage-bay, .gl-stage-bay, .op-stage-bay');
      if (bay && vis(bay) && getComputedStyle(bay).position === 'sticky') {
        const br = bay.getBoundingClientRect();
        if (br.height > vh - 64) {
          out.push(`sticky lab stage bay taller than viewport (${br.height.toFixed(0)} > ${vh - 64})`);
        }
      }
    }

    // 6. Square interactive specimen internal overflow (outside mobile carousels)
    document.querySelectorAll('.sq-editor, .sq-flow').forEach((el) => {
      if (!vis(el) || el.closest('[data-carousel="rail"]')) return;
      if (el.scrollWidth > el.clientWidth + 2) {
        out.push(`.${String(el.className).trim().split(/\s+/)[0]} internal overflow: scrollWidth=${el.scrollWidth} > clientWidth=${el.clientWidth}`);
      }
    });

    return out;
  }, { route: routePath, guards });
}
