// What goes around the rows of the Log (design.md, "The Log"), on the demo in a real browser: the streak and its rule, a
// category that folds, one column or two, the calendar with the keyboard, and nothing sideways at 360 px. The days to
// fill in are in skip.spec.ts, the lists in lists.spec.ts.
import type { Page } from '@playwright/test';
import { categoryMenu, choose, dayMenu, daysAgo, expect, openRow, openView, pickDay, row, test } from './fixtures';

const streak = (page: Page) => page.locator('.streak h2');
/** How long it says it is: "1 day in a row", or no number at all while it is 0. The demo's depends on today's date. */
const inARow = async (page: Page) => Number(/^\d+/.exec((await streak(page).textContent()) ?? '')?.[0] ?? 0);
const saved = (page: Page) => page.getByRole('status').filter({ hasText: 'Saved for' });
const addCoffee = (page: Page) => page.getByRole('button', { name: 'Add 1: Coffee' }).click();
const category = (page: Page, name: string) =>
  page.locator('#metrics section.cat').filter({ has: page.getByRole('heading', { name }) });

test('the streak: today’s first answer adds a day; filling in a past day never does, after a reload too', async ({
  page,
}) => {
  await openView(page, 'today');
  const before = await inARow(page);
  const today = page.locator('.streak-week [aria-current]');
  await expect(today).toHaveAttribute('data-day', 'none');

  // A day this streak doesn't have: filled in now, it repairs nothing.
  await pickDay(page, daysAgo(before + 1));
  await expect(streak(page)).toHaveCount(0);
  await addCoffee(page);
  await expect(saved(page)).toBeVisible();
  await page.getByRole('button', { name: 'Back to today' }).click();
  await expect.poll(() => inARow(page)).toBe(before);

  await addCoffee(page);
  await expect.poll(() => inARow(page)).toBe(before + 1);
  await expect(today).toHaveAttribute('data-day', 'logged');
  await page.reload();
  await expect.poll(() => inARow(page)).toBe(before + 1);
});

test('a category folds once its last answer is stored with Done; a press opens it, and folding is never stored', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openView(page, 'today');
  const mind = category(page, 'Mind & learning');
  // Two wait: the screen time, and the journal, a yes or no that stays blank until one of its words is pressed.
  await expect(mind.locator('.catcount')).toHaveText('0 of 2');
  await row(page, 'Journal entry')
    .getByRole('button', { name: /^Not today/ })
    .click();
  await expect(mind.locator('.catcount')).toHaveText('1 of 2');
  const screen = await openRow(page, 'Phone screen time');
  await screen.getByRole('textbox').fill('2');
  await expect(mind.locator('.catcount')).toHaveText('1 of 2'); // only shown
  await expect(mind.locator('.metric')).toHaveCount(4);
  await screen.getByRole('textbox').press('Enter');
  await expect(saved(page)).toBeVisible();
  await expect(mind.locator('.metric')).toHaveCount(0);
  const line = mind.getByRole('button', { name: 'Mind & learning: 2 of 2 answered' });
  await expect(line).toBeFocused();

  // The whole line opens it, its name too.
  await mind.click({ position: { x: 60, y: 24 } });
  await expect(row(page, 'Phone screen time')).toBeVisible();
  await expect(line).toHaveAttribute('aria-expanded', 'true');
  // By hand, one with answers left.
  const home = category(page, 'Home');
  await home.locator('.catfold').click();
  await expect(home.locator('.metric')).toHaveCount(0);
  // Folded or not is never stored: a reload has Home open again, and Mind, finished, folded.
  await page.reload();
  await expect(home.locator('.metric')).toHaveCount(2);
  await expect(mind.locator('.metric')).toHaveCount(0);
});

test('one column on a phone, two even ones on a laptop, where the saving is said in the bar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openView(page, 'today');
  await expect(page.locator('.cats-column')).toHaveCount(2);
  const places = () =>
    page.locator('#metrics section.cat').evaluateAll((all) => all.map((s) => Math.round(s.getBoundingClientRect().x)));
  expect(new Set(await places()).size).toBe(2);
  const before = await places();
  await expect(page.locator('.topbar #savestate')).toBeVisible();
  await expect(page.locator('.weekcard')).toBeVisible();
  // Folding one leaves each category in its column.
  await category(page, 'Body & health').locator('.catfold').click();
  expect(await places()).toEqual(before);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.cats-column')).toHaveCount(1);
  expect(new Set(await places()).size).toBe(1);
  await expect(page.locator('.weekcard')).toHaveCount(0);
  await expect(page.locator('.logfoot #savestate')).toHaveCount(1);
});

test('on a phone of 360 px the menus of the day and of a category open inside the window', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openView(page, 'today');
  for (const open of [() => dayMenu(page), () => categoryMenu(page, 'Mood')]) {
    const box = (await (await open()).locator('.menu-items').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  }
});

test('the calendar with the keyboard: it opens on the day that is open, the arrows move it, and Enter opens that one', async ({
  page,
}) => {
  await openView(page, 'today');
  const picker = page.getByRole('button', { name: 'Pick a day' });
  await page.getByRole('button', { name: 'Previous day' }).focus();
  await page.keyboard.press('Tab'); // the next day is off today, so the calendar comes after the previous one
  await expect(picker).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.cal-day[aria-current="date"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.calendar')).toHaveCount(0);
  await expect(picker).toBeFocused();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(page.locator('#day-eyebrow')).toHaveText('3 days ago');
  await expect(picker).toBeFocused();
});

for (const [language, choice] of [
  ['en', 'English'],
  ['es', 'Español'],
])
  test(`at 360 px, with the days to fill in open, nothing goes sideways: ${language}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await openView(page, 'settings');
    await choose(page, 'Language', choice!);
    await openView(page, 'today');
    await page.locator('#fill-head').click();
    await expect(page.locator('.fill-day').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
