// The reference end-to-end tests of plan step 3.3: what a person does in the app, on the demo's made-up data. They
// are the safety net for the move to React (steps 3.5 and 3.6), so they find things by role and visible text, which
// the new views keep, rather than by the old views' ids and classes.
import {
  TABS,
  choose,
  expect,
  mainChart,
  openView,
  range,
  rowSays,
  selectedTab,
  test,
  turnCard,
  useSettings,
} from './fixtures';

test('every section opens, and the address brings you back to it after a reload', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Sections' });
  for (const { view, name } of TABS) {
    await nav.getByRole('tab', { name, exact: true }).click();
    await expect(selectedTab(page)).toHaveText(name);
    await expect(page).toHaveURL(new RegExp('#' + view + '($|&)'));
  }
  await page.reload();
  await expect(selectedTab(page)).toHaveText('Settings');
});

test('a logged value is saved and still there after a reload', async ({ page }) => {
  await openView(page, 'today');
  const coffee = rowSays(page, 'Coffee');
  const before = Number(await coffee.textContent());
  await page.getByRole('button', { name: 'Add 1: Coffee' }).click();
  await page.getByRole('button', { name: 'Add 1: Coffee' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await page.reload();
  await expect(coffee).toHaveText(String(before + 2));
});

test('Stats charts a metric and shows every metric of the range', async ({ page }) => {
  await openView(page, 'stats');
  await range(page, 'All').click();
  await expect(page).toHaveURL(/range=all/);
  await page.getByRole('combobox', { name: 'Metric to chart' }).selectOption({ label: 'Sleep' });
  await expect(mainChart(page)).toBeVisible();
  await expect(mainChart(page)).toHaveAccessibleName('Sleep, one place at a time');
  await expect(page.getByRole('heading', { name: 'Every metric in this range' })).toBeVisible();
  for (const name of ['Focused study', 'Sleep', 'Anger', 'Sadness']) {
    await expect(page.locator('#stat-cards').getByText(name, { exact: true }).first()).toBeVisible();
  }
  await expect(page.getByRole('heading', { name: 'How your metrics move together' })).toBeVisible();
});

test('behind the cards of Stats are the records: the best days, and the days fully logged in a row', async ({
  page,
}) => {
  await openView(page, 'stats');
  await expect((await turnCard(page, 'Sleep')).getByText('Best day')).toBeVisible();
  await expect((await turnCard(page, 'Logging')).getByText('Fully logged days in a row')).toBeVisible();
});

test('a new timeline event is added and kept', async ({ page }) => {
  await openView(page, 'timeline');
  const title = 'Started learning the cello';
  await page.getByRole('button', { name: 'New event' }).click();
  const form = page.getByRole('dialog', { name: 'New event' });
  await form.getByRole('textbox', { name: 'What happened' }).fill(title);
  await form.getByRole('button', { name: 'Choose tags' }).click();
  const tags = page.getByRole('dialog', { name: 'Tags' });
  await tags.getByRole('button', { name: 'Music' }).click();
  await tags.getByRole('button', { name: 'Close' }).click();
  await form.getByRole('textbox', { name: 'How it affected you' }).fill('Lessons on Thursdays.');
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByText(title)).toBeVisible();
  await page.reload();
  await expect(page.getByText(title)).toBeVisible();
  await expect(page.getByText('Lessons on Thursdays.')).toBeVisible();
});

test('a required answer skipped on purpose is no longer to fill in, after a reload too', async ({ page }) => {
  await openView(page, 'today');
  const head = page.locator('#fill-head');
  await head.click();
  const skip = page
    .getByRole('button', { name: /^Skip .+, \w+/ })
    .or(page.getByRole('button', { name: /^Nothing to add/ }));
  const label = (await skip.first().getAttribute('aria-label'))!;
  const count = await head.textContent();
  await skip.first().click();
  await expect(page.getByRole('button', { name: label, exact: true })).toHaveCount(0);
  await expect(head).not.toHaveText(count!);
  await page.reload();
  await head.click();
  await expect(page.getByRole('button', { name: label, exact: true })).toHaveCount(0);
});

test('the palette and the mode change the page and are kept', async ({ page }) => {
  await openView(page, 'settings');
  const html = page.locator('html');
  await choose(page, 'Light or dark', 'Light');
  await expect(html).toHaveAttribute('data-mode', 'light');
  await choose(page, 'Colours', /Green & amber/);
  await expect(html).toHaveAttribute('data-palette', 'green-amber');
  await page.reload();
  await expect(html).toHaveAttribute('data-mode', 'light');
  await expect(html).toHaveAttribute('data-palette', 'green-amber');
});

test('a dark look is dark from the first frame, before the page’s code runs', async ({ page }) => {
  await useSettings(page, { mode: 'dark' });
  // The page's code never arrives: what shows is index.html and its style sheet, with the look this browser kept.
  await page.route('**/assets/*.js', () => {});
  await page.goto('/', { waitUntil: 'commit' });
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-mode', 'dark');
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const [r = 255, g = 255, b = 255] = (background.match(/\d+/g) ?? []).map(Number);
  expect((r + g + b) / 3, background).toBeLessThan(80);
});

test('a second tab finds the app open in the first, and the first keeps working', async ({ page, context }) => {
  await openView(page, 'today');
  const second = await context.newPage();
  await second.goto('/');
  // It waits a few seconds for the first to let go, as a reload's new page does, then says so.
  await expect(second.getByRole('alert')).toHaveText(/already open in another tab or window/, { timeout: 15_000 });
  await second.close();
  await page.getByRole('button', { name: 'Add 1: Coffee' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
});

test('the developers’ page of parts is not in the built app', async ({ page, request }) => {
  await page.goto('/');
  // The preview answers an address it doesn't have with the app's own page: the parts page's title is never served.
  expect(await (await request.get('/parts.html')).text()).not.toContain('Life Stats: parts');
  const files = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLScriptElement>('script[src]')].map((s) => s.src),
  );
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) expect(await (await request.get(file)).text()).not.toContain('Before it is touched');
});
