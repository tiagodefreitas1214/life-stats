// Habit chaining in the real page, on the demo (step 5.12): "Comes after" on screen 4, under More, then on the Log
// "Next: Water" on Coffee's card once Coffee has a +1, which puts the focus on Water's control when pressed, and goes
// once Water is answered. With the keyboard, at 390 px with nothing sideways. A circle is said at the field.
import type { Page } from '@playwright/test';
import { expect, openView, test } from './fixtures';

const card = (page: Page, name: string) =>
  page.locator('.metric').filter({ has: page.locator('.name', { hasText: new RegExp(`^${name}$`) }) });
const dialog = (page: Page) => page.getByRole('dialog');

/** Open `name`'s editor from its card, set what it comes after under More, and save. */
async function comesAfter(page: Page, name: string, cue: string) {
  const c = card(page, name);
  await c.getByLabel(`Options for ${name}`).click();
  await c.getByRole('button', { name: 'Edit', exact: true }).click();
  const d = dialog(page);
  await expect(d.getByRole('heading', { name: 'Preview and save' })).toBeVisible();
  await d.locator('summary', { hasText: 'More' }).click();
  await d.getByRole('combobox', { name: 'Comes after' }).selectOption({ label: cue });
  await expect(d.getByRole('region', { name: 'What changes' })).toContainText('Comes after: none → ' + cue);
}

/** A day 20 days ago on the Log, with nothing logged on it. */
async function emptyDay(page: Page) {
  const day = new Date(Date.now() - 20 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('Pick a day').fill(day);
  await expect(page.locator('#day-eyebrow')).toHaveText(/days ago$/);
  const del = page.getByRole('button', { name: 'Delete this day' });
  if (await del.isVisible()) {
    page.once('dialog', (dialog) => void dialog.accept());
    await del.click();
    await expect(page.getByRole('status')).toHaveText('Deleted');
  }
}

test('Water after Coffee: once Coffee has a +1, "Next: Water" takes the focus to Water; it goes once answered', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openView(page, 'today');
  await comesAfter(page, 'Water', 'Coffee');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog(page)).toBeHidden();

  await emptyDay(page);
  const coffee = card(page, 'Coffee');
  const next = coffee.getByRole('button', { name: 'Next: Water' });
  await expect(next).toHaveCount(0);
  await coffee.getByRole('button', { name: 'Add 1: Coffee' }).click();
  await expect(next).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await next.focus();
  await page.keyboard.press('Enter');
  const water = card(page, 'Water');
  // Its row opens, ready to answer.
  await expect(water).toHaveClass(/is-open/);
  await expect.poll(() => water.evaluate((n) => n.contains(document.activeElement))).toBe(true);
  await water.getByRole('textbox').fill('2');
  await expect(next).toHaveCount(0);
});

test('a circle is said at the field and Save waits', async ({ page }) => {
  await openView(page, 'today');
  await comesAfter(page, 'Water', 'Coffee');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog(page)).toBeHidden();
  const c = card(page, 'Coffee');
  await c.getByLabel('Options for Coffee').click();
  await c.getByRole('button', { name: 'Edit', exact: true }).click();
  const d = dialog(page);
  await d.locator('summary', { hasText: 'More' }).click();
  await d.getByRole('combobox', { name: 'Comes after' }).selectOption({ label: 'Water' });
  await expect(
    d.getByText('Water already comes after Coffee, so Coffee can’t come after Water.').first(),
  ).toBeVisible();
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(d).toBeVisible();
});
