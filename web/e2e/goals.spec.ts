// The year goals, the second side of Timeline (docs/specs/design/goals.md): the switch and the address, how many columns
// of cards there are at each width, the groups after them, and the tags and the search.
import type { Page } from '@playwright/test';
import { expect, loaded, openTab, openView, test } from './fixtures';

const side = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const card = (page: Page, name: string) =>
  page.locator('article.goal').filter({ has: page.getByRole('heading', { name, exact: true }) });

test('the switch goes to the goals, the address keeps the side, and Back leaves Timeline as it did', async ({
  page,
}) => {
  await openTab(page, 'Timeline');
  await expect(side(page, 'Events')).toBeChecked();
  await side(page, 'Goals').check();
  await expect(card(page, 'Read 24 books')).toBeVisible();
  await expect(page).toHaveURL(/#timeline&side=goals$/);
  await page.reload();
  await loaded(page);
  await expect(card(page, 'Read 24 books')).toBeVisible();
  // Another section, and back: the side that was open.
  await openTab(page, 'Log');
  await openTab(page, 'Timeline');
  await expect(side(page, 'Goals')).toBeChecked();
  // The arrow keys move the switch, and the focus stays on it.
  await side(page, 'Goals').press('ArrowLeft');
  await expect(side(page, 'Events')).toBeFocused();
  await expect(page.locator('article.event').first()).toBeVisible();
  await expect(card(page, 'Read 24 books')).toBeHidden();
  await expect(page).toHaveURL(/#timeline$/);
});

test('three columns of cards on a laptop, two on a tablet and one on a phone, and nothing sideways', async ({
  page,
}) => {
  for (const [width, columns] of [
    [1280, 3],
    [1000, 3],
    [999, 2],
    [641, 2],
    [640, 1],
    [320, 1],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await openView(page, 'timeline&side=goals');
    const lefts = await page
      .locator('article.goal')
      .evaluateAll((all) => all.map((c) => Math.round(c.getBoundingClientRect().left)));
    expect(new Set(lefts).size, `at ${width}`).toBe(columns);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `at ${width}`).toBeLessThanOrEqual(width);
    // From 1000 px, Out of time and Abandoned stand beside Reached; under that, one after another.
    const box = async (name: string) => (await page.locator('.goal-group', { hasText: name }).boundingBox())!;
    const [out, reached] = [await box('Out of time'), await box('Reached')];
    expect(reached.x > out.x, `at ${width}`).toBe(width >= 1000);
  }
});

test('the groups after the cards, the tags and the search', async ({ page }) => {
  await openView(page, 'timeline&side=goals');
  const group = (name: string) => page.locator('.goal-group', { has: page.getByRole('heading', { name }) });
  await expect(group('Reached').getByText('I ran my first half marathon')).toBeVisible();
  await expect(group('Out of time').getByText(/^Got to 3 of 5 · ended on/)).toBeVisible();
  await expect(group('Abandoned').getByText('Learn 1,000 words of Italian')).toHaveCount(0);
  await group('Abandoned').getByRole('button').click();
  await expect(group('Abandoned').getByText('Learn 1,000 words of Italian')).toBeVisible();

  await page.getByRole('group', { name: 'Show goals with these tags' }).getByRole('button', { name: 'Money' }).click();
  await expect(page.locator('article.goal')).toHaveCount(2);
  await expect(page.getByRole('status').filter({ hasText: '2 goals of 16' })).toBeVisible();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByRole('button', { name: 'Search goals' }).click();
  await page.getByRole('searchbox').fill('georgia'); // an item of a checklist
  await expect(page.locator('article.goal')).toHaveCount(1);
  await expect(card(page, 'Cook a dish from 12 countries')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('article.goal')).toHaveCount(11);
  await expect(page.getByRole('button', { name: 'Search goals' })).toBeFocused();
});
