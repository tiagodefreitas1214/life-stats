// The menus of the Log with a real mouse, a finger and the keyboard (step S3b.2). A closed one takes no press from the
// first frame, whichever way it closed and whichever way it opened, so a press on what was under it does its own thing.
// The first test is the case it was found in: one metric alone in its category, whose menu covered its whole row. A metric
// has its whole menu from the moment it is made, however it was made and however it is answered.
import type { Locator, Page } from '@playwright/test';
import { categoryMenu, expect, openView, row, selectedTab, test } from './fixtures';

/** The next frame, as a quick hand gets to it: no wait for anything on the page. */
const nextFrame = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))));

/** Where a mouse would press it: its middle, worked out before the presses, so that none waits for the page. */
async function middle(of: Locator): Promise<[number, number]> {
  const box = (await of.boundingBox())!;
  return [box.x + box.width / 2, box.y + box.height / 2];
}

/** The menu that is open: never more than one. */
const opened = (page: Page) => page.locator('.menu-items');
const nameOf = (page: Page, metric: string) => row(page, metric).locator('.name');
/** What the open menu offers and whose it says it is, read at once, with no wait. */
const menuNow = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.menu-items')].map((menu) => ({
      of: menu.querySelector('.menu-title b')!.textContent,
      offers: [...menu.querySelectorAll('button')].map((b) => b.textContent),
    })),
  );

/** A metric's whole menu on a day with nothing logged for it yet. */
const WHOLE = ['Edit', 'History', 'See in Stats', 'Skip: not due, or couldn’t', 'Pause…', 'Archive', 'Delete…'];
const wholeMenuOf = (metric: string) => [{ of: metric, offers: WHOLE }];
const outside = (page: Page) => middle(page.locator('#day-eyebrow'));

test.describe('a new database', () => {
  test.use({ demoDays: null });
  const save = async (page: Page) => {
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toBeHidden();
  };

  for (const how of ['a press outside', 'Escape'] as const)
    test(`one metric alone in its category, whose menu closed with ${how}: on the next frame its name opens the whole menu`, async ({
      page,
    }) => {
      await page.goto('/');
      await page.getByRole('button', { name: 'Exercise', exact: true }).click();
      await save(page);
      const [name, out] = [await middle(nameOf(page, 'Exercise')), await outside(page)];
      await page.mouse.click(...(await middle(page.locator('.cathead h2'))));
      expect((await menuNow(page))[0]!.of).toBe('Body');
      await page.waitForTimeout(400); // open for a while, as when it is read
      // It covers the row it was taken for.
      const under = await page.evaluate(([x, y]) => !!document.elementFromPoint(x!, y!)!.closest('.menu-items'), name);
      expect(under).toBe(true);
      if (how === 'Escape') await page.keyboard.press('Escape');
      else await page.mouse.click(...out);
      await nextFrame(page);
      await page.mouse.click(...name);
      expect(await menuNow(page)).toEqual(wholeMenuOf('Exercise'));
    });

  for (const [answer, template] of [
    ['Yes or no', 'Exercise'],
    ['Amount', 'Sleep'],
    ['Rating', 'Mood'],
    ['Levels', 'Alcohol'],
  ] as const)
    test(`from the welcome screen, a template and a metric of your own answered with ${answer}: the whole menu at once`, async ({
      page,
    }) => {
      await page.goto('/');
      await page.getByRole('button', { name: template, exact: true }).click();
      await save(page);
      await page.mouse.click(...(await middle(nameOf(page, template))));
      expect(await menuNow(page)).toEqual(wholeMenuOf(template));
      await page.keyboard.press('Escape');
    });
});

test('made from the Log, from Settings and from a category’s menu, with each answer, and from a template: the whole menu at once', async ({
  page,
}) => {
  test.slow(); // sixteen metrics made one after another
  await openView(page, 'today');
  const dialog = page.getByRole('dialog');
  /** By the first word of the metric's name. */
  const ways: Record<string, () => Promise<unknown>> = {
    Log: () => page.getByRole('button', { name: 'New metric' }).first().click(),
    Settings: async () => {
      await openView(page, 'settings');
      await page.locator('#setting-metrics').getByRole('button', { name: 'New metric', exact: true }).click();
    },
    Category: async () => (await categoryMenu(page, 'Mood')).getByRole('button', { name: 'New metric here' }).click(),
  };
  const made = async (name: string) => {
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toBeHidden();
    if ((await selectedTab(page).getAttribute('id')) !== 'tab-today') {
      await page.locator('#tab-today').click();
      // The section has slid in: until step S3b.13 a press on the way is lost.
      await page.waitForFunction(() => !document.documentElement.matches(':active-view-transition'));
    }
    await nameOf(page, name).scrollIntoViewIfNeeded();
    await page.mouse.click(...(await middle(nameOf(page, name))));
    expect(await menuNow(page), name).toEqual(wholeMenuOf(name));
    await page.keyboard.press('Escape');
  };
  for (const [way, open] of Object.entries(ways))
    for (const answer of ['Yes or no', 'Amount', 'Rating', 'Levels']) {
      const name = `${way}, ${answer}`;
      await open();
      await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
      await page.keyboard.press('Enter');
      await dialog.getByRole('radio', { name: new RegExp('^' + answer) }).check();
      for (const screen of ['What do you want to achieve?', 'Preview and save']) {
        await dialog.getByRole('button', { name: 'Next' }).click();
        await expect(dialog.getByRole('heading', { name: screen })).toBeVisible();
      }
      await made(name);
    }
  for (const template of ['Exercise', 'Alcohol']) {
    if (await row(page, template).count()) continue;
    await ways.Category!();
    await dialog.getByRole('button', { name: new RegExp(`^${template}`) }).click();
    await made(template);
  }
});

