import { test, expect } from '@playwright/test';
import { preparePage, gotoStable, VIEWPORTS } from './helpers.mjs';

test.describe('Visual regression snapshots', () => {
  test('home desktop — Ink (rest)', async ({ page }) => {
    await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.desktop });
    await gotoStable(page, '/');
    await expect(page).toHaveScreenshot('home-desktop-ink.png');
  });

  test('home desktop — Paper (rest)', async ({ page }) => {
    await preparePage(page, { theme: 'paper', viewport: VIEWPORTS.desktop });
    await gotoStable(page, '/');
    await expect(page).toHaveScreenshot('home-desktop-paper.png');
  });

  test('home mobile — Ink (rest)', async ({ page }) => {
    await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.mobile });
    await gotoStable(page, '/');
    await expect(page).toHaveScreenshot('home-mobile-ink.png');
  });

  test('home mobile — Paper (rest)', async ({ page }) => {
    await preparePage(page, { theme: 'paper', viewport: VIEWPORTS.mobile });
    await gotoStable(page, '/');
    await expect(page).toHaveScreenshot('home-mobile-paper.png');
  });

  test('home desktop — #architecture modal (Desktop view)', async ({ page }) => {
    await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.desktop });
    await gotoStable(page, '/');
    await page.click('#hero-arch-door');
    await page.clock.runFor(450);
    await expect(page.locator('#architecture')).toBeVisible();
    await expect(page).toHaveScreenshot('home-modal-desktop.png');
  });

  test('home desktop — #architecture modal (LLMS.TXT view)', async ({ page }) => {
    await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.desktop });
    await gotoStable(page, '/');
    await page.click('#hero-arch-door');
    await page.clock.runFor(450);
    await page.click('#cs-global-vp [data-cs-vp="llms"]');
    await page.clock.runFor(450);
    await expect(page.locator('#layer-5 .cs-chap-num')).toHaveText('01 / Guardrails');
    await expect(page).toHaveScreenshot('home-modal-llms.png');
  });

  test('about desktop — Ink (rest)', async ({ page }) => {
    await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.desktop });
    await gotoStable(page, '/about.html');
    await expect(page).toHaveScreenshot('about-desktop-ink.png');
  });

  test('about desktop — Paper (rest)', async ({ page }) => {
    await preparePage(page, { theme: 'paper', viewport: VIEWPORTS.desktop });
    await gotoStable(page, '/about.html');
    await expect(page).toHaveScreenshot('about-desktop-paper.png');
  });

  test('about mobile — Ink (rest)', async ({ page }) => {
    await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.mobile });
    await gotoStable(page, '/about.html');
    await expect(page).toHaveScreenshot('about-mobile-ink.png');
  });

  test('about mobile — Paper (rest)', async ({ page }) => {
    await preparePage(page, { theme: 'paper', viewport: VIEWPORTS.mobile });
    await gotoStable(page, '/about.html');
    await expect(page).toHaveScreenshot('about-mobile-paper.png');
  });

  test('case study (Spotify Encore) desktop — Ink', async ({ page }) => {
    await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.desktop });
    await gotoStable(page, '/work/spotify-encore.html');
    await expect(page).toHaveScreenshot('spotify-desktop-ink.png');
  });

  test('case study (Spotify Encore) mobile — Ink', async ({ page }) => {
    await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.mobile });
    await gotoStable(page, '/work/spotify-encore.html');
    await expect(page).toHaveScreenshot('spotify-mobile-ink.png');
  });

  test('article (Blending Brand and Product) desktop — Ink', async ({ page }) => {
    await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.desktop });
    await gotoStable(page, '/writing/blending-brand-and-product.html');
    await expect(page).toHaveScreenshot('article-desktop-ink.png');
  });

  test('article (Blending Brand and Product) mobile — Ink', async ({ page }) => {
    await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.mobile });
    await gotoStable(page, '/writing/blending-brand-and-product.html');
    await expect(page).toHaveScreenshot('article-mobile-ink.png');
  });

  test('404 desktop — Ink', async ({ page }) => {
    await preparePage(page, { theme: 'ink', viewport: VIEWPORTS.desktop });
    await gotoStable(page, '/404.html');
    await expect(page).toHaveScreenshot('404-desktop-ink.png');
  });
});
