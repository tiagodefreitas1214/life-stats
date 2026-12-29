// The cards of Stats in the real page (design/stats-cards.md, "The card that turns"): a press anywhere on one turns it
// to its records and it stays turned, by mouse and with the keyboard alone, and nothing around it moves; "All" widens
// it with every record and a year of them, "Chart it" sends it to the main chart, and Esc brings its front back. Then
// the longest name a metric may have, on the narrowest phone.
import type { Locator, Page } from '@playwright/test';
import { allRecords, expect, finger, mainChart, openView, range, statCard, test, turnCard } from './fixtures';

const boxOf = async (l: Locator) => (await l.boundingBox())!;
/** Where every card is on the page, whatever is scrolled. */
const places = (page: Page) =>
  page.locator('.statcard').evaluateAll((all) =>
    all.map((c) => {
      const { x, y, width, height } = c.getBoundingClientRect();
      return [x, y + scrollY, width, height];
    }),
  );
/** The cards that are no longer where they were. Less than a pixel is the browser's own rounding as the page scrolls. */
const moved = (before: number[][], after: number[][]) =>
  after.flatMap((now, i) => (now.some((v, k) => Math.abs(v - before[i]![k]!) >= 1) ? [{ was: before[i], now }] : []));
/** Longer than a card takes to turn. */
const TURNED = 700;
/** Once the page stands still: a jump goes the rest of its way each time it stops (scrollToView in util.ts). */
const arrived = (page: Page) =>
  page.evaluate(async () => {
    let [at, since] = [scrollY, performance.now()];
    while (performance.now() - since < 400) {
      await new Promise((r) => setTimeout(r, 50));
      if (scrollY !== at) [at, since] = [scrollY, performance.now()];
    }
  });
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);

for (const width of [1280, 390]) {
  test(`every card turned at ${width} px: nothing around it moves, and each stays turned`, async ({ page }) => {
    test.slow(); // every metric of the demo
    await page.setViewportSize({ width, height: 900 });
    await openView(page, 'stats&range=month');
    await expect(page.locator('.statcard').first()).toBeVisible();
    await expect(page.locator('.sc-back')).toHaveCount(0); // nothing is drawn behind them until then
    // A card has a guessed height until it is seen (`content-visibility` in styles/stats-cards.css): each is seen once, first.
    for (const card of await page.locator('.statcard').all()) await card.scrollIntoViewIfNeeded();
    const before = await places(page);
    for (const press of await page.locator('.sc-front .sc-press').all()) await press.click();
    await expect(page.locator('.sc-back')).toHaveCount(before.length);
    expect(moved(before, await places(page))).toEqual([]);
    // The range changes the fronts; what is turned stays turned.
    await range(page, '3 months').click();
    await expect(page.locator('.statcard[data-turned]')).toHaveCount(before.length);
    expect(await sideways(page)).toBe(false);
  });
}

test('by mouse: a press on its words turns it, and what is behind it can be pressed', async ({ page }) => {
  await openView(page, 'stats&range=month');
  const sleep = statCard(page, 'Sleep');
  await sleep.scrollIntoViewIfNeeded();
  const box = await boxOf(sleep);
  await page.mouse.click(box.x + box.width / 2, box.y + 80); // on its number
  const back = sleep.locator('.sc-back');
  await expect(back.getByRole('heading', { name: 'Sleep records' })).toBeVisible();
  await expect(back.getByRole('term')).toHaveCount(3);

  await back.getByRole('button', { name: /^All \d+$/ }).click();
  await expect(sleep).toHaveAttribute('data-open', 'true');
  expect(await back.getByRole('term').count()).toBeGreaterThan(5);
  expect((await boxOf(sleep)).width).toBeGreaterThan(box.width * 1.5);
  await back.getByRole('button', { name: 'See less' }).click();
  await expect(back.getByRole('term')).toHaveCount(3);

  await back.getByRole('button', { name: 'Chart it' }).click();
  await expect(mainChart(page)).toHaveAccessibleName('Sleep, one place at a time');
  await expect(mainChart(page)).toBeInViewport();
  await expect(sleep).toHaveAttribute('data-turned', 'true');
  await arrived(page);

  // Between its buttons, a press turns it back; what was behind is taken away once it has turned.
  await sleep.scrollIntoViewIfNeeded();
  const heading = await boxOf(back.getByRole('heading'));
  await page.mouse.click(heading.x + 40, heading.y + heading.height / 2);
  await expect(sleep).not.toHaveAttribute('data-turned');
  await expect(back).toHaveCount(0);
});

/** Where the label is, what it is on, and the card, in the window. */
const labelled = (card: Locator) =>
  card.evaluate((c) => {
    const box = (el: Element) => {
      const { left, top, right, bottom } = el.getBoundingClientRect();
      return { left, top, right, bottom };
    };
    const label = c.querySelector('.card-label');
    return {
      card: box(c),
      label: label && box(label),
      marks: [...c.querySelectorAll('[data-pointed]')].map(box),
    };
  });

