// From a ring on the Log to its metric in Stats, and back (design.md, "From the ring to Stats"), in a real browser: its
// history, the place on the page and the focus.
import type { Page } from '@playwright/test';
import { choose, expect, loaded, numberIn, openView, range, rowSays, selectedTab, test } from './fixtures';

const ring = (page: Page, name: string) => page.getByRole('button', { name: `See ${name} in Stats`, exact: true });
const charted = (page: Page) => page.locator('#chart-metric option:checked');
/** The days Stats is on, as its range says them, and the range that is chosen. */
const dates = (page: Page) => page.locator('.rangebar-dates');
const chosen = (page: Page) =>
  page.getByRole('radiogroup', { name: 'Range', exact: true }).getByRole('radio', { checked: true });
const scrolled = (page: Page) => page.evaluate(() => Math.round(scrollY));

/**
 * Press a ring and wait for Stats; the place the Log was in. Read at the press itself: Playwright may move the page once
 * more before it presses, when something lies over the ring for a moment (a day still sliding in).
 */
async function press(page: Page, name: string): Promise<number> {
  await page.evaluate(() => {
    const at = () => void (document.documentElement.dataset['pressedAt'] = String(Math.round(scrollY)));
    addEventListener('click', at, { capture: true, once: true });
  });
  await ring(page, name).click();
  await expect(selectedTab(page)).toHaveText('Stats');
  await expect(charted(page)).toHaveText(name);
  return Number(await page.locator('html').getAttribute('data-pressed-at'));
}

for (const width of [390, 1280])
  test(`at ${width} px, a ring opens its metric around the open day, and Back returns to that day and place`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await openView(page, 'today');
    const y = await press(page, 'Energy');
    expect(y).toBeGreaterThan(0); // far enough down for its place to say something
    await expect(dates(page)).toHaveText('This week');
    await page.goBack();
    await expect(selectedTab(page)).toHaveText('Log');
    await expect.poll(() => scrolled(page)).toBe(y);
    await expect(ring(page, 'Energy')).toBeFocused();

    // Another day, open while the range is changed in Stats.
    const past = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
    await page.getByLabel('Pick a day').fill(past);
    await expect(page.locator('#day-eyebrow')).toHaveText(/^(9|10|11) days ago$/); // which one, by the hour and the zone
    const day = await page.locator('#day-label').textContent();
    const there = await press(page, 'Energy');
    await expect(chosen(page)).toHaveValue('week'); // the week of that day, not this one
    await expect(dates(page)).not.toHaveText('This week');
    await range(page, '12 months').click();
    await expect(chosen(page)).toHaveValue('12m');
    await page.goBack();
    await expect(page.locator('#day-label')).toHaveText(day!);
    await expect.poll(() => scrolled(page)).toBe(there);
    // Forward again: the range left there.
    await page.goForward();
    await expect(chosen(page)).toHaveValue('12m');
    await expect(charted(page)).toHaveText('Energy');
  });

test('Back after a reload in Stats still returns to the day; a reload on the Log opens today', async ({ page }) => {
  await openView(page, 'today');
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.locator('#day-eyebrow')).toHaveText('Yesterday');
  await press(page, 'Energy');
  await page.reload();
  await loaded(page, 'stats');
  await expect(charted(page)).toHaveText('Energy');
  await page.goBack();
  await expect(selectedTab(page)).toHaveText('Log');
  await expect(page.locator('#day-eyebrow')).toHaveText('Yesterday');
  await page.reload();
  await loaded(page);
  await expect(page.locator('#day-eyebrow')).toHaveText('Today');
});

test('a value typed and not kept isn’t stored by the ring; the message brings it back, with the keyboard alone', async ({
  page,
}) => {
  await openView(page, 'today');
  await (await numberIn(page, 'Sleep')).fill('6.5');
  await ring(page, 'Sleep').focus();
  await page.keyboard.press('Enter');
  await expect(charted(page)).toHaveText('Sleep');
  await expect(page.locator('#chart-panel')).toBeFocused();
  await page.goBack();
  await expect(rowSays(page, 'Sleep')).toHaveText('Add');
  await expect(selectedTab(page)).toHaveText('Log');
  // From Stats itself too: back to the day, with the row open and the number in it.
  await page.getByRole('tab', { name: 'Stats' }).click();
  await expect(selectedTab(page)).toHaveText('Stats');
  await page.getByRole('button', { name: 'Recover 6.5 h in Sleep' }).focus();
  await page.keyboard.press('Enter');
  await expect(selectedTab(page)).toHaveText('Log');
  await expect(await numberIn(page, 'Sleep')).toHaveValue('6.5');
  await expect(await numberIn(page, 'Sleep')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(rowSays(page, 'Sleep')).toHaveText('6.5 h');
});

test('any other change of section adds no step: Back leaves nothing half way', async ({ page }) => {
  await openView(page, 'today');
  const steps = () => page.evaluate(() => history.length);
  const before = await steps();
  await page.getByRole('tab', { name: 'Timeline' }).click();
  await expect(selectedTab(page)).toHaveText('Timeline');
  await page.getByRole('tab', { name: 'Settings' }).click();
  await choose(page, 'Light or dark', 'Dark');
  await page.getByRole('tab', { name: 'Log' }).click();
  await expect(selectedTab(page)).toHaveText('Log');
  expect(await steps()).toBe(before);
});
