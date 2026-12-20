const FROZEN_TIME = new Date('2026-06-01T12:00:00Z');

export const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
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
  await page.goto(urlPath, { waitUntil: 'networkidle' });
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