test('a menu that opened upwards, closed either way: on the next frame what was under it can be pressed', async ({
  page,
}) => {
  await openView(page, 'today');
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  const column = page.locator('.cats-column').last().locator('.metric');
  const last = column.last();
  for (const how of ['a press outside', 'Escape']) {
    await page.mouse.click(...(await middle(last.locator('.name'))));
    await expect(page.locator('.menu-items[data-up]')).toBeVisible();
    await page.waitForTimeout(400);
    // A metric whose name it covers, above the one it is of; and somewhere with nothing under it.
    const covered = await column.evaluateAll((rows) =>
      rows
        .map((r) => ({
          name: r.querySelector('.name')!.textContent,
          box: r.querySelector('.name')!.getBoundingClientRect(),
        }))
        .map(({ name, box }) => ({
          name,
          at: [box.left + box.width / 2, box.top + box.height / 2] as [number, number],
        }))
        .filter(({ at }) => !!document.elementFromPoint(at[0], at[1])?.closest('.menu-items')),
    );
    expect(covered.length, 'it covers a row').toBeGreaterThan(0);
    const { name, at } = covered.at(-1)!;
    if (how === 'Escape') await page.keyboard.press('Escape');
    else await page.mouse.click(4, 450);
    await nextFrame(page);
    await page.mouse.click(...at);
    expect(
      (await menuNow(page)).map((m) => m.of),
      how,
    ).toEqual([name]);
    await page.keyboard.press('Escape');
  }
});

test('from one metric’s menu straight to the next one’s, by their names and by their “⋯”', async ({ page }) => {
  await openView(page, 'today');
  await page.setViewportSize({ width: 1280, height: 1400 }); // each opens downwards, over the rows after it
  const rows = page.locator('.cats-column').first().locator('.metric');
  const [first, second] = [rows.nth(0), rows.nth(1)];
  const [one, two] = [await first.locator('.name').innerText(), await second.locator('.name').innerText()];
  const dots = (r: Locator) => middle(r.locator('.menu-dots'));
  const [ofFirst, ofSecond] = [await dots(first), await dots(second)];
  // Opened by its "⋯", at the right; the next one's name is at the left, in view.
  await page.mouse.click(...ofFirst);
  expect((await menuNow(page)).map((m) => m.of)).toEqual([one]);
  await page.mouse.click(...(await middle(second.locator('.name'))));
  expect((await menuNow(page)).map((m) => m.of)).toEqual([two]);
  await page.mouse.click(...(await middle(first.locator('.name'))));
  expect((await menuNow(page)).map((m) => m.of)).toEqual([one]);
  await page.mouse.click(...ofSecond);
  expect((await menuNow(page)).map((m) => m.of)).toEqual([two]);
  // Pressed again, it closes.
  await page.mouse.click(...ofSecond);
  expect(await menuNow(page)).toEqual([]);
});

