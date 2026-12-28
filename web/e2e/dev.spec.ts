// The page under the Vite dev server, as `npm run dev` serves it and the user checks it by hand. Development mode does
// what the built page never does: React's StrictMode runs each effect twice, so a dialog is opened, closed and opened
// again, and the close event of the first close arrives late; and React can draw after the next frame. From the Log and
// from Settings, the creator, the editor and History open and stay open, and one edit saves, with no error in the
// page; +1 taps count once each; a category's form gives the focus back to its row's "⋯", and quick moves all count;
// the question of a delete stays open, with the focus on its title, and Undo brings the metric back; a
// list's form keeps the focus on a handle as its metric moves, and gives it to the list's "⋯" once saved.
import type { Locator, Page } from '@playwright/test';
import { expect, finish, inPart, openRow, openView, pick, rowSays, saveChanges, test } from './fixtures';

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
  await page.getByRole('button', { name: 'New metric' }).click();
  await staysOpen(page);
  await expect(dialog(page).getByRole('textbox', { name: 'Name' })).toBeFocused(); // StrictMode's second run keeps it
  await page.keyboard.press('Escape'); // nothing typed: it closes at once
  await expect(dialog(page)).toBeHidden();

  await fromMenu(card(page, 'Energy'), 'Energy', 'Edit');
  await staysOpen(page);
  const d = dialog(page);
  await inPart(d, 'Name', () => d.getByRole('textbox', { name: 'Name' }).fill('Energy level'));
  await expect(d.getByRole('button', { name: /^Name/ })).toBeFocused(); // StrictMode's second run keeps it
  await saveChanges(d);
  await expect(card(page, 'Energy level')).toBeVisible();

  await fromMenu(card(page, 'Energy level'), 'Energy level', 'History');
  await staysOpen(page);
  await expect(d.locator('.hist > li')).toHaveCount(3);
  // Undo's question and back, by Escape: the focus is on the same Undo.
  const undo = d.getByRole('button', { name: /^Undo the change of/ }).first();
  await undo.click();
  await expect(d.getByRole('heading', { name: 'Undo this change?' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(undo).toBeFocused();
  await d.getByRole('button', { name: 'Close' }).click();
  await expect(d).toBeHidden();

  await openView(page, 'settings&screen=metrics');
  await page.getByRole('button', { name: 'New metric' }).click();
  await staysOpen(page);
  await page.keyboard.press('Escape');
  await pick(page, 'Options for Sleep', 'Edit');
  await staysOpen(page);
  await d.getByRole('button', { name: 'Close' }).click();
  await pick(page, 'Options for Sleep', 'History');
  await staysOpen(page);
  await d.getByRole('button', { name: 'Close' }).click();
  await expect(d).toBeHidden();
});

test('the form of an event opens with its first box ready under the dev server, and saves', async ({ page }) => {
  test.slow();
  await openView(page, 'timeline');
  await page.getByRole('button', { name: 'New event' }).click();
  const form = dialog(page);
  await expect(form.getByRole('textbox', { name: 'What happened' })).toBeFocused(); // StrictMode's second run keeps it
  await page.keyboard.press('Escape');
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'New event' })).toBeFocused();
  await page.getByRole('button', { name: 'New event' }).click();
  await form.getByRole('textbox', { name: 'What happened' }).fill('Dance classes');
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Dance classes' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Options for Dance classes' })).toBeFocused();
});

test('+1 under the dev server: quick taps all count once, and the total, −, Done takes one back', async ({ page }) => {
  test.slow();
  await openView(page, 'today');
  const total = rowSays(page, 'Coffee');
  await expect(total).toHaveText('0'); // the demo's today is empty
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Add 1: Coffee' }).click();
  await expect(total).toHaveText('5');
  await openRow(page, 'Coffee');
  await page.getByRole('button', { name: 'Decrease Coffee' }).click();
  await finish(page, 'Coffee');
  await expect(total).toHaveText('4');
  await page.reload();
  await expect(total).toHaveText('4');
});

test('categories under the dev server: the focus comes back to the row after a save or a cancel, and quick moves count', async ({
  page,
}) => {
  test.slow();
  await openView(page, 'settings&screen=metrics');
  await page.getByRole('button', { name: 'New category' }).click();
  await expect(dialog(page).getByLabel('Name')).toBeFocused(); // StrictMode's second run keeps it
  await dialog(page).getByLabel('Name').fill('Work');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Options for the category Work' })).toBeFocused();
  await pick(page, 'Options for the category Work', 'Change name and colour');
  await dialog(page).getByLabel('Name').fill('Job');
  await page.keyboard.press('Enter');
  const job = page.getByRole('button', { name: 'Options for the category Job' });
  await expect(job).toBeFocused();
  await page.getByRole('button', { name: 'New category' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'New category' })).toBeFocused();
  // Two moves in a row, the second chosen before the first is saved: Job moves two places.
  await job.evaluate(async (dots: HTMLElement) => {
    const up = () =>
      [...document.querySelectorAll<HTMLElement>('.menu-items button')].find((b) => b.textContent === 'Move up')!;
    for (let i = 0; i < 2; i++) {
      dots.click();
      await null; // React draws what a press changed as soon as the press is over
      up().click();
      await null;
    }
  });
  await expect(page.locator('#setting-metrics .set-catname h3')).toHaveText([
    'Mind & learning',
    'Body & health',
    'Job',
    'Home',
    'Mood',
    'Other',
  ]);
});

test('the delete question under the dev server: it stays open, the focus is where it should be, Undo restores', async ({
  page,
}) => {
  test.slow();
  await openView(page, 'today');
  const water = card(page, 'Water');
  await water.getByLabel('Options for Water').click();
  await water.getByRole('button', { name: 'Delete…' }).click();
  await staysOpen(page);
  await expect(dialog(page).getByRole('heading', { name: 'Delete Water?' })).toBeFocused();
  await dialog(page).getByRole('textbox').focus();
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

test('a list under the dev server: the focus stays on the handle as its metric moves, and goes to the list once saved', async ({
  page,
}) => {
  test.slow();
  await openView(page, 'settings&screen=lists');
  await page.getByRole('button', { name: 'New list' }).click();
  const form = page.getByRole('dialog', { name: 'New list' });
  await expect(form.getByRole('textbox', { name: 'Name' })).toBeFocused();
  await page.keyboard.type('Morning');
  for (const name of ['Weight', 'Water', 'Sleep']) await form.getByRole('checkbox', { name, exact: true }).check();
  const handle = form.getByRole('slider', { name: 'Place of Sleep in the list' });
  await handle.focus();
  for (const place of ['2 of 3', '1 of 3', '1 of 3']) {
    await page.keyboard.press('ArrowUp');
    await expect(handle).toBeFocused();
    await expect(handle).toHaveAttribute('aria-valuetext', place);
  }
  await expect(form.locator('.listed [data-drag-row]')).toHaveText(['Sleep', 'Weight', 'Water']);
  await form.getByRole('textbox', { name: 'Name' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Options for the list Morning' })).toBeFocused();
});
