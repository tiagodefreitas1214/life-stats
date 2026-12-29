// What adds up, in the main chart of Stats (docs/specs/design/charts.md, "Amounts that add up"): "So far" over its
// capsules, one day read in both at once by mouse, by finger and with the keyboard, each week's total under its days,
// the table, and what has to hold however long the range and however narrow the window: no capsule under 3 px, and no
// label over its own mark.
import type { Page } from '@playwright/test';
import { expect, groupBy, mainChart, openView, range, selectedTab, test } from './fixtures';

const label = (page: Page) => page.locator('.reading-label');
const picked = (page: Page) => page.getByRole('combobox', { name: 'Metric to chart' });
const boxOf = async (page: Page) => (await mainChart(page).boundingBox())!;

/** Where the label is, what it is about, and the card, in the window. */
const labelled = (page: Page) =>
  page.locator('.mainchart').evaluate((card) => {
    const box = (el: Element) => {
      const { left, top, right, bottom } = el.getBoundingClientRect();
      return { left, top, right, bottom };
    };
    const label = card.querySelector('.reading-label');
    return {
      card: box(card),
      label: label && box(label),
      marks: [...card.querySelectorAll('[data-pointed]')].map(box),
    };
  });

/** The label is there, inside the card, and covers none of the marks it is about. */
async function isBeside(page: Page, where: string) {
  const { card, label, marks } = await labelled(page);
  expect(label, where).not.toBeNull();
  expect(marks.length, where).toBeGreaterThan(0);
  expect(label!.left, where).toBeGreaterThanOrEqual(card.left);
  expect(label!.right, where).toBeLessThanOrEqual(card.right);
  expect(label!.top, where).toBeGreaterThanOrEqual(card.top);
  expect(label!.bottom, where).toBeLessThanOrEqual(card.bottom);
  for (const m of marks) {
    const over = label!.right > m.left && label!.left < m.right && label!.bottom > m.top && label!.top < m.bottom;
    expect(over, where).toBe(false);
  }
}

test('a day is read in both pictures at once, held by a press, and opened in the Log', async ({ page }) => {
  await openView(page, 'stats&range=month');
  await page.getByRole('button', { name: 'Earlier' }).click(); // a whole month, whatever today is
  await picked(page).selectOption({ label: 'Focused study' });
  await expect(mainChart(page)).toHaveAccessibleName('Focused study, one place at a time');
  const chart = page.locator('.am-main');
  await expect(chart.locator('.am-chart')).toHaveCount(2);
  const at = await boxOf(page);
  await page.mouse.move(at.x + at.width * 0.4, at.y + at.height * 0.7);
  // What the day has, what the month had by then, and how its week went.
  await expect(label(page)).toContainText(/so far/);
  await expect(label(page)).toContainText(/That week: [\d.]+ h/);
  await expect(chart.locator('.am-dot[data-pointed]')).toHaveCount(1);
  await page.mouse.down();
  await page.mouse.up();
  const read = await label(page).locator('.read-title').textContent();
  await label(page).getByRole('button', { name: 'Open in the Log' }).click();
  await expect(selectedTab(page)).toHaveText('Log');
  await expect(page.locator('#day-label')).toHaveAttribute('title', new RegExp(read!.split(' ')[1] + ' '));
});

test('with the keyboard: day by day, by weeks, and Escape', async ({ page }) => {
  await openView(page, 'stats&range=month');
  await page.getByRole('button', { name: 'Earlier' }).click();
  await picked(page).selectOption({ label: 'Coffee' });
  await expect(page.locator('.am-main')).toBeVisible();
  await mainChart(page).focus();
  await page.keyboard.press('Home');
  await expect(mainChart(page)).toHaveAttribute('aria-valuenow', '1');
  await expect(mainChart(page)).toHaveAttribute('aria-valuetext', /so far/);
  await page.keyboard.press('PageUp');
  await page.keyboard.press('ArrowRight');
  await expect(mainChart(page)).toHaveAttribute('aria-valuenow', '9');
  await isBeside(page, 'by keys');
  await page.keyboard.press('Escape');
  await expect(label(page)).toHaveCount(0);
});