for (const width of [1280, 390]) {
  test(`at ${width} px no card has an empty band: every drawing fills its place, centred, and dots grow into it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const shown of ['week', '3m', 'year']) {
      await openView(page, 'stats&range=' + shown);
      const cards = page.locator('.statcard');
      await expect(cards.first()).toBeVisible();
      for (const card of await cards.all()) await card.scrollIntoViewIfNeeded(); // each has its own height once seen
      const drawn = await cards.evaluateAll((all) =>
        all.flatMap((card) => {
          const trend = card.querySelector('.sc-front .sc-trend');
          if (!trend?.firstElementChild) return [];
          const [room, whole] = [trend, trend.firstElementChild].map((el) => el.getBoundingClientRect());
          const dots = [...trend.querySelectorAll('.dc-plot')].map((plot) => {
            const box = plot.getBoundingClientRect();
            const marks = [...plot.querySelectorAll('[data-dot]')].map((m) => m.getBoundingClientRect());
            const over = Math.min(...marks.map((m) => m.top)) - box.top;
            const under = box.bottom - Math.max(...marks.map((m) => m.bottom));
            return { off: Math.abs(over - under), place: [box.width, box.height], tall: marks[0]!.height };
          });
          const left = room!.height - parseFloat(getComputedStyle(trend).paddingTop) - whole!.height;
          return [{ name: card.getAttribute('data-key'), left, dots: dots[0] ?? null }];
        }),
      );
      expect(drawn.length).toBeGreaterThan(10);
      for (const { name, left, dots } of drawn) {
        expect(left, `${name}, ${shown}`).toBeLessThan(1);
        if (dots) expect(dots.off, `${name}, ${shown}`).toBeLessThan(3);
      }
      // The same width and more height, as beside a taller card: larger dots, or as large as their columns allow. On a
      // phone each card has a row of its own, and so the height it needs.
      const plots = drawn.flatMap(({ dots }) => dots ?? []).sort((a, b) => a.place[1]! - b.place[1]!);
      if (shown === '3m' && width === 1280) expect(plots.at(-1)!.tall).toBeGreaterThan(plots[0]!.tall);
    }
  });
}

for (const width of [1280, 700]) {
  test(`the mouse on a card’s drawing reads it at ${width} px: a label beside it, inside the card`, async ({
    page,
  }) => {
    test.slow(); // every drawing in four ranges
    await page.setViewportSize({ width, height: 1000 });
    for (const shown of ['week', 'month', '3m', 'year']) {
      await openView(page, 'stats&range=' + shown);
      for (const name of ['Focused study', 'Coffee', 'Sleep', 'Reading session', 'Alcohol']) {
        const card = statCard(page, name);
        await card.scrollIntoViewIfNeeded();
        for (const plot of await card.locator('[data-plot]').all()) {
          const on = await boxOf(plot);
          let read = 0;
          for (const [x, y] of [
            [0.03, 0.5],
            [0.3, 0.3],
            [0.52, 0.7],
            [0.75, 0.5],
            [0.97, 0.9],
          ] as const) {
            await page.mouse.move(on.x + on.width * x, on.y + on.height * y);
            const { card: whole, label, marks } = await labelled(card);
            if (!label) continue; // nothing there that day
            read++;
            const where = `${name}, ${shown}, at ${x}`;
            expect(marks.length, where).toBeGreaterThan(0);
            expect(label.left, where).toBeGreaterThanOrEqual(whole.left);
            expect(label.right, where).toBeLessThanOrEqual(whole.right);
            expect(label.top, where).toBeGreaterThanOrEqual(whole.top);
            expect(label.bottom, where).toBeLessThanOrEqual(whole.bottom);
            for (const m of marks) {
              const apart =
                label.right <= m.left || label.left >= m.right || label.bottom <= m.top || label.top >= m.bottom;
              expect(apart, where).toBe(true);
            }
          }
          expect(read, `${name}, ${shown}`).toBeGreaterThan(0);
        }
      }
    }
  });
}

test('the label says the day; it goes when the mouse leaves, and a press turns the card all the same', async ({
  page,
}) => {
  await openView(page, 'stats&range=month');
  const study = statCard(page, 'Focused study');
  await study.scrollIntoViewIfNeeded();
  const days = await boxOf(study.locator('[data-plot="each"]'));
  const label = study.locator('.card-label');
  await page.mouse.move(days.x + (days.width * 1.5) / 31, days.y + days.height / 2);
  await expect(label).toContainText(/2 December/);
  await expect(label).toContainText(/so far/);
  await expect(study.locator('[data-pointed]')).toHaveCount(2); // the day, in both charts
  await page.mouse.move(days.x, days.y - 400);
  await expect(label).toHaveCount(0);
  await page.mouse.move(days.x + (days.width * 1.5) / 31, days.y + days.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await expect(study).toHaveAttribute('data-turned', 'true');
  await expect(label).toHaveCount(0);
});

test('a finger on a card’s drawing turns it, with no label', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await openView(page, 'stats&range=month');
  const coffee = statCard(page, 'Coffee');
  await coffee.scrollIntoViewIfNeeded();
  const days = await boxOf(coffee.locator('[data-plot="each"]'));
  const touch = await finger(page);
  await touch.to('touchStart', days.x + days.width / 3, days.y + days.height / 2);
  await expect(coffee.locator('.card-label')).toHaveCount(0);
  await touch.lift();
  await expect(coffee).toHaveAttribute('data-turned', 'true');
});

test('a new press redirects a turn that is still going', async ({ page }) => {
  await openView(page, 'stats&range=month');
  const sleep = statCard(page, 'Sleep');
  const press = (side: string) => sleep.locator(side + ' .sc-press').evaluate((b) => (b as HTMLElement).click());
  await press('.sc-front');
  await press('.sc-back');
  await press('.sc-front');
  await expect(sleep).toHaveAttribute('data-turned', 'true');
  await page.waitForTimeout(800); // longer than any of the three
  await expect(sleep.locator('.sc-back').getByRole('heading')).toBeVisible();
});

test('a press on a button behind it is that button’s, at any moment of the turn', async ({ page }) => {
  test.slow(); // seven turns there and back
  await openView(page, 'stats&range=month');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const sleep = statCard(page, 'Sleep');
  await sleep.scrollIntoViewIfNeeded();
  const on = await boxOf(sleep);
  // Where "All 9" is once the card has turned: at its last buttons.
  const all = (await turnCard(page, 'Sleep')).getByRole('button', { name: /^All \d+$/ });
  await page.waitForTimeout(TURNED);
  const at = await boxOf(all);
  for (const after of [0, 100, 200, 260, 320, 420, 560]) {
    await page.keyboard.press('Escape');
    await expect(sleep.locator('.sc-back')).toHaveCount(0);
    await page.mouse.click(on.x + 60, on.y + 80);
    await expect(sleep).toHaveAttribute('data-turned', 'true');
    await page.waitForTimeout(after);
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    await expect(sleep, `${after} ms into the turn`).toHaveAttribute('data-open', 'true');
    await expect(sleep).toHaveAttribute('data-turned', 'true');
    await page.waitForTimeout(TURNED);
  }
  // Away from any button, a press still turns it back.
  await page.keyboard.press('Escape');
  await expect(sleep.locator('.sc-back')).toHaveCount(0);
  await page.mouse.click(on.x + 60, on.y + 80);
  await page.waitForTimeout(100);
  await page.mouse.click(on.x + 60, on.y + 24);
  await expect(sleep).not.toHaveAttribute('data-turned');
});

test('with the keyboard alone: Enter turns it, Tab reaches what is behind, Esc turns it back', async ({ page }) => {
  await openView(page, 'stats&range=month');
  const front = page.getByRole('button', { name: 'Sleep, show records' });
  await front.focus();
  await page.keyboard.press('Enter');
  const back = statCard(page, 'Sleep').locator('.sc-back');
  await expect(back.getByRole('button', { name: 'Sleep, back to this range' })).toBeFocused();
  await page.keyboard.press('Shift+Tab'); // the side that can't be seen can't be reached
  await expect(front).not.toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(back.getByRole('button', { name: /^All \d+$/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(back.getByRole('button', { name: 'See less' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(front).toBeFocused();
  await expect(statCard(page, 'Sleep')).not.toHaveAttribute('data-open');
});

test.describe('with more than a year logged', () => {
  test.use({ demoDays: 400 });

  test('one year of records at a time, of a metric and of the days fully logged', async ({ page }) => {
    await openView(page, 'stats');
    const sleep = await allRecords(page, 'Sleep');
    const years = sleep.getByRole('radiogroup', { name: 'Period' });
    await expect(years.getByRole('radio').first()).toBeChecked(); // all time
    const all = await sleep.locator('.sc-records').textContent();
    await years.getByRole('radio').last().check(); // the oldest
    await expect(sleep.locator('.sc-records')).not.toHaveText(all!);
    const logging = await turnCard(page, 'Logging');
    await expect(logging.getByRole('term').first()).toHaveText('Fully logged days in a row');
    await expect(logging.getByRole('term').nth(1)).toHaveText(/^Best in \d{4}$/);
  });
});

test('the longest name a metric may have, on the narrowest phone, front and back', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const name = 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunte'; // 60 characters
  await openView(page, 'today');
  await page.getByRole('button', { name: 'New metric' }).click();
  const d = page.getByRole('dialog');
  await d.getByRole('textbox', { name: 'Name' }).fill(name);
  await d.getByRole('button', { name: `Create “${name}”` }).click();
  await d.getByRole('radio', { name: /^Yes or no/ }).check();
  for (let i = 0; i < 2; i++) await d.getByRole('button', { name: 'Next', exact: true }).click();
  await d.getByRole('button', { name: 'Create metric' }).click();
  await expect(d).toBeHidden();

  await openView(page, 'stats&range=month');
  const card = statCard(page, name);
  const width = (await boxOf(card)).width;
  const inside = () =>
    card.evaluate((c) => [...c.querySelectorAll('.sc-face')].every((f) => f.scrollWidth <= f.clientWidth));
  expect([await inside(), await sideways(page)]).toEqual([true, false]);
  await turnCard(page, name);
  expect([await inside(), await sideways(page)]).toEqual([true, false]);
  expect((await boxOf(card)).width).toBe(width);
});
