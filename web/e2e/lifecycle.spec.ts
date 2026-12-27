// Archive, delete and restore in the real page, on the demo (steps 5.6a, 5.9b): archive is done at once from a card's
// menu and said in a message with Undo; a delete asks twice (what goes, then the name typed), and offers "Archive
// instead". A metric deleted while Stats charts it, compares it, explains it in a pair and names it in the address
// leaves every tab clean; restored, every value is back. A category is archived and deleted with its metrics, and
// comes back with exactly those.
import type { Page } from '@playwright/test';
import {
  allRecords,
  expect,
  mainChart,
  openScreen,
  openTab as tab,
  openView,
  range,
  statCard,
  TABS,
  test,
  turnCard,
} from './fixtures';

/** Every card boundary that says something failed. */
const failed = (page: Page) => page.locator('[data-boundary]');

/** Energy's numbers over all time, on its card and behind it: what a value lost or changed would change. */
async function energyNumbers(page: Page) {
  await tab(page, 'Stats');
  await range(page, 'All').click();
  const card = statCard(page, 'Energy');
  const stats = await card.locator('.sc-front :is(.sc-value, .sc-quiet, .sc-how)').allTextContents();
  const back = await allRecords(page, 'Energy');
  const records = await back.locator('.sc-records > div').allTextContents();
  await back.getByRole('button', { name: 'Energy, back to this range' }).click();
  expect(records.length).toBeGreaterThan(3);
  return { stats, records };
}

test('Energy deleted while charted, compared and paired: every tab opens clean; restored, every value is back', async ({
  page,
}) => {
  test.slow(); // every view, before the delete, after it and after the restore
  await openView(page, 'stats');
  const before = await energyNumbers(page);
  const energy = (await statCard(page, 'Energy').getAttribute('data-key'))!;
  await (await turnCard(page, 'Energy')).getByRole('button', { name: 'Chart it' }).click();
  const second = page.getByRole('combobox', { name: 'Second metric to compare with' });
  await second.selectOption({ label: 'Sleep' });
  await page.locator('details.allpairs > summary').click();
  await page.locator('#corr-matrix .corrcell:not(.thin)[aria-label*="Energy"]').first().click();
  await expect(page).toHaveURL(new RegExp(`metric=${energy}.*pair=[^&]*${energy}`));
  const address = new URL(page.url()).hash;

  await tab(page, 'Log');
  const card = page.locator('#card-' + energy);
  await card.getByLabel('Options for Energy').click();
  await card.getByRole('button', { name: 'Delete…' }).click();
  const ask = page.getByRole('dialog', { name: 'Delete Energy?' });
  await expect(ask).toContainText('This goes, and is erased for good on');
  await expect(ask.locator('.del-list li').first()).toHaveText(/^Energy: \d+ values on \d+ days$/);
  await ask.getByRole('button', { name: 'Continue to delete…' }).click();
  const forGood = page.getByRole('dialog', { name: 'Delete Energy for good?' });
  const remove = forGood.getByRole('button', { name: 'Delete', exact: true });
  await expect(remove).toBeDisabled();
  await forGood.getByRole('textbox', { name: 'Type the metric’s name to delete it.' }).fill('Energ');
  await expect(remove).toBeDisabled(); // only the name as shown
  await expect(card).toBeVisible();
  await forGood.getByRole('textbox').fill('Energy');
  await remove.click();
  await expect(forGood).toBeHidden();
  await expect(card).toHaveCount(0);
  await expect(page.locator('.noticebar')).toContainText(/Deleted Energy: erased for good on \d+ \w+, unless/);
  await page.getByRole('button', { name: 'Close the message' }).click();

  for (const t of TABS) {
    await tab(page, t.name);
    await expect(failed(page)).toHaveCount(0);
  }
  await tab(page, 'Stats');
  await expect((await turnCard(page, 'Sleep')).getByRole('term').first()).toBeVisible();
  await expect(failed(page)).toHaveCount(0);
  await tab(page, 'Stats'); // still on all time, where the demo has days with nothing logged
  await page.locator('#range-nothing').getByRole('button', { name: 'Days to fill in' }).click();
  await expect(page.locator('#fill-head')).toHaveAttribute('aria-expanded', 'true');
  await expect(failed(page)).toHaveCount(0);
  await tab(page, 'Stats');
  await expect(statCard(page, 'Energy')).toHaveCount(0);
  await expect(mainChart(page)).toBeVisible();
  expect(page.url()).not.toContain(energy);

  // The old address, as a bookmark would open it: Energy is left out.
  await page.goto('/' + address);
  await page.reload();
  await expect(mainChart(page)).toBeVisible();
  await expect(failed(page)).toHaveCount(0);
  expect(page.url()).not.toContain(energy);

  await openScreen(page, 'deleted');
  const deleted = page.locator('#setting-deleted');
  await expect(deleted).toContainText(/Energy\s*Erased for good on \d+ \w+/);
  await deleted.getByRole('button', { name: 'Restore Energy' }).click();
  await expect(page.locator('#setting-deleted')).toHaveCount(0);
  await expect(page.locator('.noticebar')).toContainText('Energy is back, with every value.');
  expect(await energyNumbers(page)).toEqual(before);
  await tab(page, 'Log');
  await expect(page.locator('#card-' + energy)).toBeVisible();
});