test('each week’s total is under its days with how its goal went, and the table has what adds up', async ({ page }) => {
  await openView(page, 'stats&range=month');
  await page.getByRole('button', { name: 'Earlier' }).click();
  await picked(page).selectOption({ label: 'Focused study' });
  const weeks = page.locator('.am-totals > div');
  expect(await weeks.count()).toBeGreaterThanOrEqual(4); // a month touches 4 to 6 weeks
  for (const week of (await weeks.all()).slice(1, 4)) {
    await expect(week).toContainText(/^[\d.]+ h/);
    await expect(week.locator('.sign .ui-icon')).toBeVisible();
  }
  await page.getByText('Show as table').click();
  const table = page.locator('#chart-table');
  await expect(table.getByRole('columnheader', { name: 'So far' })).toBeVisible();
  const month = await page.locator('.headline-figure strong').textContent();
  // The newest day is first, and by then the month has all it has.
  await expect(table.locator('tbody tr').first().getByRole('cell').nth(1)).toHaveText(
    new RegExp(parseFloat(month!) + ''),
  );
});

for (const [width, longest] of [
  [360, 'Month'],
  [641, '3 months'],
  [1000, '6 months'],
] as const) {
  test(`no capsule is ever under 3 px, at ${width} px`, async ({ page }) => {
    test.slow(); // five ranges, each by day, week and month
    await page.setViewportSize({ width, height: 900 });
    await openView(page, 'stats&range=week');
    await picked(page).selectOption({ label: 'Focused study' });
    for (const name of ['Month', '3 months', '6 months', 'Year', 'All']) {
      await range(page, name).click();
      for (const gran of ['Day', 'Week', 'Month']) {
        if (await groupBy(page, gran).isDisabled()) continue;
        await groupBy(page, gran).click();
        const widths = await page
          .locator('.am-main .am-capsule')
          .evaluateAll((all) => all.map((c) => c.getBoundingClientRect().width));
        expect(widths.length, `${name} by ${gran}`).toBeGreaterThan(0);
        expect(Math.min(...widths), `${name} by ${gran}`).toBeGreaterThanOrEqual(3);
      }
    }
    // Day by day as long as there is room for it, and no longer.
    await range(page, longest).click();
    await expect(groupBy(page, 'Day')).toBeEnabled();
    await range(page, 'Year').click();
    await expect(groupBy(page, 'Day')).toBeDisabled();
  });
}

test('the label never covers the mark it is about, by mouse, in any range', async ({ page }) => {
  test.slow(); // each kind of drawing in five ranges
  await openView(page, 'stats&range=week');
  for (const name of ['Focused study', 'Coffee', 'Exercise', 'Sleep']) {
    await picked(page).selectOption({ label: name });
    for (const shown of ['Week', 'Month', '3 months', 'Year', 'All']) {
      await range(page, shown).click();
      await mainChart(page).scrollIntoViewIfNeeded();
      for (const x of [0.12, 0.5, 0.8]) {
        const at = await boxOf(page);
        await page.mouse.move(at.x + at.width * x, at.y + at.height * 0.75);
        await isBeside(page, `${name}, ${shown}, at ${x}`);
      }
      await page.mouse.move(0, 0);
    }
  }
});

test.describe('with a finger, on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test('a tap reads a day, and the label is beside its mark', async ({ page }) => {
    await openView(page, 'stats&range=month');
    await page.getByRole('button', { name: 'Earlier' }).click();
    for (const name of ['Focused study', 'Coffee', 'Exercise']) {
      await picked(page).selectOption({ label: name });
      await mainChart(page).scrollIntoViewIfNeeded();
      for (const x of [0.2, 0.5, 0.9]) {
        const at = await boxOf(page);
        await page.touchscreen.tap(at.x + at.width * x, at.y + at.height * 0.6);
        await expect(label(page).getByRole('button', { name: 'Open in the Log' })).toBeVisible();
        await isBeside(page, `${name}, at ${x}`);
        // Its label may be over the next place: a tap outside lets it go, as a person would.
        const { x: left, y: top } = await boxOf(page);
        await page.touchscreen.tap(left + 40, top - 12);
        await expect(label(page)).toHaveCount(0);
      }
    }
  });
});
