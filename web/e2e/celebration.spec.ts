// The celebration of a year goal just reached (docs/specs/design/goals.md, "A reached goal"), in a real browser: it comes once the
// presses on "+1" stop and none falls on it, wherever the user is by then; every way of closing it works from its first frame; and
// one that was met as its term ended comes the first time it is opened from the Log, and only then.
import type { Page } from '@playwright/test';
import { daysAgo, expect, openTab, openView, settled, test } from './fixtures';

const party = (page: Page, name: string) => page.getByRole('dialog', { name: 'Goal reached: ' + name, exact: true });
const card = (page: Page, name: string) =>
  page.locator('article.goal').filter({ has: page.getByRole('heading', { name, exact: true }) });
const BOOKS = 'Read 24 books'; // 11 of them read, in the demo
const plus = (page: Page) => card(page, BOOKS).getByRole('button', { name: 'Add 1: ' + BOOKS });
const total = (page: Page) => card(page, BOOKS).locator('.goal-number b');
const confetti = (page: Page) => page.locator('.confetti > i');

for (const width of [1280, 390])
  test(`at ${width} px, quick presses all count, and it comes once they stop`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openView(page, 'timeline&side=goals');
    await plus(page).scrollIntoViewIfNeeded();
    await page.evaluate(() => {
      const times = ((window as unknown as { times: number[] }).times = [] as number[]);
      document.addEventListener('click', () => times.push(performance.now()), true);
      new MutationObserver((_, seen) => {
        if (!document.querySelector('.party')) return;
        times.push(-performance.now());
        seen.disconnect();
      }).observe(document.body, { childList: true, subtree: true });
    });
    for (let i = 0; i < 16; i++) await plus(page).click({ delay: 20 });
    const sheet = party(page, BOOKS);
    await expect(sheet).toBeVisible();
    const times = await page.evaluate(() => (window as unknown as { times: number[] }).times);
    expect(times.filter((t) => t > 0)).toHaveLength(16);
    expect(-times.at(-1)! - times.at(-2)!, 'after the last press').toBeGreaterThanOrEqual(400);
    await expect(total(page)).toHaveText('27');
    await expect(sheet).toContainText('27 books in ');
    await expect(sheet).toContainText('It is on your Timeline, today');
    await expect(sheet.getByRole('button', { name: 'Great!' })).toBeFocused();

    // A press beside it, on “+1” or on anything, only closes it, and the focus is back where it was.
    await page.mouse.click(8, 8);
    await expect(sheet).toHaveCount(0);
    await expect(total(page)).toHaveText('27');
    await expect(plus(page)).toBeFocused();
    // The message waited behind it. Reached again, it isn't celebrated twice.
    await page.locator('.noticebar').getByRole('button', { name: /^Undo/ }).click();
    await expect(total(page)).toHaveText('26');
    await plus(page).click();
    await expect(total(page)).toHaveText('27');
    await page.waitForTimeout(700);
    await expect(sheet).toHaveCount(0);
  });

test('Esc and Back close it from its first frame, with the confetti still falling', async ({ page }) => {
  await openView(page, 'stats');
  await page.goto('/#timeline&side=goals');
  const lights = card(page, 'See the northern lights');
  await lights.locator('.goal-foot [aria-expanded="false"]').click();
  // Pressed the moment it is there.
  await page.evaluate(() => {
    new MutationObserver((_, seen) => {
      const sheet = document.querySelector('dialog[open]:has(.party)');
      if (!sheet) return;
      seen.disconnect();
      (window as unknown as { pieces: number }).pieces = sheet.querySelectorAll('.confetti > i').length;
      history.back();
    }).observe(document.body, { childList: true, subtree: true });
  });
  await lights.locator('.goal-box').getByText('I did it!', { exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { pieces?: number }).pieces)).toBe(70);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/#timeline&side=goals$/);
  await expect(lights.locator('.goal-number')).toHaveText('Done!');

  const books = plus(page);
  for (let i = 0; i < 13; i++) await books.click();
  await expect(party(page, BOOKS)).toBeVisible();
  await expect(confetti(page)).toHaveCount(70);
  await page.keyboard.press('Escape');
  await expect(party(page, BOOKS)).toHaveCount(0);
  await expect(books).toBeFocused();
});

test('gone to another section before it comes, it opens there; “See” goes to its event', async ({ page }) => {
  await openView(page, 'timeline&side=goals');
  for (let i = 0; i < 13; i++) await plus(page).click();
  await openTab(page, 'Stats');
  await expect(party(page, BOOKS)).toBeVisible();
  await expect(page.locator('#view-stats')).toBeVisible();
  // The confetti goes from the page once it fell, and the sheet stays.
  await expect(confetti(page)).toHaveCount(0);
  await party(page, BOOKS).getByRole('button', { name: 'See it on the Timeline' }).click();
  const event = page.locator('article.event', { hasText: BOOKS });
  await expect(event).toBeInViewport();
  await expect(event.getByRole('button', { name: /^Options for/ })).toBeFocused();
});

test('in the goal, open, its sheet closes first, and Back leaves Timeline as it did', async ({ page }) => {
  await openView(page, 'stats');
  await page.goto('/#timeline&side=goals');
  await page.getByRole('button', { name: BOOKS, exact: true }).click();
  const add = page.locator('dialog.sheet[open]').getByRole('button', { name: 'Add 1: ' + BOOKS });
  for (let i = 0; i < 13; i++) await add.click();
  await expect(party(page, BOOKS)).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(page).toHaveURL(/#timeline&side=goals$/);
  await page.goBack();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(card(page, BOOKS)).toBeInViewport();
  await page.goBack();
  await expect(page.locator('#view-stats')).toBeVisible();
});

test('met as its term ended, it comes as it is opened from the Log for the first time, and only then', async ({
  page,
}) => {
  const COURSE = 'Finish the language course with 8';
  await openView(page, 'today');
  await page.clock.setFixedTime(new Date(daysAgo(-110) + 'T10:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  const head = page.locator('#fill-head');
  await expect(head).toContainText(/and \d+ goals$/);
  const goals = Number((await head.textContent())!.match(/(\d+) goals/)![1]);
  // Never by itself: not with the new day, nor with the list of them open.
  await head.click();
  const waiting = page.locator('.fill-goal', { hasText: COURSE });
  await expect(waiting).toContainText('The time is up. See how it ended');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await waiting.click();
  await expect(party(page, COURSE)).toContainText(/on average in \d+ months/);
  await page.goBack();
  await expect(party(page, COURSE)).toHaveCount(0);
  const line = page.locator('.goal-row', { hasText: COURSE });
  await expect(line).toBeFocused();
  await expect(line).toBeInViewport();
  await line.getByRole('button', { name: COURSE, exact: true }).click();
  await settled(page);
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(page.getByRole('dialog', { name: COURSE })).toBeVisible();
  await page.goBack();
  await page.goBack();
  await expect(head).toContainText(`${goals - 1} goal`);
});

test.describe('with “reduce motion” on', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('there is the sheet, and no confetti', async ({ page }) => {
    await openView(page, 'timeline&side=goals');
    for (let i = 0; i < 13; i++) await plus(page).click();
    await expect(party(page, BOOKS)).toBeVisible();
    await expect(confetti(page)).toHaveCount(0);
    await party(page, BOOKS).getByRole('button', { name: 'Great!' }).click();
    await expect(party(page, BOOKS)).toHaveCount(0);
  });
});
