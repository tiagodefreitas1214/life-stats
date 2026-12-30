// The Timeline (step S3b.10): its one form, beside the events on a laptop and a sheet on a phone; an event deleted at
// once with Undo; the search and the one row of tags; the sheet of the tags; and a month's numbers, which open into the
// whole table.
import type { Page } from '@playwright/test';
import { answer, expect, loaded, openView, question, selectedTab, test } from './fixtures';

const form = (page: Page) => page.getByRole('dialog');
const event = (page: Page, title: string) =>
  page.locator('article.event').filter({ has: page.getByRole('heading', { name: title }) });
const options = (page: Page, title: string) => page.getByRole('button', { name: 'Options for ' + title });
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('on a laptop the form stands beside the events, which can still be read and used', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openView(page, 'timeline');
  await page.getByRole('button', { name: 'New event' }).click();
  const box = (await form(page).boundingBox())!;
  const first = (await page.locator('article.event').first().boundingBox())!;
  expect(box.x, 'the form starts where the events end').toBeGreaterThanOrEqual(first.x + first.width);
  await form(page).getByRole('textbox', { name: 'What happened' }).fill('Half a title');

  // Nothing behind it is off: a month's numbers open, and the form keeps what was typed.
  await page.locator('button.ev-strip').first().click();
  await expect(page.locator('table.monthsum')).toBeVisible();
  await expect(form(page).getByRole('textbox', { name: 'What happened' })).toHaveValue('Half a title');

  // Another event's Edit asks first; keeping what was typed leaves the form as it was.
  const other = page.locator('article.event').first();
  const title = (await other.getByRole('heading').textContent())!;
  const edit = async () => {
    await options(page, title).click();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
  };
  await edit();
  await answer(page, 'Keep editing');
  await expect(form(page).getByRole('textbox', { name: 'What happened' })).toHaveValue('Half a title');
  await edit();
  await answer(page, 'Discard');
  await expect(page.getByRole('dialog', { name: 'Edit event' })).toBeVisible();
  await expect(form(page).getByRole('textbox', { name: 'What happened' })).toHaveValue(title);
});

test.describe('on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('the form is a sheet, opened and filled by finger, and closing it asks first', async ({ page }) => {
    // With a step of the page's own behind it: from the first one, Back leaves the page itself.
    await openView(page, 'stats');
    await page.goto('/#timeline');
    await page.getByRole('button', { name: 'New event' }).tap();
    await expect(page.locator('dialog.sheet[open]')).toBeVisible();
    await form(page).getByRole('textbox', { name: 'What happened' }).fill('Swimming');
    await form(page).getByRole('button', { name: 'Close' }).tap();
    await expect(question(page)).toBeVisible();
    await question(page).getByRole('button', { name: 'Keep editing' }).tap();
    // The tags are the next page of the same sheet, and Back is the way to its first one.
    await form(page).getByRole('button', { name: 'Choose tags' }).tap();
    await form(page).getByRole('button', { name: 'Health' }).tap();
    await page.goBack();
    await expect(form(page).getByRole('textbox', { name: 'What happened' })).toHaveValue('Swimming');
    await expect(form(page).getByRole('group', { name: 'Tags' })).toContainText('Health');
    await form(page).getByRole('button', { name: 'Add', exact: true }).tap();
    await expect(event(page, 'Swimming')).toContainText('Health');
    expect(await sideways(page)).toBe(0);
  });
});

test('an event deleted goes at once, and Undo brings it back as it was, after a reload too', async ({ page }) => {
  await openView(page, 'timeline');
  const all = page.locator('article.event');
  const titles = await all.getByRole('heading').allTextContents();
  const words = await all.nth(1).innerText();
  await options(page, titles[1]!).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(event(page, titles[1]!)).toHaveCount(0); // no question: it can be undone
  await page.locator('.noticebar').getByRole('button').first().click();
  await expect(event(page, titles[1]!)).toBeVisible();
  await expect(options(page, titles[1]!)).toBeFocused();
  await page.reload();
  await loaded(page, 'timeline');
  expect(await all.getByRole('heading').allTextContents()).toEqual(titles);
  expect(await all.nth(1).innerText()).toBe(words);

  // And without an Undo it stays gone.
  await options(page, titles[1]!).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(event(page, titles[1]!)).toHaveCount(0);
  await page.reload();
  await loaded(page, 'timeline');
  await expect(all.first()).toBeVisible();
  await expect(event(page, titles[1]!)).toHaveCount(0);
});

