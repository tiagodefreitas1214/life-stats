// The Stats tab in the real page, on the demo: the range, the charted metrics and the correlation panel's lag are
// kept in the address, so a reload comes back to them; the arrows and two events; a day read by mouse, by finger and
// with the keyboard, on a line and on a calendar of dots, and opened in the Log; the table; and nothing sideways.
import type { Locator, Page } from '@playwright/test';
import { expect, groupBy, mainChart, openView, range, selectedTab, statCard, test, turnCard } from './fixtures';

const label = (page: Page) => page.locator('.reading-label');
const dates = (page: Page) => page.locator('.rangebar-dates');
const metric = (page: Page) => page.getByRole('combobox', { name: 'Metric to chart' });

async function boxOf(l: Locator) {
  const box = await l.boundingBox();
  if (!box) throw new Error('nothing there');
  return box;
}

test('the range, the charted metrics and the lag survive a reload', async ({ page }) => {
  await openView(page, 'stats');
  await range(page, '3 months').click();
  await expect(page).toHaveURL(/#stats&range=3m&metric=/);

  // A metric's key is its id, made anew in each database: the address holds the ids.
  const steps = await statCard(page, 'Steps').getAttribute('data-key');
  await (await turnCard(page, 'Steps')).getByRole('button', { name: 'Chart it' }).click();
  await expect(mainChart(page)).toHaveAccessibleName('Steps, one place at a time');
  const second = page.getByRole('combobox', { name: 'Second metric to compare with' });
  await second.selectOption({ label: 'Sleep' });
  const sleep = await second.inputValue();
  await expect(mainChart(page)).toHaveAccessibleName('Steps or Sleep, one place at a time');
  await groupBy(page, 'Month').click();
  await page.getByRole('button', { name: 'Earlier' }).click();
  const lag = page.locator('#corr-lag');
  await lag.getByRole('radio', { name: 'Next day' }).check();
  const place = new RegExp(`^#stats&range=3m&at=\\d{4}-\\d{2}-01&metric=${steps}&compare=${sleep}&gran=month&lag=1$`);
  await expect(page).toHaveURL((url) => place.test(url.hash));
  const days = await dates(page).textContent();

  await page.reload();
  await expect(range(page, '3 months')).toBeChecked();
  await expect(dates(page)).toHaveText(days!);
  await expect(groupBy(page, 'Month')).toBeChecked();
  await expect(metric(page)).toHaveValue(steps ?? '');
  await expect(mainChart(page)).toHaveAccessibleName('Steps or Sleep, one place at a time');
  await expect(lag.getByRole('radio', { name: 'Next day' })).toBeChecked();
});

test('the arrows follow the calendar, and the range pressed again comes back to today’s', async ({ page }) => {
  await openView(page, 'stats');
  await expect(dates(page)).toHaveText('This week');
  await page.getByRole('button', { name: 'Earlier' }).click();
  await expect(dates(page)).toHaveText('Last week');
  await page.getByRole('button', { name: 'Earlier' }).click();
  await expect(dates(page)).toHaveText(/^\d+ .*– \d+ \w+ \d{4}$/);
  await range(page, 'Week').click();
  await expect(dates(page)).toHaveText('This week');
  await expect(page.getByRole('button', { name: 'Later' })).toBeDisabled();
});

test('two dates, and from one event of the Timeline to another', async ({ page }) => {
  await openView(page, 'stats');
  await dates(page).click();
  const from = page.getByLabel('From an event');
  const events = await from.locator('option').evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value));
  const [newest, before] = events.filter(Boolean);
  await from.selectOption(before!);
  await page.getByLabel('to an event').selectOption(newest!);
  await expect(page).toHaveURL((url) => url.hash.includes(`from=${before}&to=${newest}`));
  await expect(page.locator('#r-from')).toHaveValue(
    new RegExp('^' + Number(before!.slice(8)) + ' .+ ' + before!.slice(0, 4) + '$'),
  );
  await expect(range(page, 'Week')).not.toBeChecked();
});

test('a day is read by the mouse and held by a press, so its button opens it in the Log', async ({ page }) => {
  await openView(page, 'stats&range=month');
  await page.getByRole('button', { name: 'Earlier' }).click(); // a whole month, whatever today is
  await metric(page).selectOption({ label: 'Sleep' });
  const box = await boxOf(mainChart(page));
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
  await expect(label(page)).toContainText('7-day average');
  const read = await label(page).locator('.read-title').textContent();
  // The label is beside the day, inside the chart, and never under the pointer.
  const card = await boxOf(label(page));
  expect(card.x).toBeGreaterThan(box.x + box.width * 0.3);
  expect(card.x + card.width).toBeLessThanOrEqual(box.x + box.width + 1);
  await expect(label(page).getByRole('button')).toBeHidden(); // it would run away from the mouse
  await page.mouse.down();
  await page.mouse.up();
  await label(page).getByRole('button', { name: 'Open in the Log' }).click();
  await expect(selectedTab(page)).toHaveText('Log');
  await expect(page.locator('#day-label')).toHaveAttribute('title', new RegExp(read!.split(' ')[1] + ' '));
});

