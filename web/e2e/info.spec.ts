// The "i" of the four parts of Stats that draw something (step S3a.12): where it opens, that all of it can be read
// there, every way of closing it and where the focus goes, on a laptop, in the smallest window of the app and on a phone.
// Which words go with which drawing is stats/explain.test.ts's and correlations/explain.test.tsx's.
import type { Page } from '@playwright/test';
import { expect, groupBy, openTab, openView, range, selectedTab, settled, test } from './fixtures';

/** Each part, by its heading, and where it is on the page. */
const PARTS = [
  { part: 'Main chart', at: '#chart-panel' },
  { part: 'Months at a glance', at: '.months-panel' },
  { part: 'By weekday', at: '#weekday-panel' },
  { part: 'How your metrics move together', at: '#corr-panel' },
];
const button = (page: Page, at: string) => page.locator(at).locator('.info-button');
const opened = (page: Page) => page.locator('.info-panel, dialog.sheet[open]');

/** Open the "i" of a part and wait until what opened has stopped moving. */
async function open(page: Page, at: string) {
  await button(page, at).click();
  const panel = opened(page);
  await expect(panel).toBeVisible();
  await panel.evaluate((node) => Promise.all(node.getAnimations().map((a) => a.finished)));
  return panel;
}

/** What of the panel is out of the window or under one of its bars, and what is over its button, in words. */
const outside = (page: Page) =>
  page.evaluate(() => {
    const panel = document.querySelector('.info-panel, dialog.sheet[open]')!;
    const box = panel.getBoundingClientRect();
    const over = (selector: string) => {
      const bar = document.querySelector(selector)?.getBoundingClientRect();
      return !!bar && bar.bottom > box.top + 1 && bar.top < box.bottom - 1 && !panel.matches('dialog');
    };
    return [
      box.left < 0 && 'left of the window',
      box.right > document.documentElement.clientWidth && 'right of the window',
      box.top < 0 && 'above the window',
      box.bottom > innerHeight + 1 && 'below the window',
      over('.topbar') && 'under the bar',
      panel.scrollWidth > panel.clientWidth && 'wider than itself',
    ].filter(Boolean);
  });

for (const [width, height] of [
  [1280, 900],
  [720, 520], // SMALLEST, desktop/src-tauri/src/main.rs
] as const)
  test(`at ${width} × ${height}: over its part, inside the window, and closed in every way`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openView(page, 'stats&range=month');
    await expect(page.locator('.statcard .info-button')).toHaveCount(0);
    for (const { part, at } of PARTS) {
      const i = button(page, at);
      await expect(i).toHaveAccessibleName(new RegExp(`${part}$`));
      await expect(i).toHaveAttribute('aria-expanded', 'false');
      const { width: wide, height: high } = (await i.boundingBox())!;
      expect([wide, high], `the button of ${part}`).toEqual([44, 44]);

      const panel = await open(page, at);
      expect(await outside(page), part).toEqual([]);
      await expect(i).toHaveAttribute('aria-expanded', 'true');
      await expect(panel.getByRole('heading', { level: 2 })).toBeFocused();
      // The last sentence can be read: inside it, once it scrolls.
      await panel.locator('p').last().scrollIntoViewIfNeeded();
      await expect(panel.locator('p').last()).toBeInViewport({ ratio: 1 });
      expect(await outside(page), `${part}, scrolled`).toEqual([]);

      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
      await expect(i).toBeFocused();

      await open(page, at);
      await panel.getByRole('button', { name: 'Close' }).click();
      await expect(panel).toHaveCount(0);
      await expect(i).toBeFocused();

      await open(page, at);
      await i.click(); // never covered by its own panel
      await expect(panel).toHaveCount(0);
    }
    // A press outside closes it: on the empty edge of the page, or on something, which does its own thing too.
    await open(page, '#corr-panel');
    await page.mouse.click(4, height - 40);
    await expect(opened(page)).toHaveCount(0);
    await open(page, '#corr-panel');
    await openTab(page, 'Timeline');
    await expect(selectedTab(page)).toHaveAccessibleName('Timeline');
    await openTab(page, 'Stats');
    await expect(button(page, '#corr-panel')).toBeVisible();
    await expect(opened(page)).toHaveCount(0);
  });

test('on a phone: from the bottom, over the page, and closed in every way', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openView(page, 'stats&range=month');
  for (const { part, at } of PARTS) {
    const panel = await open(page, at);
    expect(await outside(page), part).toEqual([]);
    const box = (await panel.boundingBox())!;
    expect([box.x, box.width, Math.round(box.y + box.height)], part).toEqual([0, 390, 844]);
    await expect(panel.getByRole('heading', { level: 2 })).toBeFocused();
    await panel.locator('p').last().scrollIntoViewIfNeeded();
    await expect(panel.locator('p').last()).toBeInViewport({ ratio: 1 });

    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(button(page, at)).toBeFocused();

    await open(page, at);
    await page.mouse.click(195, 12); // the page behind it
    await expect(panel).toHaveCount(0);

    await open(page, at);
    await panel.getByRole('button', { name: 'Close' }).click();
    await expect(panel).toHaveCount(0);
  }
});

test('it speaks of the drawing on screen: another range or grouping, or a second metric', async ({ page }) => {
  await openView(page, 'stats&range=month');
  const says = async (words: string[], not: string[] = []) => {
    const panel = await open(page, '#chart-panel');
    for (const one of words) await expect(panel).toContainText(one);
    for (const one of not) await expect(panel).not.toContainText(one);
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
  };
  const chart = (label: string) => page.locator('#chart-metric').selectOption({ label });
  await chart('Sleep');
  await says(['The thick line', 'The shade'], ['Each capsule']);
  await range(page, 'Year').click();
  await says(['The line', 'week'], ['The shade']);
  await chart('Exercise');
  await says(['A large dot'], ['The thick line']);
  await range(page, 'Month').click();
  await chart('Focused study');
  await says(['So far', 'Capsules', 'adds up everything', 'Each capsule']);
  await range(page, 'Week').click();
  await says(['Each capsule'], ['adds up everything']);
  await range(page, 'All').click();
  await groupBy(page, 'Month').click();
  await says(['Each capsule']);

  // Two metrics: the longer one, and how they are compared, in the same panel, with a way back.
  await page.locator('#chart-compare').selectOption({ label: 'Coffee' });
  const panel = await open(page, '#chart-panel');
  await expect(panel).toContainText('Is 10 the same as 4 coffees?');
  await panel.getByRole('button', { name: 'How are they compared if they are measured differently?' }).click();
  const title = panel.getByRole('heading', { level: 2 });
  await expect(title).toHaveText('How are they compared if they are measured differently?');
  await expect(title).toBeFocused();
  await expect(panel).toContainText('Moving together doesn’t prove that one causes the other.');
  await settled(page); // the second page has slid in
  expect(await outside(page)).toEqual([]);
  await panel.getByRole('button', { name: 'Back' }).click();
  await expect(panel).toContainText('Is 10 the same as 4 coffees?');
  await expect(title).toBeFocused();
});
