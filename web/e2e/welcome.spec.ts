// The first use (step 5.13b), from a new, empty database: the page opens on the welcome screen, without the tabs;
// a template's card opens the creator filled in, its Save brings the tabs and the Log on the new row, and a value
// typed there is still there after a reload. In English, and in Spanish chosen on the welcome screen itself. And the
// other way in: open the demo, then "Start my own", which asks once and comes back to the welcome screen, in the
// language chosen before. first-days.spec.ts goes on from there.
import type { Page } from '@playwright/test';
import { expect, numberIn, rowSays, test } from './fixtures';

test.use({ demoDays: null }); // a new database, as a new user's

const welcome = (page: Page, name: string) => page.getByRole('heading', { name, level: 1 });
const tabs = (page: Page) => page.locator('#tab-today');

async function firstValue(page: Page, words: { group: string; metric: string; save: string; saved: RegExp }) {
  await page.getByRole('group', { name: words.group }).getByRole('button', { name: words.metric }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: words.save, exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(tabs(page)).toBeVisible();
  // The Log opens on the new card, which it draws a moment after the tabs come: the focus is on its control.
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[id^="card-"] .answer'))).toBe(true);

  const box = await numberIn(page, words.metric);
  await box.fill('6000');
  await box.press('Enter'); // typing only shows it: Enter is Done
  await expect(page.getByRole('status').filter({ hasText: words.saved })).toBeVisible();
  await page.reload();
  await expect(tabs(page)).toBeVisible();
  await expect(rowSays(page, words.metric)).toHaveText(/^6,?000 (steps|pasos)$/);
}

test('an empty app opens on the welcome screen; a template leads to a first value, kept after a reload', async ({
  page,
}) => {
  await page.goto('/');
  await expect(welcome(page, 'What would you like to understand?')).toBeVisible();
  await expect(tabs(page)).toHaveCount(0);
  await expect(page.getByRole('note')).toHaveCount(0);
  await firstValue(page, { group: 'Body', metric: 'Steps', save: 'Create metric', saved: /Saved for/ });
  await expect(welcome(page, 'What would you like to understand?')).toHaveCount(0);
});

test('the same in Spanish, chosen on the welcome screen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Español' }).click();
  await expect(welcome(page, '¿Qué te gustaría entender?')).toBeVisible();
  await firstValue(page, { group: 'Cuerpo', metric: 'Pasos', save: 'Crear métrica', saved: /Guardado para/ });
});

test('the demo, then "Start my own": one question, and the welcome screen again', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Español' }).click();
  await page.getByRole('radio', { name: 'English' }).click();
  await page.getByRole('button', { name: 'Look around with made-up days' }).click();
  await expect(tabs(page)).toBeVisible({ timeout: 60_000 });
  const line = page.getByRole('note').filter({ hasText: 'This is the demo' });
  await expect(line).toBeVisible();
  await expect(page.locator('[id^="card-"]').first()).toBeVisible();

  await line.getByRole('button', { name: 'Start my own' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Start your own log?' });
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(line).toBeVisible();

  await line.getByRole('button', { name: 'Start my own' }).click();
  await dialog.getByRole('button', { name: 'Delete and start' }).click();
  await expect(welcome(page, 'What would you like to understand?')).toBeVisible({ timeout: 60_000 });
  await expect(tabs(page)).toHaveCount(0);
  await expect(page.getByRole('note')).toHaveCount(0);
});