test('with a mouse the “⋯” shows on the row or the line pointed at, in a place kept for it: nothing moves', async ({
  page,
}) => {
  await openView(page, 'today');
  const water = row(page, 'Water');
  await water.scrollIntoViewIfNeeded();
  const places = () =>
    water.evaluate((r) => [...r.querySelectorAll('*')].map((el) => JSON.stringify(el.getBoundingClientRect())));
  const dots = water.locator('.dots');
  await page.mouse.move(2, 500);
  await expect(dots).toHaveCSS('opacity', '0');
  const before = await places();
  await page.mouse.move(...(await middle(water.locator('.name'))));
  await expect(dots).toHaveCSS('opacity', '1');
  expect(await places()).toEqual(before);
  // Its menu opens under it, to its left, and never over the name nor the line of what it is about.
  await page.mouse.click(...(await middle(dots)));
  const [menu, name, end] = [
    (await opened(page).boundingBox())!,
    (await water.locator('.words').boundingBox())!,
    (await dots.boundingBox())!,
  ];
  expect(menu.y >= name.y + name.height || menu.y + menu.height <= name.y).toBe(true);
  expect(Math.abs(menu.x + menu.width - (end.x + end.width))).toBeLessThan(8);
  // Open, it stays in view wherever the mouse is.
  await page.mouse.move(2, 500);
  await expect(dots).toHaveCSS('opacity', '1');
  await page.keyboard.press('Escape');

  const line = page.locator('.cathead').first();
  await expect(line.locator('.dots')).toHaveCSS('opacity', '0');
  await line.hover();
  await expect(line.locator('.dots')).toHaveCSS('opacity', '1');
});

test('with the keyboard: one stop for the menu of a closed row, by its name, and the “⋯” of an open one', async ({
  page,
}) => {
  await openView(page, 'today');
  const water = row(page, 'Water');
  const name = water.getByRole('button', { name: 'Options for Water' });
  await expect(name).toHaveCount(1);
  await name.focus();
  await expect(water.locator('.dots')).toHaveCSS('opacity', '1');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(water.getByRole('button', { name: 'Edit' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(opened(page)).toHaveCount(0);
  await expect(name).toBeFocused();
  await page.keyboard.press('Tab'); // past the "⋯", which is the mouse's
  await expect(water.locator('.answer button')).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(water).toHaveClass(/is-open/);
  const dots = water.locator('.dots').getByRole('button', { name: 'Options for Water' });
  await dots.focus();
  await page.keyboard.press('Enter');
  expect((await menuNow(page)).map((m) => m.of)).toEqual(['Water']);
  // Esc closes the menu alone, then the row.
  await page.keyboard.press('Escape');
  await expect(opened(page)).toHaveCount(0);
  await expect(water).toHaveClass(/is-open/);
  await expect(dots).toBeFocused();
  // The focus going past its last choice closes it.
  await page.keyboard.press('Enter');
  const choices = await opened(page).getByRole('button').count();
  for (let i = 0; i < choices; i++) await page.keyboard.press('Tab');
  await expect(water.getByRole('button', { name: 'Delete…' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(opened(page)).toHaveCount(0);
});

test('“Put its metrics in order” opens Settings on that category, and “See in Stats” the metric, with Back to the Log', async ({
  page,
}) => {
  await openView(page, 'today');
  await (await categoryMenu(page, 'Mood')).getByRole('button', { name: 'Put its metrics in order' }).click();
  await expect(selectedTab(page)).toHaveAttribute('id', 'tab-settings');
  const group = page.locator('.metriclist', { has: page.getByText('Mood', { exact: true }) }).first();
  await expect(group).toBeInViewport();
  await expect(group.locator('[data-move]:focus')).toHaveCount(1);

  await page.locator('#tab-today').click();
  await nameOf(page, 'Water').click();
  await row(page, 'Water').getByRole('button', { name: 'See in Stats' }).click();
  await expect(selectedTab(page)).toHaveAttribute('id', 'tab-stats');
  await expect(page.locator('#chart-panel')).toContainText('Water');
  await page.goBack();
  await expect(selectedTab(page)).toHaveAttribute('id', 'tab-today');
  await expect(row(page, 'Water')).toBeInViewport();
});

test('what folds away takes no press either, from the first frame', async ({ page }) => {
  await openView(page, 'stats');
  const table = page.locator('#chart-table');
  await table.scrollIntoViewIfNeeded();
  await table.locator('summary').click();
  await expect(table.locator('tbody tr').first()).toBeVisible();
  await page.waitForTimeout(400);
  const first = await middle(table.locator('tbody tr').first());
  await table.locator('summary').click();
  await nextFrame(page);
  const over = await page.evaluate(
    ([x, y]) => !!document.elementFromPoint(x!, y!)?.closest('#chart-table table'),
    first,
  );
  expect(over).toBe(false);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('there is no “⋯”: the name opens the menu, inside the window, and a touch outside closes it', async ({
    page,
  }) => {
    await openView(page, 'today');
    await expect(page.locator('.dots').first()).toBeHidden();
    await nameOf(page, 'Water').tap();
    expect(await menuNow(page)).toEqual(wholeMenuOf('Water'));
    const box = (await opened(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await page.locator('#day-eyebrow').tap({ force: true });
    await expect(opened(page)).toHaveCount(0);
    await (await categoryMenu(page, 'Mood')).getByRole('button', { name: 'Change name and colour' }).tap();
    await expect(page.getByRole('dialog', { name: 'Change name and colour' })).toBeVisible();
  });
});
