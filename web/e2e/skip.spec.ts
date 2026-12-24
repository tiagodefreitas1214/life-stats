// Skipping in the real page, on the demo (step 5.11b): a whole day from the Log's actions, with the keyboard at
// 390 px, kept after a reload and asked for again; one card's day from its menu, told apart from No; and a day with
// nothing logged at all, listed in the days to fill in and skipped whole with "Nothing to add", then asked for again.
import type { Page } from '@playwright/test';
import { dayMenu, daysAgo, emptyDay, expect, test } from './fixtures';

const card = (page: Page, name: string) =>
  page.locator('.metric').filter({ has: page.getByText(name, { exact: true }) });
const notice = (page: Page) => page.locator('.noticebar');

test('a whole day skipped with the keyboard at 390 px: every card says so, after a reload too; then asked again', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const date = await emptyDay(page);
  await page.getByRole('button', { name: 'Skip this day' }).focus();
  await page.keyboard.press('Enter');
  await expect(notice(page)).toContainText(date + ' is skipped whole');
  await expect(card(page, 'Water')).toContainText('Skipped with the whole day');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.reload();
  await page.getByLabel('Pick a day').fill(daysAgo(20));
  await expect(card(page, 'Water')).toContainText('Skipped with the whole day');
  await page.getByRole('button', { name: 'Ask for this day again' }).click();
  await expect(card(page, 'Water')).not.toContainText('Skipped');
  await expect(page.getByRole('button', { name: 'Skip this day' })).toBeVisible();
});

test('one card’s day skipped from its menu, said apart from No; Ask again on the card; Undo in the message', async ({
  page,
}) => {
  await emptyDay(page);
  const water = card(page, 'Water');
  await water.getByLabel('Options for Water').click();
  const skip = water.getByRole('button', { name: 'Skip: not due, or couldn’t' });
  await expect(skip).toHaveAttribute('title', /No or 0 means you didn’t do it/);
  await skip.click();
  await expect(water).toContainText('Skipped: it wasn’t due, or you couldn’t');
  await expect(notice(page)).toContainText('Water is skipped on');
  await notice(page).getByRole('button', { name: 'Undo the skip' }).click();
  await expect(water).not.toContainText('Skipped');

  await water.getByLabel('Options for Water').click();
  await water.getByRole('button', { name: 'Skip: not due, or couldn’t' }).click();
  await water.getByRole('button', { name: 'Ask for Water again' }).click();
  await expect(water).not.toContainText('Skipped');
});

test('a day with nothing logged is one of the days to fill in; "Nothing to add" skips it whole; Ask again lists it', async ({
  page,
}) => {
  const date = await emptyDay(page);
  const short = (await page.locator('#day-label').textContent())!;
  await (await dayMenu(page)).getByRole('button', { name: 'Days to fill in, and skipped' }).click();
  const head = page.locator('#fill-head');
  await expect(head).toHaveAttribute('aria-expanded', 'true');
  await expect(head).toBeFocused();
  const days = page.locator('#missing-nothing .fill-day').filter({ hasText: short });
  await expect(days).toHaveCount(1);
  await days.getByRole('button', { name: /^Nothing to add: / }).click();
  await expect(notice(page)).toContainText('Skipped whole');
  await expect(days).toHaveCount(0);
  await expect(head).toBeFocused();

  await page.locator('#missing-skipped summary').click();
  await page.getByRole('button', { name: 'Ask again for ' + date }).click();
  await expect(days).toHaveCount(1);
  // "Fill in" goes to that day, closes the list and starts at its top.
  await days.getByRole('button', { name: /^Fill in / }).click();
  await expect(head).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#day-eyebrow')).toBeFocused();
  await expect(page.locator('#day-label')).toHaveAttribute('title', date);
});
