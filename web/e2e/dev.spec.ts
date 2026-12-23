// The page under the Vite dev server, as `npm run dev` serves it and the user checks it by hand. Development mode does
// what the built page never does: React's StrictMode runs each effect twice, so a dialog is opened, closed and opened
// again, and the close event of the first close arrives late; and React can draw after the next frame. From the Log and
// from Settings, the creator, the editor and History open and stay open, and one edit saves, with no error in the
// page; +1 taps count once each; a category's form gives the focus back to its row's button, and quick moves all count;
// the delete questions stay open, each with the focus where a person would type, and Undo brings the metric back; a
// list's form keeps the focus on ↑ ↓ as its metrics move, and gives it back to the row's Edit once saved.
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
  await expect(dialog(page).getByRole('textbox', { name: 'Name' })).toBeFocused(); // StrictMode's second run keeps it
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

test('+1 under the dev server: quick taps all count once, and Undo +1 takes one back', async ({ page }) => {
  test.slow();
  await openView(page, 'today');
  const box = page.getByRole('textbox', { name: 'Coffee', exact: true });
  if (await box.inputValue()) {
    await box.fill(''); // the day starts with no Coffee
    await expect(page.getByRole('status').filter({ hasText: 'Saved for' })).toBeVisible();
  }
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Add 1 to Coffee' }).click();
  await expect(box).toHaveValue('5');
  await page.getByRole('button', { name: 'Undo the last +1 of Coffee' }).click();
  await expect(box).toHaveValue('4');
  await page.reload();
  await expect(box).toHaveValue('4');
});

test('categories under the dev server: the focus comes back to the row after a save or a cancel, and quick moves count', async ({
  page,
}) => {
  test.slow();
  await openView(page, 'settings');
  await page.getByRole('button', { name: '+ New category' }).click();
  await page.getByRole('form', { name: 'New category' }).getByLabel('Name').fill('Work');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Edit the category Work' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByRole('form', { name: 'Edit the category Work' }).getByLabel('Name').fill('Job');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Edit the category Job' })).toBeFocused();
  await page.getByRole('button', { name: '+ New category' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '+ New category' })).toBeFocused();
  // Two presses in a row, the second before the first is saved: Job moves two places.
  await page.getByRole('button', { name: 'Move the category Job up' }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.locator('#setting-metrics .cathead-set b')).toHaveText([
    'Mind & learning',
    'Body & health',
    'Job',
    'Home',
    'Mood',
    'Other',
  ]);
});

test('the delete questions under the dev server: they stay open, the focus is where it should be, Undo restores', async ({
  page,
}) => {
  test.slow();
  await openView(page, 'today');
  const water = card(page, 'Water');
  await water.getByLabel('Options for Water').click();
  await water.getByRole('button', { name: 'Delete', exact: true }).click();
  await staysOpen(page);
  await expect(dialog(page).getByRole('heading', { name: 'Delete Water?' })).toBeFocused();
  await dialog(page).getByRole('button', { name: 'Continue to delete…' }).click();
  await expect(dialog(page).getByRole('textbox')).toBeFocused();
  await page.keyboard.type('Water');
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeHidden();
  await expect(water).toHaveCount(0);
  const undo = page.getByRole('button', { name: 'Undo: Water as it was' });
  await expect(undo).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.noticebar')).toContainText('Water is back, with every value.');
  await expect(card(page, 'Water')).toBeVisible();
  await expect(page.locator('[data-boundary]')).toHaveCount(0);
});

test('a list under the dev server: the focus stays on ↑ as a metric moves, and goes to Edit once saved', async ({
  page,
}) => {
  test.slow();
  await openView(page, 'settings');
  await page.getByRole('button', { name: '+ New list' }).click();
  const form = page.getByRole('form', { name: 'New list' });
  await expect(form.getByRole('textbox', { name: 'Name' })).toBeFocused();
  await page.keyboard.type('Morning');
  for (const name of ['Weight', 'Water', 'Sleep']) await form.getByRole('checkbox', { name, exact: true }).check();
  const up = form.getByRole('button', { name: 'Move Sleep up in the list' });
  await up.focus();
  await page.keyboard.press('Enter');
  await expect(up).toBeFocused();
  await page.keyboard.press('Enter'); // now first: the focus moves to its ↓
  await expect(form.getByRole('button', { name: 'Move Sleep down in the list' })).toBeFocused();
  await expect(form.locator('.listorder li')).toHaveText(['Sleep', 'Weight', 'Water'].map((n) => new RegExp('^' + n)));
  await form.getByRole('textbox', { name: 'Name' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Edit the list Morning' })).toBeFocused();
});