test('the tags are one row at 390 px, which slides by itself and never moves the page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openView(page, 'timeline');
  const tags = page.getByRole('group', { name: 'Show events with these tags' });
  const chips = await tags.getByRole('button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().top));
  expect(new Set(chips.map(Math.round)).size, 'one row').toBe(1);
  expect(await sideways(page)).toBe(0);
  // Measured once it stands: the section is still sliding into place when its data has loaded.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
  const before = (await page.locator('article.event').first().boundingBox())!.y;
  await tags.getByRole('button', { name: 'Health' }).click();
  await expect(page.getByRole('status').filter({ hasText: /^\d+ events? of \d+$/ })).toBeVisible();
  // The count has its place kept, so the events don't move when it shows.
  expect((await page.locator('article.event').first().boundingBox())!.y).toBeCloseTo(before, 0);
  await tags.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: / of / })).toHaveCount(0);
});

test('a tag of one’s own: made from the search, given another name, and deleted with Undo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openView(page, 'timeline');
  await page.getByRole('button', { name: 'New event' }).click();
  const panel = page.getByRole('dialog', { name: 'New event' });
  await panel.getByRole('textbox', { name: 'What happened' }).fill('Planted tomatoes');
  await panel.getByRole('button', { name: 'Choose tags' }).click();
  const tags = page.locator('dialog.sheet[open]'); // over the panel, which keeps what was typed
  await tags.getByRole('searchbox').fill('Garden');
  await tags.getByRole('radio', { name: 'Green' }).check({ force: true });
  await tags.getByRole('button', { name: 'Create “Garden”' }).click();
  await expect(tags.getByRole('button', { name: 'Garden', exact: true })).toBeFocused();
  await expect(tags.getByRole('button', { name: 'Garden', exact: true })).toBeInViewport();

  // Its menu is whole over the sheet, and Escape closes it alone.
  await tags.getByRole('button', { name: 'Options for Garden' }).click();
  await expect(page.locator('.menu-items')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu-items')).toHaveCount(0);
  await expect(tags).toBeVisible();
  await tags.getByRole('button', { name: 'Options for Garden' }).click();
  await page.getByRole('button', { name: 'Name and colour' }).click();
  await tags.getByRole('textbox', { name: 'Name' }).fill('Allotment');
  await tags.getByRole('button', { name: 'Save' }).click();
  await expect(tags.getByRole('button', { name: 'Allotment', exact: true })).toBeFocused();
  await tags.getByRole('button', { name: 'Close' }).click();
  await expect(panel.getByRole('button', { name: 'Choose tags' })).toBeFocused();
  await panel.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(event(page, 'Planted tomatoes')).toContainText('Allotment');

  await page.getByRole('button', { name: 'New event' }).click();
  await panel.getByRole('button', { name: 'Choose tags' }).click();
  await tags.getByRole('button', { name: 'Options for Allotment' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(tags.getByText('Deleted Allotment. It came off 1 event.')).toBeVisible();
  await expect(event(page, 'Planted tomatoes')).not.toContainText('Allotment');
  await tags.getByRole('button', { name: /^Undo/ }).click();
  await expect(tags.getByRole('button', { name: 'Allotment', exact: true })).toBeFocused();
  await tags.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(event(page, 'Planted tomatoes')).toContainText('Allotment');
});

test('an event leads to its month in Stats', async ({ page }) => {
  await openView(page, 'timeline');
  const month = page.locator('.ev-month').first();
  const title = (await month.locator('h3').textContent())!;
  await month
    .getByRole('button', { name: /^Options for / })
    .first()
    .click();
  await page.getByRole('button', { name: 'See that month in Stats' }).click();
  await expect(selectedTab(page)).toHaveText('Stats');
  await expect(page.locator('#view-stats')).toContainText(title);
});
