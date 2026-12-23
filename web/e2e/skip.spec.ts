// Skipping in the real page, on the demo (step 5.11b): a whole day from the Log's actions, with the keyboard at
// 390 px, kept after a reload and asked for again; one card's day from its menu, told apart from No; and a day with
// nothing logged at all, listed in Missing data and skipped whole with "Nothing to add", then asked for again.
import type { Page } from '@playwright/test';
import { expect, openView, test } from './fixtures';

const card = (page: Page, name: string) =>
  page.locator('.metric').filter({ has: page.getByText(name, { exact: true }) });
const notice = (page: Page) => page.locator('.noticebar');

/** Open a day 20 days ago on the Log with nothing logged on it (its values deleted); its date as the Log says it. */
async function emptyDay(page: Page): Promise<string> {
  await openView(page, 'today');
  const day = new Date(Date.now() - 20 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('Pick a day').fill(day);
  await expect(page.locator('#day-eyebrow')).toHaveText(/days ago$/);
  const del = page.getByRole('button', { name: 'Delete this day' });
  if (await del.isVisible()) {
    page.once('dialog', (dialog) => void dialog.accept());
    await del.click();
    await expect(page.getByRole('status')).toHaveText('Deleted');
  }
  return (await page.locator('#day-label').textContent()) ?? '';
}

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
  await page.getByLabel('Pick a day').fill(new Date(Date.now() - 20 * 86_400_000).toISOString().slice(0, 10));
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

test('a day with nothing logged is listed in Missing data; "Nothing to add" skips it whole; Ask again lists it again', async ({
  page,
}) => {
  const date = await emptyDay(page);
  await openView(page, 'missing');
  const section = page.locator('#missing-nothing');
  await expect(section.getByRole('heading', { name: 'Days with nothing logged' })).toBeVisible();
  const row = section.locator('.missrow').filter({ hasText: date });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'Nothing to add: ' + date }).click();
  await expect(page.locator('#missing-status')).toContainText('Skipped whole: ' + date);
  await expect(row).toHaveCount(0);

  await page.locator('#missing-skipped summary').click();
  await page.getByRole('button', { name: 'Ask again for ' + date }).click();
  await expect(section.locator('.missrow').filter({ hasText: date })).toHaveCount(1);
});
