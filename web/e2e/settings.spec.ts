// Settings: a short first page, and a screen for each list and for the data, each with its address. A reload comes back
// to it, Back and Forward go between it and the first page, and every address Settings had before leads to its place.
import type { Page } from '@playwright/test';
import { SCREENS, choose, expect, openTab, openView, selectedTab, test } from './fixtures';

const line = (page: Page, screen: string) => page.locator(`[data-screen="${screen}"]`);
const title = (page: Page) => page.locator('.set-head h2');
const firstPage = (page: Page) => page.getByRole('heading', { name: 'Settings', exact: true });

/** Each screen's name, which is its line's. */
const NAMES: Record<(typeof SCREENS)[number], string> = {
  metrics: 'Metrics and categories',
  lists: 'Lists',
  paused: 'Paused',
  archived: 'Archived',
  deleted: 'Deleted',
  export: 'Export a copy',
  import: 'Import',
};

test('each line opens its screen; a reload stays there, Back returns to the line, and Forward to the screen', async ({
  page,
}) => {
  test.slow(); // seven screens, each reloaded
  await openView(page, 'settings');
  for (const screen of SCREENS) {
    await line(page, screen).click();
    await expect(title(page)).toHaveText(NAMES[screen]);
    await expect(title(page)).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`#settings&screen=${screen}$`));
    await expect(firstPage(page)).toHaveCount(0);
    await page.reload();
    await expect(title(page)).toHaveText(NAMES[screen]);
    await page.goBack();
    await expect(firstPage(page)).toBeVisible();
    await expect(page).toHaveURL(/#settings$/);
    await expect(line(page, screen)).toBeFocused();
    await page.goForward();
    await expect(title(page)).toHaveText(NAMES[screen]);
    await page.getByRole('button', { name: 'Back to Settings' }).click();
    await expect(line(page, screen)).toBeFocused();
    await expect(page).toHaveURL(/#settings$/);
  }
});

test('the way back pressed twice at once goes back one step only', async ({ page }) => {
  await openView(page, 'today');
  await openView(page, 'settings');
  await line(page, 'lists').click();
  const back = page.getByRole('button', { name: 'Back to Settings' });
  await back.evaluate((button: HTMLElement) => {
    button.click();
    button.click();
    document.getElementById('tab-settings')!.click();
  });
  await expect(page).toHaveURL(/#settings$/);
  await expect(firstPage(page)).toBeVisible();
  await expect(line(page, 'lists')).toBeFocused();
  await page.goForward();
  await expect(title(page)).toHaveText('Lists');
  // Another section pressed before the browser has gone back is the one that opens.
  await back.evaluate((button: HTMLElement) => {
    button.click();
    document.getElementById('tab-today')!.click();
  });
  await expect(page).toHaveURL(/#today$/);
  await expect(page.locator('#view-today')).toBeVisible();
  await expect(page.locator('#view-settings')).toBeHidden();
});

test('the first page comes back where it was left, and a screen opens at its top', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await openView(page, 'settings');
  await line(page, 'archived').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, 500));
  const left = await page.evaluate(() => window.scrollY);
  expect(left).toBeGreaterThan(200);
  await line(page, 'metrics').click();
  await expect(title(page)).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.goBack();
  await expect(line(page, 'metrics')).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(left, -1);
});

test('an address opened straight on a screen: its way back is the first page, which is not a step more', async ({
  page,
}) => {
  await openView(page, 'settings&screen=lists');
  await expect(title(page)).toHaveText('Lists');
  const steps = await page.evaluate(() => history.length);
  await page.getByRole('button', { name: 'Back to Settings' }).click();
  await expect(firstPage(page)).toBeVisible();
  await expect(page).toHaveURL(/#settings$/);
  expect(await page.evaluate(() => history.length)).toBe(steps);
  await expect(line(page, 'lists')).toBeFocused();
});

test('Settings is where it was left from another section; pressed again, it goes to its first page', async ({
  page,
}) => {
  await openView(page, 'settings');
  await line(page, 'metrics').click();
  await openTab(page, 'Log');
  await expect(selectedTab(page)).toHaveText('Log');
  await openTab(page, 'Settings');
  await expect(title(page)).toHaveText('Metrics and categories');
  await openTab(page, 'Settings');
  await expect(firstPage(page)).toBeVisible();
  await expect(page).toHaveURL(/#settings$/);
});

test('the addresses Settings had before lead to their screens, and an unknown one to the first page', async ({
  page,
}) => {
  const before: [string, string][] = [
    ['setting-metrics', 'Metrics and categories'],
    ['setting-lists', 'Lists'],
    ['setting-archived', 'Archived'],
    ['setting-deleted', 'Deleted'],
    ['setting-export', 'Export a copy'],
    ['setting-import', 'Import'],
  ];
  for (const [hash, name] of before) {
    await page.goto('/#' + hash);
    await page.reload();
    await expect(title(page)).toHaveText(name);
  }
  await openView(page, 'settings&screen=nothing');
  await expect(firstPage(page)).toBeVisible();
});

test('on a phone, the archived and the deleted ones share a line and its screen, at either address', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openView(page, 'settings');
  await expect(line(page, 'deleted')).toHaveCount(0);
  await line(page, 'archived').click();
  await expect(title(page)).toHaveText('Archived and deleted');
  await openView(page, 'settings&screen=deleted');
  await expect(title(page)).toHaveText('Archived and deleted');
  await page.getByRole('button', { name: 'Back to Settings' }).click();
  await expect(line(page, 'archived')).toBeFocused();
});

test('with the keyboard: a palette by its arrows, then a line, and back', async ({ page }) => {
  await openView(page, 'settings');
  const palettes = page.getByRole('radiogroup', { name: 'Colours' });
  await palettes.getByRole('radio', { checked: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(palettes.getByRole('radio', { name: 'Coral & indigo' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'coral-indigo');
  await choose(page, 'Colours', 'Blue & violet');
  await line(page, 'paused').focus();
  await page.keyboard.press('Enter');
  await expect(title(page)).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(line(page, 'paused')).toBeFocused();
});

test('the search leaves only what has it in its name, and everything is back once it is empty', async ({ page }) => {
  await openView(page, 'settings&screen=metrics');
  const rows = page.locator('#setting-metrics li');
  const all = await rows.count();
  const search = page.getByRole('searchbox', { name: 'Search your metrics and categories' });
  await search.fill('sleep');
  await expect(rows).toHaveCount(2);
  await expect(page.locator('#setting-metrics .draghandle')).toHaveCount(0);
  await search.press('Escape');
  await expect(rows).toHaveCount(all);
  await search.fill('zzz');
  await page.getByRole('button', { name: 'Clear the search' }).click();
  await expect(rows).toHaveCount(all);
});
