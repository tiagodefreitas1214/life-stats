// Lists in the real page, on the demo (step 5.9c): made in Settings, chosen on the Log by a chip that is still chosen
// after a reload; each category's count still counts every metric, and a line says what the list hides; with a list
// open, "Delete the whole day" says how many values are not on screen, and deletes them too; a list deleted at once
// comes back with Undo.
import type { Page } from '@playwright/test';
import { expect, openView, test } from './fixtures';

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click();
const chips = (page: Page) => page.getByRole('group', { name: 'Which metrics to show' });
const body = (page: Page) =>
  page.locator('#metrics section.cat').filter({ has: page.locator('.cathead', { hasText: 'Body & health' }) });

/** "Morning": Weight, Sleep and Water, made in Settings → Metrics → Lists. */
async function makeMorning(page: Page) {
  await openView(page, 'settings');
  await page.getByRole('button', { name: '+ New list' }).click();
  const form = page.getByRole('form', { name: 'New list' });
  await form.getByRole('textbox', { name: 'Name' }).fill('Morning');
  for (const name of ['Weight', 'Water', 'Sleep']) await form.getByRole('checkbox', { name, exact: true }).check();
  await form.getByRole('button', { name: 'Move Sleep up in the list' }).click();
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('#setting-lists')).toContainText('3 metrics: Weight, Sleep, Water');
}

test('a list filters the Log in its own order and is still chosen after a reload; the counts count every metric', async ({
  page,
}) => {
  await makeMorning(page);
  await tab(page, 'Log');
  await expect(chips(page).getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  const count = await body(page).locator('.catcount').textContent();
  await chips(page).getByRole('button', { name: 'Morning' }).click();
  await expect(page.locator('#metrics .metric .name')).toHaveText(['Weight', 'Sleep', 'Water']);
  await expect(body(page).locator('.catcount')).toHaveText(count!);
  await expect(page.locator('#list-hides')).toContainText(/^Morning hides \d+ still to answer/);

  await page.reload();
  await expect(chips(page).getByRole('button', { name: 'Morning' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#metrics .metric .name')).toHaveText(['Weight', 'Sleep', 'Water']);
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect(chips(page).getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#list-hides')).toHaveCount(0);
  await expect(body(page).locator('.metric')).not.toHaveCount(3);
});

test('with a list open, "Delete the whole day" says how many values are not on screen, and empties the day', async ({
  page,
}) => {
  await makeMorning(page);
  await tab(page, 'Log');
  await chips(page).getByRole('button', { name: 'Morning' }).click();
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.locator('#day-eyebrow')).toHaveText('Yesterday');
  let asked = '';
  page.once('dialog', (dialog) => {
    asked = dialog.message();
    void dialog.accept();
  });
  await page.getByRole('button', { name: 'Delete the whole day' }).click();
  await expect(page.getByRole('status')).toHaveText('Deleted');
  expect(asked).toMatch(/every metric included\? \d+ values are not on screen: Morning doesn’t show them\.$/);
  // Every metric's value went, not only Morning's: the whole day reads as empty with all of them shown.
  await chips(page).getByRole('button', { name: 'All' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.getByRole('status')).toHaveText('Not logged yet');
});

test('a list deleted at once leaves every metric as it was; Undo brings it back, on the Log too', async ({ page }) => {
  await makeMorning(page);
  await page.getByRole('button', { name: 'Delete the list Morning' }).click();
  await expect(page.locator('.noticebar')).toContainText('Deleted the list Morning. Its metrics stay as they are.');
  const undo = page.getByRole('button', { name: 'Undo: the list Morning as it was' });
  await expect(undo).toBeFocused();
  await tab(page, 'Log');
  await expect(chips(page)).toHaveCount(0);
  await expect(page.locator('#metrics').getByText('Weight', { exact: true })).toBeVisible();
  await undo.click();
  await expect(page.locator('.noticebar')).toContainText('The list Morning is back.');
  await expect(chips(page).getByRole('button', { name: 'Morning' })).toBeVisible();
});
