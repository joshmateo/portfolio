import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  preparePage,
  gotoStable,
  setViewportStable,
  VIEWPORTS,
  CRITICAL_VIEWPORTS,
  collectViewportCollisions,
} from './helpers.mjs';

const CORE_ROUTES = [
  { name: 'home', path: '/' },
  { name: 'about', path: '/about.html' },
  { name: 'labs', path: '/labs/' },
  { name: 'labs-sculpt', path: '/labs/sculpt/' },
  { name: 'labs-glitch', path: '/labs/glitch/' },
  { name: 'labs-optics', path: '/labs/optics/' },
  { name: 'spotify-encore', path: '/work/spotify-encore.html' },
  { name: 'square-online-store', path: '/work/square-online-store.html' },
  { name: 'blending-brand-and-product', path: '/writing/blending-brand-and-product.html' },
  { name: '404', path: '/404.html' },
];

for (const route of CORE_ROUTES) {
  test.describe(`Smoke & A11y — ${route.name} (${route.path})`, () => {
    test('zero console/page errors and zero collisions across 10 critical viewports', async ({ page }) => {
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

      for (const [label, vp] of Object.entries(CRITICAL_VIEWPORTS)) {
        await setViewportStable(page, vp);
        const issues = await collectViewportCollisions(page, route.path);
        expect(
          issues,
          `${route.path} viewport collisions at ${label} (${vp.width}x${vp.height}):\n${issues.map((i) => `  - ${i}`).join('\n')}`
        ).toEqual([]);

        if (route.path === '/labs/') {
          await page.waitForSelector('.dm-view-switch[data-opal-ready]');
          await page.click('.dm-view-switch [data-value="grid"]');
          await page.clock.runFor(80);
          const gridIssues = await collectViewportCollisions(page, route.path);
          expect(
            gridIssues,
            `${route.path} (Grid view) viewport collisions at ${label} (${vp.width}x${vp.height}):\n${gridIssues.map((i) => `  - ${i}`).join('\n')}`
          ).toEqual([]);
          await page.click('.dm-view-switch [data-value="optical"]');
          await page.clock.runFor(40);
        }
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

test('Square editor tabs: opal toggle-group gives roving arrow/Home/End keys and swaps panels', async ({ page }) => {
  await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.desktop, freezeClock: false });
  await gotoStable(page, '/work/square-online-store.html', { clockFrozen: false });
  await page.waitForSelector('.sq-ed-tabs[data-opal-ready]');

  const tabs = page.locator('.sq-ed-tabs [role="tab"]');
  await expect(tabs).toHaveCount(4);
  await expect(page.locator('.sq-ed-tabs')).toHaveAttribute('role', 'tablist');
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.nth(1)).toHaveAttribute('tabindex', '-1');
  await expect(page.locator('#sq-ed-panel-1')).toBeVisible();

  await tabs.nth(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#sq-ed-panel-2')).toBeVisible();
  await expect(page.locator('#sq-ed-panel-1')).toBeHidden();

  await page.keyboard.press('End');
  await expect(tabs.nth(3)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#sq-ed-panel-4')).toBeVisible();
  await page.keyboard.press('Home');
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#sq-ed-panel-1')).toBeVisible();
});

test('Labs view switch: opal toggle-group exposes pressed state, arrows move focus, Enter switches view', async ({ page }) => {
  await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.desktop, freezeClock: false });
  await gotoStable(page, '/labs/', { clockFrozen: false });
  await page.waitForSelector('.dm-view-switch[data-opal-ready]');

  const btns = page.locator('.dm-view-switch [data-value]');
  await expect(btns).toHaveCount(2);
  await expect(btns.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(btns.nth(1)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-dm-viewport]')).not.toHaveClass(/is-grid-view/);

  await btns.nth(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(btns.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(btns.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(btns.nth(1)).toHaveAttribute('data-state', 'on');
  await expect(page.locator('[data-dm-viewport]')).toHaveClass(/is-grid-view/);
});

test('Home mobile rails: opal carousel-rail shows controls only when overflowing and Next advances', async ({ page }) => {
  await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.mobile, freezeClock: false });
  await gotoStable(page, '/', { clockFrozen: false });
  await page.waitForSelector('[data-carousel="rail"][data-opal-ready]');

  const rail = page.locator('[data-carousel="rail"][data-state="overflow"]').first();
  await expect(rail).toBeVisible();
  const controls = page.locator('[data-opal-part="controls"]:visible').first();
  await expect(controls).toBeVisible();
  const prev = controls.locator('[data-opal-part="prev"]');
  const next = controls.locator('[data-opal-part="next"]');
  await expect(prev).toHaveAttribute('aria-label', 'Previous item');
  await expect(prev).toBeDisabled();
  await next.scrollIntoViewIfNeeded();
  await next.click();
  await expect(prev).toBeEnabled();

  // Desktop: the same rails fit, so no controls are visible.
  await page.setViewportSize(VIEWPORTS.desktop);
  await expect(page.locator('[data-opal-part="controls"]:visible')).toHaveCount(0);
});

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

  for (let i = 0; i < 18; i++) {
    await page.keyboard.press('Tab');
    const leaked = await page.evaluate(() => {
      const active = document.activeElement;
      return !!(active && active.closest('.masthead, main, footer'));
    });
    expect(leaked, `Expected Tab #${i + 1} to stay contained inside #architecture dialog`).toBe(false);
  }

  await page.keyboard.press('Escape');
  await expect(page.locator('#architecture')).toBeHidden();

  await expect.poll(
    () => page.evaluate(() => document.activeElement?.id === 'hero-arch-door'),
    { message: 'Expected focus to return to #hero-arch-door on Escape' }
  ).toBe(true);
});

test('#architecture modal: zero stage/control collisions across 10 critical viewports', async ({ page }) => {
  await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.desktop });
  await gotoStable(page, '/');

  await page.click('#hero-arch-door');
  await page.clock.runFor(450);
  await expect(page.locator('#architecture')).toBeVisible();

  for (const [label, vp] of Object.entries(CRITICAL_VIEWPORTS)) {
    await setViewportStable(page, vp);
    const issues = await page.evaluate(() => {
      const out = [];
      const modal = document.getElementById('architecture');
      if (!modal || !modal.open) return ['modal not visible'];
      if (modal.scrollWidth > modal.clientWidth + 1) {
        out.push(`modal horizontal overflow: scrollWidth=${modal.scrollWidth} > clientWidth=${modal.clientWidth}`);
      }
      const svg = modal.querySelector('.cs-svg');
      const ctrls = modal.querySelector('.cs-stage-controls');
      const vcol = modal.querySelector('.cs-visual-col');
      const closeBtn = modal.querySelector('.cs-close-btn');
      const h1 = modal.querySelector('.cs-h1');
      if (!svg || !ctrls || !vcol || !closeBtn || !h1) {
        out.push('missing #architecture collision guard selector (.cs-svg / .cs-stage-controls / .cs-visual-col / .cs-close-btn / .cs-h1)');
      } else {
        const sr = svg.getBoundingClientRect();
        const cr = ctrls.getBoundingClientRect();
        const vr = vcol.getBoundingClientRect();
        if (sr.bottom > cr.top + 2) out.push(`.cs-svg overlaps .cs-stage-controls (${sr.bottom.toFixed(0)} > ${cr.top.toFixed(0)})`);
        if (cr.bottom > vr.bottom + 2) out.push(`.cs-stage-controls clipped outside .cs-visual-col (${cr.bottom.toFixed(0)} > ${vr.bottom.toFixed(0)})`);
      }
      if (closeBtn && h1) {
        const cbr = closeBtn.getBoundingClientRect();
        const hr = h1.getBoundingClientRect();
        if (cbr.left < hr.right - 2 && cbr.right > hr.left + 2 && cbr.top < hr.bottom - 2 && cbr.bottom > hr.top + 2) {
          out.push('.cs-close-btn overlaps .cs-h1');
        }
      }
      return out;
    });
    expect(
      issues,
      `#architecture modal collisions at ${label} (${vp.width}x${vp.height}):\n${issues.map((i) => `  - ${i}`).join('\n')}`
    ).toEqual([]);
  }
});

test('Masthead theme toggle: opal theme-toggle flips data-theme, aria-pressed, and theme-color meta', async ({ page }) => {
  await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.desktop, freezeClock: false });
  await gotoStable(page, '/', { clockFrozen: false });

  const toggle = page.locator('#theme-toggle[data-opal-ready]');
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(toggle).toHaveAttribute('data-state', 'off');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);

  const meta = page.locator('meta[name="theme-color"]');
  const inkColor = await meta.getAttribute('data-ink');
  const paperColor = await meta.getAttribute('data-paper');
  await expect(meta).toHaveAttribute('content', inkColor);

  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle).toHaveAttribute('data-state', 'on');
  await expect(meta).toHaveAttribute('content', paperColor);

  await toggle.click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(toggle).toHaveAttribute('data-state', 'off');
  await expect(meta).toHaveAttribute('content', inkColor);
});
