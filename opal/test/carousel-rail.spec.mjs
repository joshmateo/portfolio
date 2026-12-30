import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const URL = '/primitives/carousel-rail/fixture.html';

test.beforeEach(async ({ page }) => {
  await page.goto(URL);
  await page.waitForSelector('#plain[data-opal-ready]');
});

test('overflowing rail gets a counter row with labelled, initially-prev-disabled buttons', async ({ page }) => {
  const row = page.locator('[data-opal-part="row"]').first();
  await expect(row).toBeVisible();
  await expect(row.locator('[data-opal-part="counter"]')).toHaveText('01 / 04');
  await expect(row.locator('[data-opal-part="prev"]')).toHaveAttribute('aria-label', 'Previous project');
  await expect(row.locator('[data-opal-part="next"]')).toHaveAttribute('aria-label', 'Next project');
  await expect(row.locator('[data-opal-part="prev"]')).toBeDisabled();
  await expect(page.locator('#plain')).toHaveAttribute('data-state', 'overflow');
});

test('next/prev scroll the rail, update the counter and disable at the ends', async ({ page }) => {
  const row = page.locator('[data-opal-part="row"]').first();
  const next = row.locator('[data-opal-part="next"]');
  const prev = row.locator('[data-opal-part="prev"]');
  await next.click();
  await expect(row.locator('[data-opal-part="counter"]')).toHaveText('02 / 04');
  await expect(prev).toBeEnabled();
  await expect(page.locator('#plain')).toHaveAttribute('data-index', '2');
  await page.evaluate(() => { const r = document.getElementById('plain'); r.scrollLeft = r.scrollWidth; });
  await expect.poll(() => next.isDisabled()).toBe(true);
  await expect(row.locator('[data-opal-part="counter"]')).toHaveText('04 / 04');
  await prev.click();
  await expect(next).toBeEnabled();
});

test('buttons are keyboard operable and show the shared focus ring', async ({ page }) => {
  const next = page.locator('[data-opal-part="row"] [data-opal-part="next"]').first();
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-opal-part="counter"]').first()).toHaveText('02 / 04');
  await expect.poll(() => next.evaluate((el) => getComputedStyle(el).outlineColor)).toBe('rgb(0, 80, 200)');
});

test('focus moves to Previous instead of dropping to body when Next disables at the end', async ({ page }) => {
  const row = page.locator('[data-opal-part="row"]').first();
  const next = row.locator('[data-opal-part="next"]');
  await next.focus();
  await page.evaluate(() => { const r = document.getElementById('plain'); r.scrollLeft = r.scrollWidth; });
  await expect.poll(() => next.isDisabled()).toBe(true);
  await expect(row.locator('[data-opal-part="prev"]')).toBeFocused();
});

test('dock mode moves controls into the target, no counter row', async ({ page }) => {
  const head = page.locator('#docked-scope .head');
  await expect(head).toHaveAttribute('data-carousel-docked', '');
  await expect(head.locator('[data-opal-part="controls"]')).toBeVisible();
  await expect(page.locator('#docked-scope [data-opal-part="row"]')).toHaveCount(0);
  await expect(head.locator('[data-opal-part="prev"]')).toHaveAttribute('aria-label', 'Previous item');
});

test('rails that fit or hold a single item stay quiet', async ({ page }) => {
  await expect(page.locator('#fits')).toHaveAttribute('data-state', 'fit');
  await expect(page.locator('#single')).not.toHaveAttribute('data-opal-ready', /.*/);
  await expect(page.locator('[data-opal-part="row"]:visible')).toHaveCount(1);
});

test('controls are hidden when the rail stops overflowing', async ({ page }) => {
  await page.evaluate(() => { document.getElementById('plain').style.display = 'block'; });
  await expect(page.locator('#plain')).toHaveAttribute('data-state', 'fit');
  await expect(page.locator('[data-opal-part="row"]').first()).toBeHidden();
});

test('no Axe violations', async ({ page }) => {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
