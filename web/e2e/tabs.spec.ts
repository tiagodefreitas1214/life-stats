// The bar with the sections in the real page (design.md, "Navigation and layout"): a tab list as a keyboard and screen
// reader user meets it (WAI-ARIA tabs pattern), at the top on a laptop with Settings as a gear apart and at the bottom
// on a phone, always in view; and what became of the buttons of Records and Missing data.
import type { Page } from '@playwright/test';
import { TABS, choose, expect, loaded, openTab, openView, selectedTab, test } from './fixtures';

const bar = (page: Page) => page.getByRole('navigation', { name: 'Sections' });
const boxOf = async (page: Page, css: string) => (await page.locator(css).boundingBox())!;

test('the app opens on the Log, and the sections are a named tab list, each tied to its panel', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#view-today')).toBeVisible();
  const list = bar(page).getByRole('tablist', { name: 'Sections' });
  await expect(list.getByRole('tab')).toHaveText(TABS.map((t) => t.name));
  await expect(selectedTab(page)).toHaveText('Log');
  for (const { view, name } of TABS) {
    const tab = list.getByRole('tab', { name, exact: true });
    const panelId = await tab.getAttribute('aria-controls');
    expect(panelId).toBe('view-' + view);
    const panel = page.locator('#' + panelId);
    await expect(panel).toHaveRole('tabpanel');
    await expect(panel).toHaveAttribute('aria-labelledby', (await tab.getAttribute('id')) ?? '');
  }
});

test('only the open section is in the Tab order, and only its panel is shown', async ({ page }) => {
  await openView(page, 'timeline');
  const tabs = page.getByRole('tab');
  await expect(tabs.and(page.locator('[tabindex="0"]'))).toHaveText(['Timeline']);
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Timeline');
  await expect(page.getByRole('tabpanel')).toHaveCount(1); // the hidden ones are out of the accessibility tree
  await expect(page.getByRole('tabpanel')).toHaveAttribute('id', 'view-timeline');
});

