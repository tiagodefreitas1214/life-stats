// A menu is always seen whole (step S3b.16; design.md, "Menus"). Every menu of the Log, of Timeline, of the year goals and of Settings is
// opened with its row at the top, in the middle and at the bottom of the window, in six windows: every choice is inside
// it, nothing stands over one, and on a laptop the menu is never over the name of what it is about. Then the last choice
// of a row in the middle is pressed with a real mouse or a finger. In a window lower than the menu itself, the last choice
// in view is cut in half. Where each one goes, with thousands of made-up rows: src/parts/menuPlace.test.ts.
import type { Page } from '@playwright/test';
import { expect, openScreen, openView, pick, row, test, unfoldAll } from './fixtures';

const WINDOWS = [
  [1920, 950],
  [1536, 730],
  [1366, 650],
  [1280, 800],
  [390, 844],
  [360, 640],
] as const;

/** Every menu on the page, by each of its ways in, at each place its row can be scrolled to: how many, and what is wrong. */
const everyMenu = (page: Page) =>
  page.evaluate(async () => {
    const wrong: string[] = [];
    let opened = 0;
    const openers = [
      ...document.querySelectorAll<HTMLElement>('button[aria-expanded]:is(.namebtn, .menu-dots)'),
    ].filter((b) => b.getClientRects().length);
    const inside = (r: DOMRect) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
    for (const opener of openers)
      for (const block of ['start', 'center', 'end'] as const) {
        opener.scrollIntoView({ block, behavior: 'instant' });
        opener.click();
        await Promise.resolve();
        const menus = [...document.querySelectorAll<HTMLElement>('.menu-items')];
        const what = `${opener.title}, ${opener.className.includes('dots') ? '⋯' : 'name'}, ${block}`;
        const menu = menus[0];
        if (!menu || menus.length > 1) {
          wrong.push(`${what}: ${menus.length} menus`);
          continue;
        }
        opened++;
        for (const el of [menu, menu.closest('dialog')]) el?.getAnimations().forEach((a) => a.finish());
        for (const choice of menu.querySelectorAll('button')) {
          const box = choice.getBoundingClientRect();
          const under = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          if (!inside(box) || !choice.contains(under)) wrong.push(`${what}: “${choice.textContent}” can’t be pressed`);
        }
        if (menu.scrollHeight > menu.clientHeight) wrong.push(`${what}: it scrolls`);
        if (!menu.closest('dialog')) {
          const [m, name] = [menu.getBoundingClientRect(), nameOf(opener)];
          if (m.left < name.right && m.right > name.left && m.top < name.bottom && m.bottom > name.top)
            wrong.push(`${what}: over its name`);
        }
        opener.click();
        await Promise.resolve();
      }
    return { opened, wrong };

    /** The name as it is written: its box can be as wide as the row. */
    function nameOf(opener: HTMLElement): DOMRect {
      const row = opener.closest('.metric, .cathead, .dayhead, .event, .goal, .goal-row, .set-row')!;
      const written = document.createRange();
      written.selectNodeContents(row.querySelector('.name, .goal-name, h2, h3, .ev-title, .ev-text, b')!);
      return written.getBoundingClientRect();
    }
  });

/** In each of the six windows, after `go` has opened what holds them. */
async function inEveryWindow(page: Page, atLeast: number, go: () => Promise<unknown>) {
  for (const [width, height] of WINDOWS) {
    await page.setViewportSize({ width, height });
    await go();
    const { opened, wrong } = await everyMenu(page);
    expect(wrong, `${width} × ${height}`).toEqual([]);
    expect(opened, `${width} × ${height}`).toBeGreaterThanOrEqual(atLeast * 3);
  }
}

test('every menu of the Log, wherever its row is: each metric’s, each category’s and the day’s', async ({ page }) => {
  test.setTimeout(120_000);
  await openView(page, 'today');
  await inEveryWindow(page, 23 + 5 + 1, () => unfoldAll(page));
});

