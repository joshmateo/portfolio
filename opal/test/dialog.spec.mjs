import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const URL = '/primitives/dialog/fixture.html';

test.beforeEach(async ({ page }) => {
  await page.goto(URL);
  await page.waitForSelector('dialog[data-opal-ready]', { state: 'attached' });
});

test('trigger ARIA state, showModal open, data-state and focus move inside dialog', async ({ page }) => {
  const trigger = page.locator('#open-basic');
  const dialog = page.locator('#basic-dialog');

  await expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog).toHaveAttribute('data-state', 'closed');
  await expect(dialog).toBeHidden();

  await trigger.click();

  await expect(dialog).toHaveAttribute('data-state', 'open');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog).toBeVisible();
  const isModal = await dialog.evaluate((el) => el.open && el.matches(':modal'));
  expect(isModal).toBe(true);

  const focusInside = await dialog.evaluate((el) => el.contains(document.activeElement));
  expect(focusInside).toBe(true);
});

test('Tab stays inside modal, [data-opal-close] closes, resets returnValue and restores focus', async ({ page }) => {
  const trigger = page.locator('#open-basic');
  const dialog = page.locator('#basic-dialog');

  // Seed a stale returnValue before opening to verify reset on close.
  await dialog.evaluate((el) => { el.returnValue = 'stale'; });
  await trigger.click();

  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('Tab');
    const inMain = await page.locator('main').evaluate((m) => m.contains(document.activeElement));
    expect(inMain).toBe(false);
  }
  await page.locator('#outside-btn').focus();
  await expect(page.locator('#outside-btn')).not.toBeFocused();

  await page.locator('#close-basic').click();

  await expect(dialog).toHaveAttribute('data-state', 'closed');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog).toBeHidden();
  expect(await dialog.evaluate((el) => el.returnValue)).toBe('');
  await expect(trigger).toBeFocused();
});

test('Escape closes and restores focus; form method="dialog" reports returnValue and resets it', async ({ page }) => {
  const trigger = page.locator('#open-basic');
  const dialog = page.locator('#basic-dialog');

  await trigger.click();
  await page.keyboard.press('Escape');

  await expect(dialog).toHaveAttribute('data-state', 'closed');
  await expect(trigger).toBeFocused();

  await trigger.click();
  await page.locator('#form-ok').click();

  await expect(dialog).toHaveAttribute('data-state', 'closed');
  expect(await dialog.evaluate((el) => el.returnValue)).toBe('');
  const events = await page.evaluate(() => window.__dialogEvents);
  const lastClose = events.filter((e) => e.type === 'opal:close').at(-1);
  expect(lastClose).toEqual({ type: 'opal:close', id: 'basic-dialog', returnValue: 'ok' });
});

test('animated dialog enters data-state="closing" before closing to "closed"', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const trigger = page.locator('#open-animated');
  const dialog = page.locator('#animated-dialog');

  await trigger.click();
  await expect(dialog).toHaveAttribute('data-state', 'open');

  await page.locator('#close-animated').click();
  await expect(dialog).toHaveAttribute('data-state', 'closing');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');

  await expect(dialog).toHaveAttribute('data-state', 'closed');
  const events = await page.evaluate(() => window.__dialogEvents.filter((e) => e.id === 'animated-dialog'));
  expect(events.map((e) => e.type)).toEqual(['opal:open', 'opal:closing', 'opal:close']);
  expect(events.at(-1).returnValue).toBe('dismissed');
});

test('duplicate open() is a no-op; reopen or double-Escape during closing resolves cleanly', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const dialog = page.locator('#animated-dialog');

  // Calling open() twice while already open emits opal:open only once
  await page.evaluate(() => {
    const ctrl = window.__controllers.find((c) => c.dialog.id === 'animated-dialog');
    ctrl.open();
    ctrl.open();
  });
  await expect(dialog).toHaveAttribute('data-state', 'open');
  const openCount = await page.evaluate(
    () => window.__dialogEvents.filter((e) => e.id === 'animated-dialog' && e.type === 'opal:open').length
  );
  expect(openCount).toBe(1);

  // Close enters closing; calling open() cancels the close timer and returns to open
  await page.locator('#close-animated').click();
  await expect(dialog).toHaveAttribute('data-state', 'closing');
  await page.evaluate(() => {
    const ctrl = window.__controllers.find((c) => c.dialog.id === 'animated-dialog');
    ctrl.open();
  });
  await expect(dialog).toHaveAttribute('data-state', 'open');
  await page.waitForTimeout(180);
  await expect(dialog).toHaveAttribute('data-state', 'open');

  // Double-Escape during closing closes immediately without waiting for delay
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveAttribute('data-state', 'closing');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveAttribute('data-state', 'closed');
});

test('zero Axe WCAG 2.2 AA violations when closed and when open', async ({ page }) => {
  const closedResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze();
  expect(closedResults.violations).toEqual([]);

  await page.locator('#open-basic').click();
  await expect(page.locator('#basic-dialog')).toHaveAttribute('data-state', 'open');

  const openResults = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze();
  expect(openResults.violations).toEqual([]);
});