test('archived from its card: off the Log, marked and last in Stats, marked in the Timeline; Undo brings it back', async ({
  page,
}) => {
  await openView(page, 'today');
  const card = page.locator('#metrics .metric').filter({ has: page.getByText('Water', { exact: true }) });
  await card.getByLabel('Options for Water').click();
  await card.getByRole('button', { name: 'Archive' }).click();
  await expect(card).toHaveCount(0);
  const undo = page.getByRole('button', { name: 'Undo: Water as it was' });
  await expect(undo).toBeFocused();

  await tab(page, 'Stats');
  await expect(statCard(page, 'Water').locator('.statemark')).toHaveText('Archived');
  await expect(page.locator('#stat-cards > section').last()).toContainText('Water');
  await expect((await turnCard(page, 'Water')).getByRole('term').first()).toBeVisible(); // its records stay
  await tab(page, 'Timeline');
  await page.locator('#view-timeline button.ev-strip').first().click();
  await expect(
    page
      .locator('#view-timeline tr')
      .filter({ has: page.getByText('Water', { exact: true }) })
      .first(),
  ).toContainText('Archived');
  await openScreen(page, 'archived');
  await expect(page.locator('#setting-archived')).toContainText('Water');

  await undo.click();
  await expect(page.locator('.noticebar')).toContainText('Water is back on the Log.');
  await expect(page.locator('#setting-archived')).toHaveCount(0);
  await tab(page, 'Log');
  await expect(
    page.locator('#metrics .metric').filter({ has: page.getByText('Water', { exact: true }) }),
  ).toBeVisible();
});