test('every menu of Timeline', async ({ page }) => {
  await openView(page, 'timeline');
  await inEveryWindow(page, 5, () => expect(page.locator('.event').first()).toBeVisible());
});

test('every menu of the year goals, of each group; and the one of a goal, open', async ({ page }) => {
  test.setTimeout(120_000);
  await openView(page, 'timeline&side=goals');
  await page.getByRole('button', { name: /^Abandoned/ }).click();
  await inEveryWindow(page, 16, () => expect(page.locator('.goal-row').last()).toBeVisible());
  for (const name of ['Read 24 books', 'Paint every room', 'Cook 5 new dishes', 'Learn 1,000 words of Italian']) {
    await page.getByRole('button', { name, exact: true }).click();
    const sheet = page.getByRole('dialog', { name });
    for (const [width, height] of WINDOWS) {
      await page.setViewportSize({ width, height });
      await sheet.getByRole('button', { name: 'Options for ' + name }).click();
      const choices = sheet.locator('.menu-items button');
      for (const choice of await choices.all()) await expect(choice).toBeInViewport({ ratio: 1 });
      expect(await choices.count(), name).toBeGreaterThan(1);
      await page.keyboard.press('Escape');
      await expect(choices).toHaveCount(0);
    }
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
  }
});

test('every menu of Settings: metrics, categories, lists and what is archived', async ({ page }) => {
  test.setTimeout(120_000);
  const drawn = () => expect(page.locator('.set-row').first()).toBeVisible();
  await openScreen(page, 'metrics');
  await inEveryWindow(page, 23 + 5, drawn);

  await openScreen(page, 'lists');
  await page.getByRole('button', { name: 'New list' }).first().click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('textbox', { name: 'Name' }).fill('Morning');
  await sheet.getByRole('button', { name: /^(Create|Save|Add)/ }).click();
  await expect(sheet).toBeHidden();
  await inEveryWindow(page, 1, drawn);
});

test('what is archived has whole menus too; and a menu opened while the one before is still saved stays open', async ({
  page,
}) => {
  await openView(page, 'today');
  await pick(page, 'Options for Water', 'Archive');
  await pick(page, 'Options for the category Mood', 'Archive with its metrics');
  await expect(page.getByRole('button', { name: 'Undo: the category Mood as it was' })).toBeVisible();
  await openScreen(page, 'archived');
  await inEveryWindow(page, 3, () => expect(page.locator('.set-row').first()).toBeVisible());
});

test('“Delete…” of a row in the middle of each window, pressed as a person does', async ({ page }) => {
  await openView(page, 'today');
  for (const [width, height] of WINDOWS) {
    await page.setViewportSize({ width, height });
    const name = row(page, 'Sleep').locator('.name');
    await name.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await name.click();
    const box = (await page.locator('.menu-items').getByRole('button', { name: 'Delete…' }).boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByRole('dialog', { name: /Delete/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

test('a window lower than the menu itself cuts the last choice in view in half, and the rest is one scroll away', async ({
  page,
}) => {
  await openView(page, 'today');
  for (const [width, height] of [
    [1000, 330],
    [360, 330],
  ] as const) {
    await page.setViewportSize({ width, height });
    await row(page, 'Sleep').locator('.name').click();
    const menu = page.locator('.menu-items');
    const cut = await menu.evaluate((el) => {
      const end = el.getBoundingClientRect().bottom;
      return [...el.querySelectorAll('button')]
        .map((b) => b.getBoundingClientRect())
        .filter((b) => b.top < end && b.bottom > end)
        .map((b) => (end - b.top) / b.height);
    });
    expect(cut).toHaveLength(1);
    expect(cut[0]).toBeGreaterThan(0.4);
    expect(cut[0]).toBeLessThan(0.6);
    await menu.hover();
    await page.mouse.wheel(0, 600);
    await expect(menu.getByRole('button', { name: 'Delete…' })).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
  }
});
