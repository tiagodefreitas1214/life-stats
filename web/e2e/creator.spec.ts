// The creator in the real page, on the demo: one metric of each answer, made in four screens from the end of the Log,
// shows on the Log with its own control, in Stats, in Records and in Settings → Metrics, and stays after a reload. The
// keyboard can do all of it, and Escape asks before closing with something typed.
import type { Locator, Page } from '@playwright/test';
import { expect, openView, test } from './fixtures';

const dialog = (page: Page) => page.getByRole('dialog');
const next = (page: Page) => dialog(page).getByRole('button', { name: 'Next', exact: true }).click();

/** A metric made in the creator: its name, its answer, its details on screen 2 and its goal on screen 3. */
async function create(
  page: Page,
  name: string,
  answer: RegExp,
  details: (d: Locator) => Promise<void> = async () => {},
  goal: (d: Locator) => Promise<void> = async () => {},
) {
  await page.getByRole('button', { name: '+ New metric' }).click();
  const d = dialog(page);
  await d.getByRole('textbox', { name: 'Name' }).fill(name);
  await d.getByRole('button', { name: `Create “${name}”` }).click();
  await expect(d.getByRole('heading', { name: 'How will you answer each day?' })).toBeFocused();
  await d.getByRole('radio', { name: answer }).check();
  await details(d);
  await next(page);
  await expect(d.getByRole('heading', { name: 'Do you have a goal?' })).toBeVisible();
  await goal(d);
  await next(page);
  await expect(d.getByRole('heading', { name: 'Preview and save' })).toBeVisible();
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(d).toBeHidden();
}

/** The Log card of a metric, by its name. */
const card = (page: Page, name: string) =>
  page.locator('[id^="card-"]').filter({ has: page.getByText(name, { exact: true }) });
const buttons = (group: Locator) => group.getByRole('button').allTextContents();

