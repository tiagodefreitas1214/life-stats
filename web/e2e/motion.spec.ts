// Movement (step S3b.13; design.md, "Movement"): it never takes a press, and with "reduce motion" on there is none.
// 1. A press in the middle of each movement, on what is moving, does what it says. The movements last ten times as long
//    here, so the press always falls inside one, and a check says that it did.
// 2. What moves away under the pointer, once it went down on it, still gets the press (press.ts); and a second press in the
//    same place, while what the first one set off still moves, is of the same button.
// 3. With the system's "reduce motion" on, every screen is gone through and nothing moves: no animation is started from
//    code, and none of the styles' lasts.
import type { Locator, Page } from '@playwright/test';
import {
  allRecords,
  choose,
  expect,
  openScreen,
  openTab,
  openView,
  pick,
  range,
  row,
  selectedTab,
  settled,
  statCard,
  test,
  turnCard,
} from './fixtures';

const middle = async (el: Locator): Promise<[number, number]> => {
  const box = (await el.boundingBox())!;
  return [box.x + box.width / 2, box.y + box.height / 2];
};
/** What code moves is held where it is now, or goes on from there. */
const hold = (page: Page, still: boolean) =>
  page.evaluate(async (still) => {
    for (const a of document.getAnimations())
      if (a.constructor === Animation && a.playState === (still ? 'running' : 'paused')) a[still ? 'pause' : 'play']();
    await new Promise((drawn) => requestAnimationFrame(drawn));
  }, still);
/**
 * The mouse goes where `el` is seen now and presses, without waiting for it to stand still, as a person does. What moves
 * is held from the look to the press: between the two this test took 25 ms, and what flew by was already something else.
 */
const press = async (page: Page, el: Locator) => {
  await hold(page, true);
  const [x, y] = await middle(el);
  expect(y, 'what is pressed is in the window').toBeLessThan(page.viewportSize()!.height);
  await page.mouse.click(x, y);
  await hold(page, false);
};
/** What code moves now (motion.ts): neither a style's own animation nor its transition. */
const moving = (page: Page) =>
  page.evaluate(
    () => document.getAnimations().filter((a) => a.constructor === Animation && a.playState === 'running').length,
  );
/** Until the page has stopped scrolling. */
const scrolled = async (page: Page) => {
  const at = () => page.evaluate(() => new Promise<number>((r) => setTimeout(() => r(scrollY), 80)));
  let [was, is] = [NaN, await at()];
  while (was !== is) [was, is] = [is, await at()];
};
const inTheMiddle = async (page: Page) => expect(await moving(page), 'something still moves').toBeGreaterThan(0);

