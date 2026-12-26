// By weekday on the page (step S2.10): its range is its own; a bar is pressed by mouse and by keyboard, with a label that
// is never over it; and every metric's numbers fit over their bars on the narrowest phone, in both ways to show them.
import type { Locator, Page } from '@playwright/test';
import { expect, openView, range, test, useSettings } from './fixtures';

const panel = (page: Page) => page.locator('#weekday-panel');
const bar = (page: Page, day: string) => panel(page).getByRole('button', { name: new RegExp('^' + day) });
const heading = (page: Page, name: string) => panel(page).getByRole('heading', { name, exact: true });
const boxOf = async (of: Locator) => (await of.boundingBox())!;

test('its range is its own, whatever is picked above, and all the days at first', async ({ page }) => {
  await openView(page, 'stats');
  const sure = panel(page).locator('#weekday-sure');
  const before = await sure.textContent();
  await range(page, 'Week').check();
  await expect(sure).toHaveText(before!);
  const own = page.getByRole('radiogroup', { name: 'Range for your patterns' });
  await expect(own.getByRole('radio', { name: 'All' })).toBeChecked();
  await own.getByRole('radio', { name: '3 months' }).check();
  await expect(sure).not.toHaveText(before!);
  await expect(range(page, 'Week')).toBeChecked();
});

test('a bar opens its weekday by mouse and by keyboard, and its label is beside it, inside the panel', async ({
  page,
}) => {
  await openView(page, 'stats');
  await bar(page, 'Tuesdays').click();
  await expect(heading(page, 'Your Tuesdays')).toBeVisible();
  await expect(panel(page).locator('#weekday-day')).toHaveText(/^Tuesdays: \d+ of \d+ days, \d+%\.$/);
  await page.keyboard.press('Tab');
  await expect(bar(page, 'Wednesdays')).toBeFocused();
  const label = panel(page).locator('.card-label');
  await expect(label).toContainText('Wednesdays');
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Your Wednesdays')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Your clearest weekday habits')).toBeVisible();
  for (const day of ['Mondays', 'Thursdays', 'Sundays']) {
    await bar(page, day).hover();
    await expect(label).toContainText(day);
    const [whole, said, mark] = [
      await boxOf(panel(page)),
      await boxOf(label),
      await boxOf(bar(page, day).locator('.wd-bar')),
    ];
    expect(said.x).toBeGreaterThanOrEqual(whole.x);
    expect(said.x + said.width).toBeLessThanOrEqual(whole.x + whole.width);
    const apart = said.x >= mark.x + mark.width || said.x + said.width <= mark.x || said.y >= mark.y + mark.height || said.y + said.height <= mark.y; // prettier-ignore
    expect([day, apart]).toEqual([day, true]);
  }
  // Off its bar, in the gap before the next, the label goes.
  await bar(page, 'Mondays').hover();
  await expect(label).toContainText('Mondays');
  const [one, next] = [await boxOf(bar(page, 'Mondays')), await boxOf(bar(page, 'Tuesdays'))];
  expect(next.x).toBeGreaterThan(one.x + one.width);
  await page.mouse.move((one.x + one.width + next.x) / 2, one.y + one.height / 2);
  await expect(label).toHaveCount(0);
});

test('every metric’s numbers fit over their bars at 360 px, in large text and in Spanish', async ({ page }) => {
  test.slow(); // every metric, twice
  await page.setViewportSize({ width: 360, height: 800 });
  await useSettings(page, { language: 'es', textSize: 'large' });
  await openView(page, 'stats');
  const metrics = panel(page).locator('#weekday-metric');
  await expect(metrics).toBeVisible(); // worked out once the top of the page shows
  const count = await metrics.locator('option').count();
  expect(count).toBeGreaterThan(20);
  for (const show of [0, 1]) {
    await panel(page).locator('.segment input').nth(show).check();
    for (let i = 0; i < count; i++) {
      await metrics.selectOption({ index: i });
      const wrong = await panel(page).evaluate((el) => {
        const boxes = [...el.querySelectorAll('.wd-v > span')].map((v) => v.getBoundingClientRect());
        const over = boxes.some((b, k) => k > 0 && b.left < boxes[k - 1]!.right);
        const inside = el.getBoundingClientRect();
        const out = boxes.some((b) => b.left < inside.left || b.right > inside.right);
        const sideways = document.documentElement.scrollWidth > innerWidth;
        return [over && 'over each other', out && 'out of the panel', sideways && 'sideways'].filter(Boolean);
      });
      expect([show, i, wrong]).toEqual([show, i, []]);
    }
  }
});
