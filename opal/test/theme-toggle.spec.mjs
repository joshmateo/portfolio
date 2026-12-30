import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const URL = '/primitives/theme-toggle/fixture.html';

test.beforeEach(async ({ page }) => {
  await page.goto(URL);
  await page.waitForSelector('[data-opal="theme-toggle"][data-opal-ready]');
});

test('initial state sets aria-pressed, data-state and <html data-theme> from system light scheme', async ({ page }) => {
  const html = page.locator('html');
  const btn = page.locator('#theme-btn');

  await expect(html).toHaveAttribute('data-theme', 'paper');
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await expect(btn).toHaveAttribute('data-state', 'on');
});

test('clicking toggles paper <-> "" (attribute removed), flips state, emits opal:theme and calls setStored', async ({ page }) => {
  const html = page.locator('html');
  const btn = page.locator('#theme-btn');

  await btn.click();

  await expect(html).not.toHaveAttribute('data-theme', /.*/);
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await expect(btn).toHaveAttribute('data-state', 'off');

  await btn.click();

  await expect(html).toHaveAttribute('data-theme', 'paper');
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await expect(btn).toHaveAttribute('data-state', 'on');

  const events = await page.evaluate(() => window.__themeEvents);
  expect(events).toEqual([
    { theme: '', isLight: false, matchesSystem: false, userInitiated: true },
    { theme: 'paper', isLight: true, matchesSystem: true, userInitiated: true },
  ]);

  const storedCalls = await page.evaluate(() => window.__storedCalls);
  expect(storedCalls).toEqual([
    { theme: '', matchesSystem: false },
    { theme: 'paper', matchesSystem: true },
  ]);
});

test('keyboard Enter and Space operate the toggle and show --focus-ring outline', async ({ page }) => {
  const html = page.locator('html');
  const btn = page.locator('#theme-btn');

  await page.keyboard.press('Tab');
  await expect(btn).toBeFocused();
  await expect.poll(() => btn.evaluate((el) => getComputedStyle(el).outlineColor)).toBe('rgb(0, 80, 200)');

  await page.keyboard.press('Enter');
  await expect(html).not.toHaveAttribute('data-theme', /.*/);
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await expect(btn).toHaveAttribute('data-state', 'off');
  await expect.poll(() => btn.evaluate((el) => getComputedStyle(el).outlineColor)).toBe('rgb(102, 170, 255)');

  await page.keyboard.press('Space');
  await expect(html).toHaveAttribute('data-theme', 'paper');
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await expect(btn).toHaveAttribute('data-state', 'on');
});

test('sync() follows OS scheme when stored override is cleared to null (cross-tab unpin)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  const html = page.locator('html');
  const btn = page.locator('#theme-btn');

  // Pin to paper while OS is dark
  await page.evaluate(() => {
    window.__setStored('paper');
    window.__themeController.sync();
  });
  await expect(html).toHaveAttribute('data-theme', 'paper');
  await expect(btn).toHaveAttribute('aria-pressed', 'true');

  // Simulate another tab clearing storage back to system (null)
  await page.evaluate(() => {
    window.__setStored(null);
    window.__themeController.sync();
  });
  await expect(html).not.toHaveAttribute('data-theme', /.*/);
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await expect(btn).toHaveAttribute('data-state', 'off');
});

test('zero Axe WCAG 2.2 AA violations in both states', async ({ page }) => {
  const lightResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze();
  expect(lightResults.violations).toEqual([]);

  await page.locator('#theme-btn').click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);

  const darkResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze();
  expect(darkResults.violations).toEqual([]);
});
