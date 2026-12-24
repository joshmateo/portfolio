import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { preparePage, gotoStable, VIEWPORTS } from './helpers.mjs';

const CORE_ROUTES = [
  { name: 'home', path: '/' },
  { name: 'about', path: '/about.html' },
  { name: 'labs', path: '/labs/' },
  { name: 'labs-sculpt', path: '/labs/sculpt/' },
  { name: 'labs-glitch', path: '/labs/glitch/' },
  { name: 'labs-optics', path: '/labs/optics/' },
  { name: 'spotify-encore', path: '/work/spotify-encore.html' },
  { name: 'blending-brand-and-product', path: '/writing/blending-brand-and-product.html' },
  { name: '404', path: '/404.html' },
];

for (const route of CORE_ROUTES) {
  test.describe(`Smoke & A11y — ${route.name} (${route.path})`, () => {
    test('zero console/page errors and zero horizontal overflow at 320px, 375px, 1440px', async ({ page }) => {
      const consoleErrors = [];
      const pageErrors = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => {
        pageErrors.push(String(err));
      });

      await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.desktop });
      await gotoStable(page, route.path);

      for (const [label, vp] of Object.entries(VIEWPORTS)) {
        await page.setViewportSize(vp);
        await page.clock.runFor(120);
        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(
          metrics.scrollWidth,
          `${route.path} overflowed horizontally at ${label} (${vp.width}px): scrollWidth=${metrics.scrollWidth}, clientWidth=${metrics.clientWidth}`
        ).toBeLessThanOrEqual(metrics.clientWidth);
      }

      expect(consoleErrors, `console.error on ${route.path}`).toEqual([]);
      expect(pageErrors, `pageerror on ${route.path}`).toEqual([]);
    });

    for (const theme of ['ink', 'paper']) {
      test(`zero critical or serious Axe violations (${theme})`, async ({ page }) => {
        await preparePage(page, { theme, viewport: VIEWPORTS.desktop, freezeClock: false });
        await page.clock.setFixedTime(new Date('2026-06-01T12:00:00Z'));
        await gotoStable(page, route.path, { clockFrozen: false });

        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();

        const severe = results.violations.filter(
          (v) => v.impact === 'critical' || v.impact === 'serious'
        );
        expect(
          severe,
          `Axe critical/serious violations on ${route.path} (${theme}):\n${severe
            .map((v) => `- [${v.impact}] ${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`)
            .join('\n')}`
        ).toEqual([]);
      });
    }
  });
}

test('Home keyboard flow: Tab to #architecture trigger, open modal, focus moves inside, Escape closes', async ({ page }) => {
  await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.desktop, freezeClock: false });
  await gotoStable(page, '/', { clockFrozen: false });

  // Tab sequentially until #hero-arch-door receives keyboard focus
  let focusedArch = false;
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab');
    const activeId = await page.evaluate(() => document.activeElement?.id || '');
    if (activeId === 'hero-arch-door') {
      focusedArch = true;
      break;
    }
  }
  expect(focusedArch, 'Expected Tab navigation to reach #hero-arch-door').toBe(true);

  await page.keyboard.press('Enter');
  await expect(page.locator('#architecture')).toBeVisible();

  await expect.poll(
    () => page.evaluate(() => {
      const modal = document.getElementById('architecture');
      return !!(modal && modal.contains(document.activeElement));
    }),
    { message: 'Expected focus to move inside #architecture modal on open' }
  ).toBe(true);

  await page.keyboard.press('Escape');
  await expect(page.locator('#architecture')).toBeHidden();

  await expect.poll(
    () => page.evaluate(() => document.activeElement?.id === 'hero-arch-door'),
    { message: 'Expected focus to return to #hero-arch-door on Escape' }
  ).toBe(true);
});