test.describe('a press in the middle of a movement', () => {
  /** Every movement of the page's code lasts ten times as long, from the next page opened on. */
  const slowly = (page: Page) =>
    page.addInitScript(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        const { duration, ...rest } = options as KeyframeAnimationOptions;
        return animate.call(this, frames, { ...rest, duration: Number(duration) * 10 });
      };
    });

  test('a section that comes in, a day after another, and what answers a row on the way', async ({ page }) => {
    await slowly(page);
    await openView(page, 'today');
    await press(page, page.locator('#tab-timeline'));
    await expect(page.locator('#view-timeline')).toBeVisible();
    await inTheMiddle(page);
    await press(page, page.getByRole('button', { name: 'New event' }));
    await expect(page.getByRole('textbox', { name: 'What happened' })).toBeVisible();
    await press(page, page.locator('#tab-today'));
    await expect(selectedTab(page)).toHaveAttribute('id', 'tab-today');

    const previous = page.getByRole('button', { name: 'Previous day' });
    await press(page, previous);
    await press(page, previous);
    await inTheMiddle(page);
    await expect(page.locator('#day-eyebrow')).toHaveText('2 days ago');
    await press(page, page.getByRole('button', { name: 'Next day' }));
    await expect(page.locator('#day-eyebrow')).toHaveText('Yesterday');
    const add = page.getByRole('button', { name: 'Add 1: Coffee' });
    const total = row(page, 'Coffee').locator('.tap-total');
    await add.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const before = parseInt((await total.textContent())!);
    await press(page, page.getByRole('button', { name: 'Next day' }).or(add).last());
    await inTheMiddle(page);
    await expect(total).toHaveText(new RegExp(`^${before + 1}`));
  });

  test('two palettes one after the other, and a screen of Settings and back', async ({ page }) => {
    await slowly(page);
    await openView(page, 'settings');
    const palette = (value: string) => page.locator(`#setting-palette label:has(input[value="${value}"])`);
    await press(page, palette('ink-mint'));
    await inTheMiddle(page);
    await press(page, palette('coral-indigo'));
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'coral-indigo');
    await expect(page.locator('#settings-status [data-icon="check"]')).toBeVisible();

    await press(page, page.locator('[data-screen="lists"]'));
    await expect(page.locator('.set-head')).toBeVisible();
    await inTheMiddle(page);
    await press(page, page.locator('.set-head button').first());
    await expect(page.locator('.set-head')).toHaveCount(0);
    await inTheMiddle(page);
    await press(page, page.locator('[data-screen="metrics"]'));
    await expect(page.locator('.set-head h2')).toHaveText('Metrics and categories');
  });

  test('a step of the creator, and back', async ({ page }) => {
    await slowly(page);
    await openView(page, 'today');
    await page.getByRole('button', { name: 'New metric' }).click();
    const d = page.getByRole('dialog');
    await d.getByRole('textbox', { name: 'Name' }).fill('Reading');
    await press(page, d.getByRole('button', { name: 'Create “Reading”' }));
    const amount = page.getByRole('radio', { name: /^Amount/ });
    await expect(amount).toBeAttached();
    await inTheMiddle(page);
    await press(page, d.locator('label').filter({ has: amount }));
    await expect(amount).toBeChecked();
    await press(page, d.getByRole('button', { name: 'Next', exact: true }));
    await expect(d.getByRole('radio', { name: /^Get to/ })).toBeAttached();
    await inTheMiddle(page);
    await press(page, d.getByRole('button', { name: 'Back', exact: true }));
    await expect(amount).toBeChecked();
  });

  /** Sleep's card turned and still, high enough for all of it to be in the window once it is open; and its “All”. */
  const turnedCard = async (page: Page) => {
    await slowly(page);
    await openView(page, 'stats&range=all');
    const all = (await turnCard(page, 'Sleep')).locator('.sc-actions [aria-expanded]');
    await settled(page); // the turn, which is a style's and isn't slowed
    await page.evaluate(() => scrollBy({ top: 300, behavior: 'instant' }));
    return all;
  };

  test('“All” of a card in Stats: closed on the way, and a neighbour turned while it makes room', async ({ page }) => {
    const card = statCard(page, 'Sleep');
    const all = await turnedCard(page);
    await press(page, all);
    await expect(all).toHaveAttribute('aria-expanded', 'true');
    await inTheMiddle(page);
    await press(page, all);
    await expect(all).toHaveAttribute('aria-expanded', 'false');
    await inTheMiddle(page);
    const next = page
      .locator('.statcard')
      .nth(await card.evaluate((el) => [...document.querySelectorAll('.statcard')].indexOf(el) + 1));
    await press(page, next.locator('.sc-turn').first());
    await expect(next).toHaveAttribute('data-turned', 'true');
  });

  test('“See less” pressed while the card still widens: the press is its own though it moves away under the mouse', async ({
    page,
  }) => {
    const all = await turnedCard(page);
    await press(page, all);
    // Down on it, and up a little later, as a hand does: by then it is somewhere else.
    await hold(page, true);
    const [x, y] = await middle(all);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.evaluate(() => {
      for (const a of document.getAnimations())
        if (a.constructor === Animation) a.currentTime = Number(a.currentTime) + 800;
    });
    const under = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x!, y!)?.closest('button')?.textContent,
      [x, y],
    );
    expect(under, 'it has moved away').not.toBe('See less');
    await page.mouse.up();
    await expect(all).toHaveAttribute('aria-expanded', 'false');
    await expect(statCard(page, 'Sleep')).toHaveAttribute('data-turned', 'true');
  });

  test('“All” pressed twice in the same place opens the card and closes it, and never a neighbour that slides in there', async ({
    page,
  }) => {
    const all = await turnedCard(page);
    const at = await middle(all);
    await page.mouse.click(...at);
    await inTheMiddle(page);
    await page.mouse.click(...at);
    await expect(all).toHaveAttribute('aria-expanded', 'false');
    await settled(page);
    await expect(page.locator('.statcard[data-turned]')).toHaveCount(1);
    await expect(page.locator('.statcard[data-open]')).toHaveCount(0);
    // Once nothing moves, a press there is of what is there: the same button, back in its place.
    await page.mouse.click(...at);
    await expect(all).toHaveAttribute('aria-expanded', 'true');
  });

  test('a metric archived: the row under it answers while its room closes, and Undo while it opens', async ({
    page,
  }) => {
    await slowly(page);
    await openView(page, 'today');
    await row(page, 'Water').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await pick(page, 'Options for Water', 'Archive');
    await expect(row(page, 'Water')).toHaveCount(0);
    await inTheMiddle(page);
    await expect(page.locator('.moving-away')).toHaveCount(1); // only a picture: it says nothing and takes no press
    await expect(page.locator('.moving-away')).toHaveAttribute('inert', '');
    const add = page.getByRole('button', { name: 'Add 1: Coffee' });
    const total = row(page, 'Coffee').locator('.tap-total');
    const before = parseInt((await total.textContent())!);
    await press(page, add);
    await expect(total).toHaveText(new RegExp(`^${before + 1}`));
    await press(page, page.getByRole('button', { name: 'Undo: Water as it was' }));
    await expect(row(page, 'Water')).toBeVisible();
    await scrolled(page); // the page goes to the row that is back
    await inTheMiddle(page);
    await press(page, row(page, 'Water').locator('.name'));
    await expect(page.locator('.menu-items')).toContainText('Archive');
    // Once over, the page holds nothing of it.
    await expect(page.locator('.moving-away, .moving-face')).toHaveCount(0, { timeout: 10_000 });
  });

  test('the box of a goal: another goal’s “+1” counts while it opens, and its own button closes it on the way', async ({
    page,
  }) => {
    await slowly(page);
    await openView(page, 'timeline&side=goals');
    const goal = (name: string) => page.locator('article.goal').filter({ has: page.getByRole('heading', { name }) });
    const opener = goal('Run 300 km').locator('.goal-foot [aria-expanded]');
    await press(page, opener);
    await expect(opener).toHaveAttribute('aria-expanded', 'true');
    await inTheMiddle(page);
    await press(page, opener);
    await expect(opener).toHaveAttribute('aria-expanded', 'false');
    await press(page, opener);
    await inTheMiddle(page);
    const plus = goal('Read 24 books').getByRole('button', { name: 'Add 1: Read 24 books' });
    await plus.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await press(page, plus);
    await expect(goal('Read 24 books').locator('.goal-number')).toContainText('12 of 24');
    await expect(opener).toHaveAttribute('aria-expanded', 'false');
  });

  test('a row dragged is where the pointer is, and settles from where it was dropped', async ({ page }) => {
    await slowly(page);
    await openView(page, 'settings&screen=metrics');
    const rows = page
      .locator('#setting-metrics [data-drag-row="category"]')
      .first()
      .locator('[data-drag-row="metric"]');
    const names = await rows.locator('b').allTextContents();
    const first = rows.filter({ hasText: names[0]! });
    await first.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const [x, y] = await middle(first.locator('[data-drag-handle]'));
    const step = (await middle(rows.nth(1)))[1] - (await middle(rows.nth(0)))[1];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + step * 1.6, { steps: 8 });
    expect(Math.abs((await middle(first.locator('[data-drag-handle]')))[1] - (y + step * 1.6))).toBeLessThan(2);
    await page.mouse.up();
    await expect(rows.locator('b')).toHaveText([names[1]!, names[0]!, ...names.slice(2)]);
    await inTheMiddle(page);
    // The one it took the place of moves too, and its menu opens.
    await press(page, page.getByRole('button', { name: `Options for ${names[1]}`, exact: true }));
    await expect(page.locator('.menu-items')).toContainText('Move down');
    await page.keyboard.press('Escape');
    await expect(page.locator('.is-settling')).toHaveCount(0, { timeout: 10_000 });
    expect(await first.evaluate((el) => (el as HTMLElement).style.translate)).toBe('');
  });
});