test('one metric of each answer: made from the Log, then on the Log, in Stats, in Records and in Settings', async ({
  page,
}) => {
  test.slow(); // four metrics, four screens each, then four tabs
  await openView(page, 'today');
  await create(
    page,
    'Meditated',
    /^Yes \/ no/,
    (d) => d.getByRole('textbox', { name: 'Word for yes' }).fill('Sat'),
    (d) => d.getByRole('radio', { name: /^Number of days/ }).check(),
  );
  await create(
    page,
    'Pages read',
    /^Amount/,
    (d) => d.getByRole('textbox', { name: 'Unit' }).fill('pages'),
    async (d) => {
      await d.getByRole('radio', { name: /^Reach/ }).check();
      await d.getByRole('textbox', { name: 'Goal' }).fill('20');
    },
  );
  await create(page, 'Calm', /^Rating/, async (d) => {
    await d.getByRole('textbox', { name: 'Lowest', exact: true }).fill('1');
    await d.getByRole('textbox', { name: 'Highest', exact: true }).fill('5');
    await d.getByRole('textbox', { name: 'Step', exact: true }).fill('1');
  });
  await create(page, 'Noise', /^Levels/, undefined, (d) => d.getByRole('radio', { name: /^Stay under/ }).check());

  // The Log: each with its own control, and a value logged on one of them.
  expect(await buttons(card(page, 'Meditated').getByRole('group', { name: 'Meditated' }))).toEqual(['Sat', 'Not done']);
  await expect(card(page, 'Pages read').getByRole('textbox', { name: 'Pages read' })).toBeVisible();
  await expect(card(page, 'Pages read')).toContainText('goal 20 pages or more');
  expect(await buttons(card(page, 'Calm').getByRole('group', { name: 'Calm' }))).toEqual(['1', '2', '3', '4', '5']);
  expect(await buttons(card(page, 'Noise').getByRole('group', { name: 'Noise' }))).toEqual([
    'None',
    'Low',
    'Moderate',
    'High',
  ]);
  await card(page, 'Calm').getByRole('button', { name: '4', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved for' })).toBeVisible();

  await page.reload();
  await expect(card(page, 'Calm').getByRole('button', { name: '4', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  const names = ['Meditated', 'Pages read', 'Calm', 'Noise'];
  await openView(page, 'stats');
  for (const name of names) {
    await expect(page.locator('.statcard').filter({ has: page.getByText(name, { exact: true }) })).toHaveCount(1);
  }
  await openView(page, 'records');
  for (const name of names) {
    await expect(page.locator('.rec').filter({ has: page.getByText(name, { exact: true }) })).toHaveCount(1);
  }
  await openView(page, 'settings');
  const list = page.locator('#setting-metrics');
  for (const name of names) await expect(list.getByText(name, { exact: true })).toBeVisible();
  await expect(list).toContainText('Amount (pages) · Goal: 20 pages or more a day');
});

test('the keyboard makes a metric from Settings; Escape asks before closing with something typed', async ({ page }) => {
  await openView(page, 'settings');
  await page.locator('#setting-metrics').getByRole('button', { name: '+ New metric' }).click();
  const d = dialog(page);
  const name = d.getByRole('textbox', { name: 'Name' });
  await expect(name).toBeFocused();
  await page.keyboard.type('Stretched');

  let asked = '';
  page.once('dialog', (question) => {
    asked = question.message();
    void question.dismiss();
  });
  await page.keyboard.press('Escape');
  await expect.poll(() => asked).toBe('Close without saving what you typed?');
  await expect(d).toBeVisible();

  await page.keyboard.press('Enter'); // the name box's Enter goes on, like "Create"
  await expect(d.getByRole('heading', { name: 'How will you answer each day?' })).toBeFocused();
  await page.keyboard.press('Tab'); // the first answer
  await page.keyboard.press('Space');
  await expect(d.getByRole('radio', { name: /^Yes \/ no/ })).toBeChecked();
  await next(page);
  await next(page);
  await d.getByRole('button', { name: 'Save', exact: true }).press('Enter');
  await expect(d).toBeHidden();
  await expect(page.locator('#setting-metrics').getByText('Stretched', { exact: true })).toBeVisible();
});

test('Escape with nothing typed closes at once', async ({ page }) => {
  await openView(page, 'today');
  await page.getByRole('button', { name: '+ New metric' }).click();
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
});

/** A day `n` days before today, as the page's date input takes it. */
function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-');
}

test('a rating’s range changed from a past day: what changes is said before saving, and the Log uses it', async ({
  page,
}) => {
  await openView(page, 'today');
  const energy = card(page, 'Energy');
  await energy.getByLabel('Options for Energy').click();
  await energy.getByRole('button', { name: 'Edit', exact: true }).click();
  const d = dialog(page);
  await expect(d.getByRole('heading', { name: 'Preview and save' })).toBeVisible();
  await expect(d).toContainText('Nothing has changed yet.');

  await d.getByRole('button', { name: '2 Answer' }).click();
  await d.getByRole('textbox', { name: 'Highest', exact: true }).fill('20');
  await d.getByRole('button', { name: '4 Save' }).click();
  await d.getByRole('radio', { name: 'A day' }).check();
  await d.getByLabel('The day it applies from').fill(daysAgo(10));

  // The demo logs Energy on 0 to 10 since halfway: the days from the one picked keep their range, with a mark.
  const changes = d.locator('.ed-changes');
  await expect(changes).toContainText(/\d+ days? from .+ (was|were) logged on 0 to 10\./);
  await expect(changes).toContainText('The goal average 6 or more a week becomes average 12 or more a week');
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(d).toBeHidden();

  await expect(energy.getByRole('slider', { name: 'Energy' })).toHaveAttribute('max', '20');
  await page.reload();
  await expect(energy.getByRole('slider', { name: 'Energy' })).toHaveAttribute('max', '20');
});
