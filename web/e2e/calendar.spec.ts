// The app's own calendar in a real browser (step S3b.4): beside its button and whole inside any window, over a dialog
// too; from the bottom edge on a phone, its arrows staying under the finger; and closed in every way without a press
// lost. Its rules, its keys and the typed dates have their own tests beside the parts.
import type { Page } from '@playwright/test';
import { daysAgo, expect, openView, pickDay, row, test } from './fixtures';

const calendar = (page: Page) => page.locator('.calendar');
const opener = (page: Page) => page.getByRole('button', { name: 'Pick a day' });
const shown = (page: Page) => page.locator('.cal-title');
const eyebrow = (page: Page) => page.locator('#day-eyebrow');

/** The calendar with what holds it, inside the window. */
async function whole(page: Page, holder: string) {
  const box = (await page
    .locator(holder)
    .filter({ has: calendar(page) })
    .last()
    .boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(box.y + box.height).toBeLessThanOrEqual(height);
  return box;
}

for (const [width, height] of [
  [1280, 800],
  [720, 520],
] as const)
  test(`at ${width} × ${height}: beside its button, inside the window, on the longest month too`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openView(page, 'today');
    const button = (await opener(page).boundingBox())!;
    await opener(page).click();
    await page.waitForTimeout(350); // it grows into its place
    const box = await whole(page, '.popup');
    // Under it where all of it fits there, and at its side in a low window: never over it.
    if (height > 700) {
      expect(box.y).toBeGreaterThanOrEqual(button.y + button.height);
      expect(box.x).toBeLessThanOrEqual(button.x + button.width);
      expect(box.x + box.width).toBeGreaterThanOrEqual(button.x);
    } else expect(box.x + box.width).toBeLessThanOrEqual(button.x);
    // The arrows and the title stay where they are from month to month, and it is still inside with six weeks.
    const arrow = page.getByRole('button', { name: 'Previous month' });
    const at = await arrow.boundingBox();
    let most = 0;
    for (let i = 0; i < 14; i++) {
      await arrow.click();
      expect(await arrow.boundingBox()).toEqual(at);
      most = Math.max(most, await calendar(page).locator('tbody tr').count());
      await whole(page, '.popup');
    }
    expect(most).toBe(6);
  });

test('a press outside closes it and does what it was for; Escape gives the focus back', async ({ page }) => {
  await openView(page, 'today');
  await opener(page).click();
  await expect(calendar(page).locator('[aria-current="date"]')).toBeFocused();
  // Its button again.
  await opener(page).click();
  await expect(calendar(page)).toHaveCount(0);
  await opener(page).click();
  await page.keyboard.press('Escape');
  await expect(calendar(page)).toHaveCount(0);
  await expect(opener(page)).toBeFocused();
  await opener(page).click();
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(calendar(page)).toHaveCount(0);
  await expect(eyebrow(page)).toHaveText('Yesterday');
  // With Tab it closes as the focus leaves it.
  await opener(page).click();
  await calendar(page).getByRole('button', { name: 'Today' }).focus();
  await page.keyboard.press('Tab');
  await expect(calendar(page)).toHaveCount(0);
});

test('a day of another year by its months; and the dots go as a day is skipped', async ({ page }) => {
  await openView(page, 'today');
  await pickDay(page, daysAgo(400));
  await expect(eyebrow(page)).toHaveText('400 days ago');
  await opener(page).click();
  await calendar(page).getByRole('button', { name: 'Today' }).click();
  await expect(eyebrow(page)).toHaveText('Today');
  await opener(page).click();
  const dots = calendar(page).locator('.has-dot');
  while (!(await dots.count())) await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(calendar(page)).toContainText('Something still to fill in');
  const [month, count] = [await shown(page).textContent(), await dots.count()];
  const day = await dots.first().getAttribute('data-day');
  await dots.first().click();
  await page.getByRole('button', { name: 'Skip this day' }).click();
  await opener(page).click();
  await expect(shown(page)).toHaveText(month!);
  await expect(calendar(page).locator(`[data-day="${day}"]`)).not.toHaveClass(/has-dot/);
  await expect(dots).toHaveCount(count - 1);
});

test('over a dialog in a small window: Escape closes only the calendar, and the day is typed or picked', async ({
  page,
}) => {
  await page.setViewportSize({ width: 720, height: 520 });
  await openView(page, 'today');
  await row(page, 'Water').getByLabel('Options for Water').first().click();
  await row(page, 'Water').getByRole('button', { name: 'Pause…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Pause Water' });
  const until = dialog.getByRole('textbox', { name: 'Until' });
  const aWeek = await until.inputValue();
  const button = dialog.getByRole('button', { name: 'Open the calendar' }).last();
  await button.click();
  await page.waitForTimeout(350);
  await whole(page, '.popup');
  await page.keyboard.press('Escape');
  await expect(calendar(page)).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(button).toBeFocused();
  await button.click();
  await page.keyboard.press('PageDown');
  await page.keyboard.press('Enter');
  await expect(calendar(page)).toHaveCount(0);
  await expect(until).not.toHaveValue(aWeek);
  await expect(dialog.getByRole('button', { name: 'A week' })).toHaveAttribute('aria-pressed', 'false');
  // Typed and not a date: it says so, and nothing can be paused with it.
  await until.fill('soon');
  await until.press('Tab');
  await expect(dialog).toContainText('That isn’t a date yet.');
  await expect(dialog.getByRole('button', { name: 'Pause', exact: true })).toBeDisabled();
  await until.fill('tomorrow');
  await until.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(row(page, 'Water')).toContainText('Paused until');
});

test.describe('on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('from the bottom edge, its arrows under the finger in every month, and closed by a tap outside', async ({
    page,
  }) => {
    await openView(page, 'today');
    await opener(page).tap();
    await page.waitForTimeout(400);
    const box = await whole(page, 'dialog.sheet');
    expect(box.y + box.height).toBe(844);
    expect(box.width).toBe(390);
    const arrow = page.getByRole('button', { name: 'Previous month' });
    // By its middle: under a finger it shrinks a little, as every button.
    const place = async () => {
      const { x, y, width, height: high } = (await arrow.boundingBox())!;
      return [x + width / 2, y + high / 2].map(Math.round);
    };
    const at = await place();
    for (let i = 0; i < 13; i++) {
      await arrow.tap();
      expect(await place()).toEqual(at);
    }
    await page.touchscreen.tap(195, 60);
    await expect(calendar(page)).toHaveCount(0);
    await expect(eyebrow(page)).toHaveText('Today');
    await opener(page).tap();
    await calendar(page).locator('.cal-day:enabled').first().tap();
    await expect(calendar(page)).toHaveCount(0);
    await expect(eyebrow(page)).not.toHaveText('Tomorrow');
  });
});