test('the arrow keys, Home and End move between sections and open them', async ({ page }) => {
  await openView(page, 'today');
  await page.getByRole('tab', { name: 'Log' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(selectedTab(page)).toHaveText('Stats');
  await expect(page.getByRole('tab', { name: 'Stats' })).toBeFocused();
  await expect(page).toHaveURL(/#stats($|&)/);
  await page.keyboard.press('End');
  await expect(selectedTab(page)).toHaveText('Settings');
  await page.keyboard.press('ArrowRight');
  await expect(selectedTab(page)).toHaveText('Log');
  await expect(page.getByRole('tab', { name: 'Log' })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(selectedTab(page)).toHaveText('Settings');
  await page.keyboard.press('Home');
  await expect(selectedTab(page)).toHaveText('Log');
  await expect(page.locator('#view-today')).toBeVisible();
});

test('Records opens from its link in Stats, which stays chosen; its old address still leads to it', async ({
  page,
}) => {
  await openView(page, 'stats');
  await page.getByRole('button', { name: 'Records', exact: true }).click();
  await expect(page.getByRole('tabpanel', { name: 'Records' })).toBeVisible();
  await expect(selectedTab(page)).toHaveText('Stats');
  await expect(page).toHaveURL(/#records$/);
  await page.reload();
  await loaded(page, 'records');
  await expect(page.getByRole('heading', { name: 'Records' })).toBeVisible();
  await expect(selectedTab(page)).toHaveText('Stats');
  await openTab(page, 'Stats');
  await expect(page.getByRole('heading', { name: 'Stats', exact: true })).toBeVisible();
});

test('the address of Missing data opens the Log on its days to fill in', async ({ page }) => {
  await page.goto('/#missing');
  await page.reload();
  await loaded(page);
  await expect(selectedTab(page)).toHaveText('Log');
  await expect(page.locator('#fill-head')).toHaveAttribute('aria-expanded', 'true');
  await expect(page).toHaveURL(/#today$/);
});

test('on a laptop the bar is at the top and stays there; Settings is a gear apart', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openView(page, 'stats');
  const pill = await boxOf(page, '.tabs-pill');
  expect(pill.x + pill.width / 2).toBeCloseTo(
    (await page.evaluate(() => document.documentElement.clientWidth)) / 2,
    -1,
  );
  const gear = await boxOf(page, '#tab-settings');
  expect(gear.x).toBeGreaterThan(pill.x + pill.width + 44);
  await expect(page.locator('#tab-settings .tab-word')).toBeHidden();
  await expect(page.getByRole('tab', { name: 'Settings' })).toBeVisible(); // it still has its name

  await page.evaluate(() => window.scrollTo(0, 1500));
  expect((await boxOf(page, '.tabs-pill')).y).toBeCloseTo(pill.y, 0);
  // The range sticks right under it, and what the page scrolls to isn't left behind either.
  const top = await boxOf(page, '.topbar');
  expect((await boxOf(page, '.rangebar')).y).toBeGreaterThanOrEqual(top.y + top.height);
});

for (const width of [360, 390]) {
  test(`on a phone of ${width} px the bar is at the bottom, an icon and a word each, and hides nothing`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 740 });
    await openView(page, 'today');
    const nav = page.locator('.tabs');
    const at = (await nav.boundingBox())!;
    expect(at.x).toBeGreaterThanOrEqual(0);
    expect(at.x + at.width).toBeLessThanOrEqual(width);
    expect(at.y + at.height).toBeGreaterThan(740 - 12);
    for (const { view, name } of TABS) {
      const box = await boxOf(page, '#tab-' + view);
      expect(box.width, name).toBeGreaterThanOrEqual(44);
      expect(box.height, name).toBeGreaterThanOrEqual(44);
      await expect(page.locator('#tab-' + view).getByText(name, { exact: true })).toBeVisible();
    }

    // Always in view, and at the end of the page the last thing is above it.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const now = (await nav.boundingBox())!;
    expect(now.y).toBeCloseTo(at.y, 0);
    const last = (await page.locator('#view-today').boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(now.y);

    // A control that takes the focus is never left under it.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('#metrics .catfold').first().focus();
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      const under = await page.evaluate(() => {
        const box = document.activeElement!.getBoundingClientRect();
        return box.bottom - document.querySelector('.tabs')!.getBoundingClientRect().top;
      });
      expect(under, `Tab ${i + 1}`).toBeLessThanOrEqual(0);
    }
  });
}

/** The buttons whose word is cut, on two lines or over its neighbour's place. */
const cut = (page: Page) =>
  page.locator('.tabs button').evaluateAll((buttons) =>
    buttons
      .filter((b) => {
        const word = b.querySelector('.tab-word')!.getBoundingClientRect();
        const box = b.getBoundingClientRect();
        return word.left < box.left || word.right > box.right || word.height > 24 || box.width < 44;
      })
      .map((b) => b.textContent),
  );

for (const [language, profile] of [
  ['English', 'Profile'],
  ['Español', 'Perfil'],
] as const) {
  test(`on a phone of 360 px every word fits with the large text, and a fifth section has its place, in ${language}`, async ({
    page,
  }) => {
    await openView(page, 'settings');
    if (language !== 'English') await choose(page, 'Language', language);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.evaluate(() => document.documentElement.setAttribute('data-text-size', 'large'));
    expect(await cut(page)).toEqual([]);

    // Profile's place, at the usual size: a fifth button like the others, as it will come.
    await page.evaluate((word) => {
      document.documentElement.setAttribute('data-text-size', 'normal');
      const button = document.querySelector('#tab-timeline')!.cloneNode(true) as HTMLElement;
      button.id = 'tab-profile';
      button.querySelector('.tab-word')!.textContent = word;
      document.querySelector('.tabs-pill')!.append(button);
    }, profile);
    await expect(page.locator('.tabs button')).toHaveCount(5);
    expect(await cut(page)).toEqual([]);
  });
}
