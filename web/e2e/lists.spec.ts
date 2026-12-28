// Lists in the real page, on the demo (step 5.9c): made in Settings, chosen on the Log by a chip that is still chosen
// after a reload; each category's count still counts every metric, and a line says what the list hides; with a list
// open, "Delete the whole day" says how many values are not on screen, and deletes them too; a list deleted at once
// comes back with Undo.
import type { Page } from '@playwright/test';
import { answer, dayMenu, expect, finger, openTab as tab, openView, pick, settled, test } from './fixtures';

const chips = (page: Page) => page.getByRole('group', { name: 'Which metrics to show' });
const body = (page: Page) =>
  page.locator('#metrics section.cat').filter({ has: page.locator('.cathead', { hasText: 'Body & health' }) });

/** "Morning": Weight, Sleep and Water, made in Settings → Lists. */
async function makeMorning(page: Page) {
  await openView(page, 'settings&screen=lists');
  await page.getByRole('button', { name: 'New list' }).click();
  const form = page.getByRole('dialog', { name: 'New list' });
  await form.getByRole('textbox', { name: 'Name' }).fill('Morning');
  for (const name of ['Weight', 'Water', 'Sleep']) await form.getByRole('checkbox', { name, exact: true }).check();
  await form.getByRole('slider', { name: 'Place of Sleep in the list' }).press('ArrowUp');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('#setting-lists')).toContainText('Weight, Sleep and Water');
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
  await (await dayMenu(page)).getByRole('button', { name: 'Delete the whole day' }).click();
  const asked = await answer(page, 'Delete');
  await expect(page.getByRole('status')).toHaveText('Deleted');
  expect(asked).toMatch(/in every metric\. \d+ values are not on screen: Morning doesn’t show them\./);
  // Every metric's value went, not only Morning's: the whole day reads as empty with all of them shown.
  await chips(page).getByRole('button', { name: 'All' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.getByRole('status')).toHaveText('Not logged yet');
});

test('a list deleted at once leaves every metric as it was; Undo brings it back, on the Log too', async ({ page }) => {
  await makeMorning(page);
  await pick(page, 'Options for the list Morning', 'Delete');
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

/** The chosen metrics of the list that is open, in their order. */
const chosen = (page: Page) => page.getByRole('dialog').locator('.listed [data-drag-row]');

test('in its sheet a chosen metric is dragged by the mouse; Esc puts it back and the sheet stays open', async ({
  page,
}) => {
  await makeMorning(page);
  await pick(page, 'Options for the list Morning', 'Edit');
  await expect(chosen(page)).toHaveText(['Weight', 'Sleep', 'Water']);
  const at = async (i: number) => (await chosen(page).nth(i).boundingBox())!;
  const hold = async () => {
    await settled(page); // put back by Esc, the row goes to its place
    const handle = (await chosen(page).nth(2).locator('[data-drag-handle]').boundingBox())!;
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(handle.x, (await at(0)).y + 4, { steps: 8 });
    await expect(chosen(page).nth(2)).toHaveClass(/is-dragging/);
    await expect(chosen(page).nth(0)).toHaveClass(/drop-before/);
  };
  await hold();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(chosen(page)).toHaveText(['Weight', 'Sleep', 'Water']);
  await hold();
  await page.mouse.up();
  await expect(chosen(page)).toHaveText(['Water', 'Weight', 'Sleep']);
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('#setting-lists')).toContainText('Water, Weight and Sleep');
});

test.describe('by touch, at 390 px', () => {
  test.use({ viewport: { width: 390, height: 600 }, hasTouch: true });

  test('held at the top edge of the sheet a metric scrolls it, and dropped there goes first', async ({ page }) => {
    await openView(page, 'settings&screen=lists');
    await page.getByRole('button', { name: 'New list' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('textbox', { name: 'Name' }).fill('Everything');
    const boxes = sheet.getByRole('checkbox');
    const count = await boxes.count();
    expect(count).toBeGreaterThan(20);
    // Each one ticked goes after the chosen ones, so the next to tick is always the one after them.
    for (let i = 0; i < count; i++) await boxes.nth(i).check();
    const names = await chosen(page).allTextContents();
    const last = chosen(page).last();
    await last.scrollIntoViewIfNeeded();
    const body = sheet.locator('.sheet-body');
    const scrolled = () => body.evaluate((el) => el.scrollTop);
    expect(await scrolled()).toBeGreaterThan(300);
    const handle = (await last.locator('[data-drag-handle]').boundingBox())!;
    const x = handle.x + handle.width / 2;
    const top = (await body.boundingBox())!.y;
    const touch = await finger(page);
    await touch.to('touchStart', x, handle.y + handle.height / 2);
    await touch.to('touchMove', x, handle.y - 20);
    await expect(last).toHaveClass(/is-dragging/);
    await touch.to('touchMove', x, top + 8);
    await expect.poll(scrolled, { timeout: 15_000 }).toBe(0);
    await touch.lift();
    await expect(chosen(page)).toHaveText([names.at(-1)!, ...names.slice(0, -1)]);
  });
});
