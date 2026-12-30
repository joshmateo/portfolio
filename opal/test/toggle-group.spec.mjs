import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const URL = '/primitives/toggle-group/fixture.html';

test.beforeEach(async ({ page }) => {
  await page.goto(URL);
  await page.waitForSelector('[data-opal-ready]');
});

test('pressed mode: aria-pressed, data-state and roving tabindex', async ({ page }) => {
  const items = page.locator('#pressed [data-value]');
  await expect(items.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(items.nth(0)).toHaveAttribute('data-state', 'on');
  await expect(items.nth(1)).toHaveAttribute('aria-pressed', 'false');
  await expect(items.nth(1)).toHaveAttribute('tabindex', '-1');
  await expect(page.locator('#pressed')).toHaveAttribute('data-value', 'list');
});

test('pressed mode: arrows move focus only, Enter selects, Home/End wrap', async ({ page }) => {
  const items = page.locator('#pressed [data-value]');
  await items.nth(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(items.nth(1)).toBeFocused();
  await expect(items.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(items.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('End');
  await expect(items.nth(2)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(items.nth(0)).toBeFocused();
});

test('tab mode: role, selection follows arrows, panels toggle hidden', async ({ page }) => {
  await expect(page.locator('#tabs')).toHaveAttribute('role', 'tablist');
  const tabs = page.locator('#tabs [data-value]');
  await expect(tabs.nth(0)).toHaveAttribute('role', 'tab');
  await expect(page.locator('#panel-one')).toBeVisible();
  await expect(page.locator('#panel-two')).toBeHidden();
  await tabs.nth(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#panel-two')).toBeVisible();
  await expect(page.locator('#panel-one')).toBeHidden();
});

test('emits opal:change once per real change and is idempotent', async ({ page }) => {
  await page.locator('#pressed [data-value="grid"]').click();
  await page.locator('#pressed [data-value="grid"]').click();
  await page.evaluate(async () => (await import('/primitives/toggle-group/toggle-group.js')).init());
  await page.locator('#pressed [data-value="table"]').click();
  expect(await page.evaluate(() => window.__events)).toEqual(['grid', 'table']);
});

test('structural css: [hidden] wins, focus ring uses the token', async ({ page }) => {
  const tab = page.locator('#tabs [data-value="two"]');
  await page.locator('#tabs [data-value="one"]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab).toBeFocused();
  // Chromium eases the focus ring in over a frame, so poll instead of reading once.
  await expect.poll(() => tab.evaluate((el) => getComputedStyle(el).outlineColor)).toBe('rgb(0, 80, 200)');
  await page.evaluate(() => { document.querySelector('#panel-one').setAttribute('style', 'display:block'); });
  await page.evaluate(() => document.querySelector('#panel-one').setAttribute('hidden', ''));
  await expect(page.locator('#panel-one')).toBeHidden();
});

test('zero Axe violations', async ({ page }) => {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze();
  expect(results.violations).toEqual([]);
});