test.describe('with “reduce motion” on', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('every screen is gone through and nothing moves', async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      const moved = ((window as unknown as { moved: string[] }).moved = [] as string[]);
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        moved.push('animate() on ' + (this.id || this.className));
        return animate.apply(this, args);
      };
      const look = () => {
        for (const a of document.getAnimations()) {
          // What follows the scroll has no time of its own.
          if (a.timeline !== document.timeline || Number(a.effect?.getComputedTiming().duration) <= 1) continue;
          const el = (a.effect as KeyframeEffect).target;
          moved.push(
            `${(a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty} on ${el?.className}`,
          );
        }
      };
      for (const type of ['transitionrun', 'animationstart']) document.addEventListener(type, look, true);
    });
    const still = async (where: string) =>
      expect(await page.evaluate(() => (window as unknown as { moved: string[] }).moved.splice(0)), where).toEqual([]);

    await openView(page, 'today');
    await page.getByRole('button', { name: 'Previous day' }).click();
    await page.getByRole('button', { name: 'Next day' }).click();
    await page.getByRole('button', { name: 'Add 1: Coffee' }).click();
    await still('a day, and the first thing logged on it');
    await row(page, 'Water').locator('.answer [aria-expanded="false"]').click();
    await row(page, 'Water').locator('.row-done').click();
    await pick(page, 'Options for Water', 'Archive');
    await page.getByRole('button', { name: 'Undo: Water as it was' }).click();
    await expect(row(page, 'Water')).toBeVisible();
    await still('a row opened, archived and back');
    await pick(page, 'Options for Water', 'History');
    const d = page.getByRole('dialog');
    await d
      .getByRole('button', { name: /^Undo the change of/ })
      .first()
      .click(); // its second page
    await d.getByRole('button', { name: 'Cancel' }).click();
    await d.getByRole('button', { name: 'Close' }).click();
    await still('History');

    await openTab(page, 'Stats');
    await range(page, 'All').click();
    await allRecords(page, 'Sleep');
    await still('Stats, and a card turned and opened');
    await openTab(page, 'Timeline');
    await page.getByRole('button', { name: 'New event' }).click();
    await still('the Timeline and its form');

    // The other side: a press on “+1”, a box, an item, a goal, open, its card to edit, and the four steps of a new one.
    await page.keyboard.press('Escape');
    await page.getByRole('radio', { name: 'Goals', exact: true }).check();
    const goal = (name: string) => page.locator('article.goal').filter({ has: page.getByRole('heading', { name }) });
    await goal('Read 24 books').getByRole('button', { name: 'Add 1: Read 24 books' }).click();
    await goal('Run 300 km').locator('.goal-foot [aria-expanded="false"]').click();
    await page.keyboard.type('5');
    await page.keyboard.press('Enter');
    await expect(goal('Run 300 km').locator('.goal-box')).toHaveCount(0);
    await goal('Cook a dish from 12 countries').getByRole('checkbox').first().click();
    await pick(page, 'Options for Pay off the car', 'Abandon');
    await page.getByRole('button', { name: /^Undo/ }).click();
    await expect(goal('Pay off the car')).toBeVisible();
    await still('the goals, and writing in them');
    await page.getByRole('button', { name: 'Read 24 books', exact: true }).click();
    await d.getByRole('button', { name: 'Edit', exact: true }).click();
    await d.getByRole('button', { name: /^Why/ }).click();
    await d.getByRole('button', { name: 'Back', exact: true }).click();
    await d.getByRole('button', { name: 'Close', exact: true }).click();
    await still('a goal, open, and the card that edits it');
    await page.getByRole('button', { name: 'New goal' }).click();
    await page.keyboard.type('Paddle');
    await d.getByRole('button', { name: 'Next', exact: true }).click();
    await d.getByRole('radio', { name: /^Add up to a number/ }).check();
    await d.getByRole('textbox', { name: 'Number' }).fill('20');
    await d.getByRole('button', { name: 'Next', exact: true }).click();
    await d.getByRole('button', { name: 'In 6 months' }).click();
    await d.getByRole('button', { name: 'Next', exact: true }).click();
    await d.getByRole('button', { name: 'Add 1: Paddle' }).click();
    await d.getByRole('button', { name: 'Make goal' }).click();
    await expect(goal('Paddle')).toBeVisible();
    await still('making a goal');

    for (const screen of ['metrics', 'lists', 'paused', 'archived', 'deleted', 'export', 'import'] as const)
      await openScreen(page, screen);
    await page.locator('#tab-settings').click();
    await choose(page, 'Colours', /^Ink & mint/);
    await choose(page, 'Light or dark', 'Dark');
    await still('Settings, its screens and another look');

    await openScreen(page, 'metrics');
    await pick(page, 'Options for Water', 'Move up');
    await expect(page.getByRole('button', { name: 'Options for Water', exact: true })).toBeFocused();
    await still('a row moved');
    await page.getByRole('button', { name: 'New metric', exact: true }).click();
    await d.getByRole('textbox', { name: 'Name' }).fill('Reading');
    await d.getByRole('button', { name: 'Create “Reading”' }).click();
    await d.getByRole('radio', { name: /^Yes or no/ }).check();
    await d.getByRole('button', { name: 'Next', exact: true }).click();
    await d.getByRole('button', { name: 'Back', exact: true }).click();
    await still('the steps of the creator');
  });
});