test('the delete question: Cancel and Esc delete nothing; "Archive instead" archives; for an archived one it is not offered', async ({
  page,
}) => {
  await openView(page, 'today');
  const card = page.locator('#metrics .metric').filter({ has: page.getByText('Water', { exact: true }) });
  const ask = page.getByRole('dialog', { name: 'Delete Water?' });
  const openAsk = async () => {
    await card.getByLabel('Options for Water').click();
    await card.getByRole('button', { name: 'Delete…' }).click();
    await expect(ask).toBeVisible();
  };
  await openAsk();
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(ask).toBeHidden();
  await openAsk();
  await page.keyboard.press('Escape');
  await expect(ask).toBeHidden();
  await openAsk();
  await ask.getByRole('button', { name: 'Continue to delete…' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await ask.getByRole('button', { name: 'Archive instead' }).click();
  await expect(ask).toBeHidden();
  await expect(card).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo: Water as it was' })).toBeFocused();

  await openScreen(page, 'deleted');
  await expect(page.getByText(/^Nothing is deleted\./)).toBeVisible();
  await openScreen(page, 'archived');
  const archived = page.locator('#setting-archived');
  await expect(archived).toContainText('Water');
  await archived.getByRole('button', { name: 'Delete Water' }).click();
  await expect(ask).toBeVisible();
  await expect(ask.getByRole('button', { name: 'Archive instead' })).toHaveCount(0);
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(archived).toContainText('Water');
});

test('a category archived with its metrics and back; deleted after its name is typed, and restored with them', async ({
  page,
}) => {
  await openView(page, 'settings&screen=metrics');
  const mood = ['Satisfaction & peace', 'Happiness & enjoyment', 'Stress', 'Energy', 'Anger', 'Sadness'];
  await page.getByRole('button', { name: 'Archive the category Mood' }).click();
  await expect(page.locator('.noticebar')).toContainText('Archived the category Mood with its 6 metrics');
  await openScreen(page, 'archived');
  const archived = page.locator('#setting-archived');
  await expect(archived.locator('.cathead-set')).toContainText('Mood');
  await tab(page, 'Log');
  for (const name of mood) await expect(page.locator('#metrics').getByText(name, { exact: true })).toHaveCount(0);
  await tab(page, 'Settings'); // where it was left: on "Archived"
  await archived.getByRole('button', { name: 'Unarchive the category Mood' }).click();
  await expect(page.locator('.noticebar')).toContainText('The category Mood is back, with its 6 metrics.');
  await expect(page.locator('#setting-archived')).toHaveCount(0);

  await openScreen(page, 'metrics');
  await page.getByRole('button', { name: 'Delete the category Home' }).click();
  const ask = page.getByRole('dialog', { name: 'Delete Home?' });
  await expect(ask.locator('.del-list li').first()).toContainText(/^Home: 2 metrics, \d+ values on \d+ days/);
  await expect(ask).toContainText('Tidied up, Changed the sheets');
  await expect(ask).toContainText('To keep a metric, move it to another category first.');
  await ask.getByRole('button', { name: 'Continue to delete…' }).click();
  const forGood = page.getByRole('dialog', { name: 'Delete Home for good?' });
  await forGood.getByRole('textbox', { name: 'Type the category’s name to delete it and its 2 metrics.' }).fill('Home');
  await forGood.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('.noticebar')).toContainText(
    /The category Home and its 2 metrics will be erased for good on \d+ \w+\./,
  );
  await openScreen(page, 'deleted');
  const deleted = page.locator('#setting-deleted');
  await expect(deleted.locator('.cathead-set')).toContainText('Home');
  await expect(deleted).toContainText('Tidied up');
  await page.reload(); // stored, and nothing is erased before its day
  await deleted.getByRole('button', { name: 'Restore the category Home' }).click();
  await expect(page.locator('.noticebar')).toContainText('The category Home is back, with its 2 metrics.');
  await tab(page, 'Log');
  const home = page.locator('#metrics .cat').filter({ has: page.locator('.cathead', { hasText: 'Home' }) });
  await expect(home.getByText('Tidied up', { exact: true })).toBeVisible();
  await expect(home.getByText('Changed the sheets', { exact: true })).toBeVisible();
});

test('a metric deleted from its Settings row, from its editor and from its card: its category and the others stay (5.14a)', async ({
  page,
}) => {
  await openView(page, 'today');
  const body = page
    .locator('#metrics section.cat')
    .filter({ has: page.locator('.cathead', { hasText: 'Body & health' }) });
  const card = (name: string) =>
    page.locator('#metrics .metric').filter({ has: page.getByText(name, { exact: true }) });
  await expect(body.locator('.metric').first()).toBeVisible();
  const names = await body.locator('.metric .name').allTextContents();
  const [fromSettings, fromEditor, fromCard] = names.slice(-3) as [string, string, string];
  /** The two questions answered: what goes, then the name typed. */
  const confirmDelete = async (name: string) => {
    await page
      .getByRole('dialog', { name: `Delete ${name}?` })
      .getByRole('button', { name: 'Continue to delete…' })
      .click();
    const forGood = page.getByRole('dialog', { name: `Delete ${name} for good?` });
    await forGood.getByRole('textbox').fill(name);
    await forGood.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.locator('.noticebar')).toContainText(`Deleted ${name}: erased for good on`);
  };

  await card(fromCard).getByLabel(`Options for ${fromCard}`).click();
  await card(fromCard).getByRole('button', { name: 'Delete…' }).click();
  await confirmDelete(fromCard);

  await card(fromEditor).getByLabel(`Options for ${fromEditor}`).click();
  await card(fromEditor).getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete…' }).click();
  await confirmDelete(fromEditor);

  await openScreen(page, 'metrics');
  await page
    .locator('#setting-metrics')
    .getByRole('button', { name: `Delete ${fromSettings}`, exact: true })
    .click();
  await confirmDelete(fromSettings);
  await openScreen(page, 'deleted');
  const deleted = page.locator('#setting-deleted');
  for (const name of [fromSettings, fromEditor, fromCard]) await expect(deleted).toContainText(name);

  await tab(page, 'Log');
  await expect(body.locator('.metric .name')).toHaveText(names.slice(0, -3));
  await page.reload();
  await expect(body.locator('.metric .name')).toHaveText(names.slice(0, -3));
  await expect(failed(page)).toHaveCount(0);
});
