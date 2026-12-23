// Archive, delete and restore in the real page, on the demo (step 5.6a): each done at once from a card's menu and said
// in a message with Undo; a metric deleted while Stats charts it, compares it, explains it in a pair and names it in
// the address leaves every tab clean; restored, every value is back.
import type { Page } from '@playwright/test';
import { expect, openView, TABS, test } from './fixtures';

/** A Stats card by its metric's name. */
const statCard = (page: Page, name: string) =>
  page.locator('.statcard').filter({ has: page.getByText(name, { exact: true }) });
/** Open a tab from the tab bar, as a person would. */
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click();
/** Every card boundary that says something failed. */
const failed = (page: Page) => page.locator('[data-boundary]');

/** Energy's numbers over all time, in Stats and in Records: what a value lost or changed would change. */
async function energyNumbers(page: Page) {
  await tab(page, 'Stats');
  await page.locator('#presets button', { hasText: 'All time' }).click();
  const stats = await statCard(page, 'Energy').locator('.sc-value, .sc-sub').allTextContents();
  await tab(page, 'Records');
  const records = await page
    .locator('.rec')
    .filter({ has: page.getByText('Energy', { exact: true }) })
    .textContent();
  return { stats, records };
}

test('Energy deleted while charted, compared and paired: every tab opens clean; restored, every value is back', async ({
  page,
}) => {
  await openView(page, 'stats');
  const before = await energyNumbers(page);
  await tab(page, 'Stats');
  const energy = (await statCard(page, 'Energy').getAttribute('data-key'))!;
  await statCard(page, 'Energy').click();
  const second = page.getByRole('combobox', { name: 'Second metric to compare with' });
  await second.selectOption({ label: 'Sleep' });
  await page.locator('details.allpairs > summary').click();
  await page.locator('#corr-matrix .corrcell:not(.thin)[aria-label*="Energy"]').first().click();
  await expect(page).toHaveURL(new RegExp(`metric=${energy}.*pair=[^&]*${energy}`));
  const address = new URL(page.url()).hash;

  await tab(page, 'Log');
  const card = page.locator('#card-' + energy);
  await card.getByLabel('Options for Energy').click();
  await card.getByRole('button', { name: 'Delete' }).click();
  await expect(card).toHaveCount(0);
  await expect(page.locator('.noticebar')).toContainText('Deleted Energy. Every value is kept');
  await page.getByRole('button', { name: 'Close the message' }).click();

  for (const t of TABS) {
    await tab(page, t.name);
    await expect(failed(page)).toHaveCount(0);
  }
  await tab(page, 'Stats');
  await expect(statCard(page, 'Energy')).toHaveCount(0);
  await expect(page.locator('#chart svg').first()).toBeVisible();
  expect(page.url()).not.toContain(energy);

  // The old address, as a bookmark would open it: Energy is left out.
  await page.goto('/' + address);
  await page.reload();
  await expect(page.locator('#chart svg').first()).toBeVisible();
  await expect(failed(page)).toHaveCount(0);
  expect(page.url()).not.toContain(energy);

  await tab(page, 'Settings');
  const deleted = page.locator('#setting-deleted');
  await expect(deleted).toContainText('Energy');
  await deleted.getByRole('button', { name: 'Restore Energy' }).click();
  await expect(page.locator('#setting-deleted')).toHaveCount(0);
  await expect(page.locator('.noticebar')).toContainText('Energy is back, with every value.');
  expect(await energyNumbers(page)).toEqual(before);
  await tab(page, 'Log');
  await expect(page.locator('#card-' + energy)).toBeVisible();
});

test('archived from its card: off the Log, marked in Stats, Records and the Timeline; Undo brings it back', async ({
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
  await tab(page, 'Records');
  await expect(page.locator('.rec').filter({ has: page.getByText('Water', { exact: true }) })).toContainText(
    'Archived',
  );
  await tab(page, 'Timeline');
  await expect(
    page
      .locator('tr')
      .filter({ has: page.getByText('Water', { exact: true }) })
      .first(),
  ).toContainText('Archived');
  await tab(page, 'Settings');
  await expect(page.locator('#setting-archived')).toContainText('Water');

  await undo.click();
  await expect(page.locator('.noticebar')).toContainText('Water is back on the Log.');
  await expect(page.locator('#setting-archived')).toHaveCount(0);
  await tab(page, 'Log');
  await expect(
    page.locator('#metrics .metric').filter({ has: page.getByText('Water', { exact: true }) }),
  ).toBeVisible();
});

test('a deleted metric asked to be erased: what goes, the name typed, the day it happens; cancelled, it stays', async ({
  page,
}) => {
  await openView(page, 'today');
  const card = page.locator('#metrics .metric').filter({ has: page.getByText('Water', { exact: true }) });
  await card.getByLabel('Options for Water').click();
  await card.getByRole('button', { name: 'Delete' }).click();
  await tab(page, 'Settings');
  const row = page.locator('#setting-deleted li').filter({ hasText: 'Water' });
  await row.getByRole('button', { name: 'Erase Water for good' }).click();
  const ask = page.getByRole('group', { name: 'Erase Water for good?' });
  await expect(ask).toContainText(/It removes everything logged for it, \d+ days: \d+ values, with/);
  const erase = ask.getByRole('button', { name: 'Erase in 7 days' });
  await expect(erase).toBeDisabled();
  await ask.getByRole('textbox', { name: 'Type Water to confirm' }).fill('Water');
  await erase.click();
  await expect(row).toContainText(/Erased on \d+ \w+, unless you cancel it/);
  await expect(page.locator('.noticebar')).toContainText('Water will be erased on');
  await page.reload(); // the request is stored, and nothing is erased before its day
  await expect(row).toContainText(/Erased on/);
  await row.getByRole('button', { name: 'Cancel the erase of Water' }).click();
  await expect(row).toContainText(/Deleted \d+ \w+/);
  await row.getByRole('button', { name: 'Restore Water' }).click();
  await tab(page, 'Log');
  await expect(
    page.locator('#metrics .metric').filter({ has: page.getByText('Water', { exact: true }) }),
  ).toBeVisible();
});
