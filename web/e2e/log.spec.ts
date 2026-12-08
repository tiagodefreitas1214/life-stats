// The Log tab in the real page, on the demo: what is saved for one day stays with that day while you move between
// days, and deleting a day empties it. Values are compared with what the day held before, since other tests change
// the same demo log.
import { expect, openView, test } from './fixtures';
import type { Page } from '@playwright/test';

const coffee = (page: Page) => page.getByRole('textbox', { name: 'Coffee', exact: true });
const saved = (page: Page) => page.getByRole('status').filter({ hasText: 'Saved for' });

/** Press + on Coffee `times` times and wait until the day is saved; answers with the value it shows. */
async function addCoffee(page: Page, times: number) {
  for (let i = 0; i < times; i++) await page.getByRole('button', { name: 'Increase Coffee' }).click();
  await expect(saved(page)).toBeVisible();
  return coffee(page).inputValue();
}

test("moving to another day and back keeps both days' values", async ({ page }) => {
  await openView(page, 'today');
  const today = await addCoffee(page, 1);

  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.locator('#day-eyebrow')).toHaveText('Yesterday');
  const yesterday = await addCoffee(page, 2);

  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(page.locator('#day-eyebrow')).toHaveText('Today');
  await expect(coffee(page)).toHaveValue(today);
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(coffee(page)).toHaveValue(yesterday);

  await page.reload();
  await expect(coffee(page)).toHaveValue(today);
});

test('deleting a day empties it', async ({ page }) => {
  await openView(page, 'today');
  const day = new Date(Date.now() - 20 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('Pick a day').fill(day);
  await expect(page.locator('#day-eyebrow')).toHaveText(/days ago$/);
  await addCoffee(page, 1); // so the day surely holds something

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete this day' }).click();
  await expect(page.getByRole('status')).toHaveText('Deleted');
  await expect(page.getByRole('button', { name: 'Delete this day' })).toBeHidden();

  await page.reload();
  await page.getByLabel('Pick a day').fill(day);
  await expect(page.getByRole('status')).toHaveText('Not logged yet');
  await expect(page.getByRole('button', { name: 'Delete this day' })).toBeHidden();
});
