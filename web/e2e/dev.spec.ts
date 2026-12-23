// The page under the Vite dev server, as `npm run dev` serves it and the user checks it by hand. Development mode does
// what the built page never does: React's StrictMode runs each effect twice, so a dialog is opened, closed and opened
// again, and the close event of the first close arrives late. From the Log and from Settings, the creator, the editor
// and History open and stay open, and one edit saves, with no error in the page.
import type { Locator, Page } from '@playwright/test';
import { expect, openView, test } from './fixtures';

const dialog = (page: Page) => page.getByRole('dialog');

/** Still open a moment later: the late close event of StrictMode's first close has come and gone. */
async function staysOpen(page: Page) {
  await expect(dialog(page)).toBeVisible();
  await page.waitForTimeout(400);
  await expect(dialog(page)).toBeVisible();
}

const card = (page: Page, name: string) =>
  page.locator('[id^="card-"]').filter({ has: page.getByText(name, { exact: true }) });
async function fromMenu(c: Locator, name: string, choice: 'Edit' | 'History') {
  await c.getByLabel(`Options for ${name}`).click();
  await c.getByRole('button', { name: choice, exact: true }).click();
}

test('the creator, the editor and History open and stay open under the dev server, and an edit saves', async ({
  page,
}) => {
  test.slow(); // the dev server compiles each module the first time it is asked for
  await openView(page, 'today');
  await page.getByRole('button', { name: '+ New metric' }).click();
  await staysOpen(page);
  await page.keyboard.press('Escape'); // nothing typed: it closes at once
  await expect(dialog(page)).toBeHidden();

  await fromMenu(card(page, 'Energy'), 'Energy', 'Edit');
  await staysOpen(page);
  const d = dialog(page);
  await d.getByRole('button', { name: '1 Name' }).click();
  await d.getByRole('textbox', { name: 'Name' }).fill('Energy level');
  await d.getByRole('button', { name: '4 Save' }).click();
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(d).toBeHidden();
  await expect(card(page, 'Energy level')).toBeVisible();

  await fromMenu(card(page, 'Energy level'), 'Energy level', 'History');
  await staysOpen(page);
  await expect(d.locator('.hist > li')).toHaveCount(3);
  await d.getByRole('button', { name: 'Close' }).click();
  await expect(d).toBeHidden();

  await openView(page, 'settings');
  const list = page.locator('#setting-metrics');
  await list.getByRole('button', { name: '+ New metric' }).click();
  await staysOpen(page);
  await page.keyboard.press('Escape');
  await list.getByRole('button', { name: 'Edit Sleep', exact: true }).click();
  await staysOpen(page);
  await d.getByRole('button', { name: 'Close' }).click();
  await list.getByRole('button', { name: 'History of Sleep', exact: true }).click();
  await staysOpen(page);
  await d.getByRole('button', { name: 'Close' }).click();
  await expect(d).toBeHidden();
});
