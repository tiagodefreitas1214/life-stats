// Months at a glance in the browser: a press on a cell opens its month in the main chart; its label is beside it, by
// mouse and with the keyboard; every number fits its cell, in the large text and in Spanish too; and on a phone the year
// moves inside its own box, from the month still running, under names that stay in place.
import type { Locator, Page } from '@playwright/test';
import { expect, openView, test, useSettings } from './fixtures';

const panel = (page: Page) => page.locator('.months-panel');
const cells = (page: Page) => panel(page).locator('button.mcell');
const row = (page: Page, name: string) => panel(page).locator('tr').filter({ hasText: name });
const boxOf = async (at: Locator) => (await at.boundingBox())!;
const running = (page: Page) => panel(page).locator('th[data-state="running"]');

/** The rows are drawn as they come near: all of them, once the page has been at its foot. */
async function allDrawn(page: Page) {
  await expect(panel(page)).toBeVisible();
  for (const tr of await panel(page).locator('tbody tr:not(.months-group)').all()) {
    await tr.scrollIntoViewIfNeeded();
    await expect(tr.locator('button.mcell').first()).toBeAttached();
  }
}

test('a press on a cell opens that month in the main chart, on its metric', async ({ page }) => {
  await openView(page, 'stats&range=week');
  await allDrawn(page);
  const first = row(page, 'Sleep quality').locator('button.mcell').first();
  const [, month] = (await first.getAttribute('aria-label'))!.match(/^Sleep quality, (\w+ \d{4}):/)!;
  await first.click();
  await expect(page.locator('#chart-panel')).toBeInViewport();
  await expect(page.getByRole('combobox').first().locator('option:checked')).toHaveText('Sleep quality');
  await expect(page.locator('.rangebar')).toContainText(month!);
});

test('the label is beside its cell, inside the panel, over none of what it is about', async ({ page }) => {
  test.slow(); // a cell of each end of every row
  await openView(page, 'stats');
  await allDrawn(page);
  const label = panel(page).locator('.card-label');
  for (const tr of await panel(page).locator('tbody tr:not(.months-group)').all()) {
    const all = tr.locator('button.mcell');
    for (const cell of [all.first(), all.last()]) {
      await cell.hover();
      await expect(label).toBeVisible();
      const [at, on, whole] = [await boxOf(label), await boxOf(cell), await boxOf(panel(page))];
      const where = (await cell.getAttribute('aria-label'))!;
      const apart =
        at.x + at.width <= on.x || at.x >= on.x + on.width || at.y + at.height <= on.y || at.y >= on.y + on.height;
      expect(apart, where).toBe(true);
      expect(at.x, where).toBeGreaterThanOrEqual(whole.x);
      expect(at.x + at.width, where).toBeLessThanOrEqual(whole.x + whole.width);
      expect(at.y + at.height, where).toBeLessThanOrEqual(whole.y + whole.height);
    }
  }
  await page.getByRole('heading', { name: 'Stats', exact: true }).hover();
  await expect(label).toHaveCount(0);
});

test('the label goes as soon as the mouse is off its cell, in the gap between two of them', async ({ page }) => {
  await openView(page, 'stats');
  await allDrawn(page);
  const label = panel(page).locator('.card-label');
  const all = row(page, 'Water').locator('button.mcell');
  await all.nth(0).hover();
  await expect(label).toBeVisible();
  const [one, next] = [await boxOf(all.nth(0)), await boxOf(all.nth(1))];
  expect(next.x).toBeGreaterThan(one.x + one.width);
  await page.mouse.move((one.x + one.width + next.x) / 2, one.y + one.height / 2);
  await expect(label).toHaveCount(0);
  await all.nth(1).hover();
  await expect(label).toBeVisible();
});

test('with the keyboard a cell says its label, and Enter opens it', async ({ page }) => {
  await openView(page, 'stats&range=week');
  await allDrawn(page);
  const all = row(page, 'Water').locator('button.mcell');
  await all.nth(0).focus();
  await page.keyboard.press('Tab');
  await expect(all.nth(1)).toBeFocused();
  await expect(panel(page).locator('.card-label')).toContainText('Water');
  await page.keyboard.press('Enter');
  await expect(page.locator('#chart-panel')).toBeInViewport();
  await expect(panel(page).locator('.card-label')).toHaveCount(0);
});

/** The numbers cut by their cell, and whether the page goes sideways. */
const cut = (page: Page) =>
  page.evaluate(() => {
    const tight = [...document.querySelectorAll<HTMLElement>('.months-panel .mcell-n')].filter(
      (n) => n.scrollWidth > n.clientWidth || n.scrollHeight > n.parentElement!.clientHeight,
    );
    const sideways = document.documentElement.scrollWidth > innerWidth;
    return [...tight.map((n) => n.textContent), ...(sideways ? ['sideways'] : [])];
  });

/** What the demo has no goal for: a goal from Monday to Friday asks for up to 23 days of a month. */
const longest = (page: Page) =>
  page.evaluate(() => {
    for (const tr of document.querySelectorAll<HTMLElement>('.months-year tr[data-letters="long"]')) {
      tr.style.setProperty('--letters', '8');
      for (const n of tr.querySelectorAll('.mcell-n')) n.textContent = '18 de 23';
    }
  });

for (const text of ['normal', 'large']) {
  test(`every number fits its cell at any width, ${text} text, in Spanish`, async ({ page }) => {
    test.slow(); // six widths
    await useSettings(page, { language: 'es', textSize: text });
    for (const width of [1280, 1180, 1010, 768, 390, 360]) {
      await page.setViewportSize({ width, height: 900 });
      await openView(page, 'stats');
      await allDrawn(page);
      expect([width, await cut(page)]).toEqual([width, []]);
      await longest(page);
      expect([width, await cut(page)]).toEqual([width, []]);
    }
  });
}

for (const width of [390, 360]) {
  test(`on a phone of ${width} px it opens on the month still running, and the names stay`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openView(page, 'stats');
    await allDrawn(page);
    const box = panel(page).locator('#months');
    const [whole, now] = [await boxOf(box), await boxOf(running(page))];
    expect(now.x + now.width).toBeLessThanOrEqual(whole.x + whole.width + 1);
    // Set weekdays say done out of asked, shorter here than with room, where it is "6 of 13".
    await expect(row(page, 'Journal entry').locator('.mcell-n').last()).toHaveText(/^\d+\/\d+$/);
    await expect(row(page, 'Changed the sheets').locator('.mcell-n').last()).toHaveText(/^\d+ times?$/);
    const name = row(page, 'Sleep quality').locator('.months-name');
    const before = await boxOf(name);
    expect(before.x + before.width).toBeLessThan(now.x);
    // January is the other end of it.
    await box.evaluate((el) => el.scrollTo({ left: 0 }));
    const january = await boxOf(panel(page).locator('thead th').nth(1));
    expect(january.x).toBeGreaterThan(before.x + before.width);
    expect(january.x + january.width).toBeLessThan(whole.x + whole.width);
    expect((await boxOf(name)).x).toBeCloseTo(before.x, 0);
    // What is under a finger is large enough.
    await box.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
    for (const cell of [cells(page).first(), row(page, 'Stress').locator('button.mcell').last()]) {
      const size = await boxOf(cell);
      expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
    }
  });
}