test('with the keyboard: the arrows walk the calendar by days and by weeks, Escape and Enter', async ({ page }) => {
  await openView(page, 'stats&range=month');
  await page.getByRole('button', { name: 'Earlier' }).click();
  await metric(page).selectOption({ label: 'Exercise' });
  await expect(page.locator('.daycal')).toBeVisible();
  await mainChart(page).focus();
  const title = () => label(page).locator('.read-title').textContent();
  await page.keyboard.press('End');
  const last = Number((await title())!.match(/\d+/)![0]);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  const days = await mainChart(page).getAttribute('aria-valuemax');
  await expect(mainChart(page)).toHaveAttribute('aria-valuenow', String(Number(days) - 8));
  expect(last).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(label(page)).toHaveCount(0);
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(selectedTab(page)).toHaveText('Log');
});

test('a year of a yes or no is twelve months, read by the day, and a month’s name opens it', async ({ page }) => {
  await openView(page, 'stats&range=year');
  await metric(page).selectOption({ label: 'Exercise' });
  await expect(page.locator('.monthblock')).toHaveCount(12);
  // A day by the mouse, then its neighbours with the keys.
  const day = page.locator('.monthblock [data-day]').first();
  await day.scrollIntoViewIfNeeded();
  await day.click();
  const read = label(page).locator('.read-title');
  const first = await read.textContent();
  await page.keyboard.press('ArrowRight');
  await expect(read).not.toHaveText(first!);
  await page.keyboard.press('ArrowLeft');
  await expect(read).toHaveText(first!);
  // Its months are buttons of their own, beside the days and never in them.
  const month = page.locator('.monthblock-open').first();
  const name = (await month.getAttribute('aria-label'))!.split(':')[0]!;
  await month.focus();
  await page.keyboard.press('Enter');
  await expect(range(page, 'Month')).toBeChecked();
  await expect(metric(page).locator('option:checked')).toHaveText('Exercise');
  await expect(page.locator('#chart-panel')).toBeFocused();
  await expect(dates(page)).toHaveText(new RegExp(`^(${name}|This month|Last month)$`));
});

test('the table says the same days, and opens one to change it', async ({ page }) => {
  await openView(page, 'stats&range=month');
  await page.getByRole('button', { name: 'Earlier' }).click();
  await metric(page).selectOption({ label: 'Sleep' });
  await page.getByText('Show as table').click();
  const rows = page.locator('#chart-table tbody tr');
  expect(await rows.count()).toBeGreaterThanOrEqual(28);
  await rows
    .nth(3)
    .getByRole('button', { name: /: edit it in the Log$/ })
    .click();
  await expect(selectedTab(page)).toHaveText('Log');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test('a tap reads a day and it stays, and the page still scrolls from the chart', async ({ page }) => {
    await openView(page, 'stats&range=month');
    await page.getByRole('button', { name: 'Earlier' }).click();
    for (const name of ['Sleep', 'Exercise']) {
      await metric(page).selectOption({ label: name });
      await mainChart(page).scrollIntoViewIfNeeded();
      const box = await boxOf(mainChart(page));
      await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.5);
      await expect(label(page).getByRole('button', { name: 'Open in the Log' })).toBeVisible();
      const card = await boxOf(label(page));
      expect(card.x).toBeGreaterThanOrEqual(box.x - 1);
      expect(card.x + card.width).toBeLessThanOrEqual(box.x + box.width + 1);
    }
    // Up and down stay the page's; only across reads the chart.
    expect(await mainChart(page).evaluate((el) => getComputedStyle(el.parentElement!).touchAction)).toBe('pan-y');
  });

  test('a year is three months a row, and a tap on one opens it', async ({ page }) => {
    await openView(page, 'stats&range=year');
    await metric(page).selectOption({ label: 'Anger' });
    const blocks = page.locator('.monthblock');
    await expect(blocks).toHaveCount(12);
    const tops = await blocks.evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)));
    expect([new Set(tops.slice(0, 3)).size, new Set(tops).size]).toEqual([1, 4]);
    // Drawn from left to right, a month can be pressed once it is there.
    await page.locator('.monthgrid').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    // Anywhere on it, as its days are too small for a finger: the last one with days.
    const month = blocks.filter({ has: page.locator('[data-day]') }).last();
    await month.scrollIntoViewIfNeeded();
    const box = await boxOf(month);
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.6);
    await expect(range(page, 'Month')).toBeChecked();
    await expect(metric(page).locator('option:checked')).toHaveText('Anger');
  });

  test('every metric’s chart, by day, week and month: nothing sideways', async ({ page }) => {
    test.slow(); // every metric of the demo, three times
    await openView(page, 'stats&range=3m');
    const names = await metric(page).locator('option').allTextContents();
    for (const gran of ['Day', 'Week', 'Month']) {
      await metric(page).selectOption({ label: 'Sleep' }); // an amount has no "Day" over three months here
      await groupBy(page, gran).click();
      for (const name of new Set(names)) {
        await metric(page).selectOption({ label: name });
        const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        expect([gran, name, wide]).toEqual([gran, name, false]);
      }
    }
  });
});
