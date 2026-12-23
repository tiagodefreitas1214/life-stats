// The Stats tab in the real page, on the demo: the range, the charted metrics and the correlation panel's lag are
// kept in the address, so a reload comes back to them; a card charts its metric; a day in the table opens in the Log.
import { expect, openView, selectedTab, test } from './fixtures';

test('the range, the charted metrics and the lag survive a reload', async ({ page }) => {
  await openView(page, 'stats');
  await page.getByRole('button', { name: '3 months', exact: true }).click();
  await expect(page).toHaveURL(/#stats&range=3m&metric=/);

  // A metric's key is its id, made anew in each database: the address holds the ids.
  const card = page.locator('.statcard').filter({ has: page.getByText('Steps', { exact: true }) });
  const steps = await card.getAttribute('data-key');
  await card.click();
  await expect(page.getByRole('img', { name: /^Steps, / })).toBeVisible();
  const second = page.getByRole('combobox', { name: 'Second metric to compare with' });
  await second.selectOption({ label: 'Sleep' });
  const sleep = await second.inputValue();
  await expect(page.locator('#chart svg:not(.icon)')).toHaveCount(2);
  await page.getByRole('button', { name: 'Month', exact: true }).click();
  await page.getByRole('group', { name: 'Compare' }).getByRole('button', { name: 'Next day' }).click();
  const place = `#stats&range=3m&metric=${steps}&compare=${sleep}&gran=month&lag=1`;
  await expect(page).toHaveURL((url) => url.hash === place);

  await page.reload();
  await expect(page.getByRole('button', { name: '3 months', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Month', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('combobox', { name: 'Metric to chart' })).toHaveValue(steps ?? '');
  await expect(page.locator('#chart svg:not(.icon)')).toHaveCount(2);
  const lag = page.getByRole('group', { name: 'Compare' });
  await expect(lag.getByRole('button', { name: 'Next day' })).toHaveAttribute('aria-pressed', 'true');
});

test('a day in Everything logged opens on the Log tab', async ({ page }) => {
  await openView(page, 'stats');
  await page.locator('#log tbody tr.row').first().click();
  await expect(selectedTab(page)).toHaveText('Log');
  await expect(page.locator('#day-eyebrow')).toHaveText(/Today|Yesterday|days ago$/);
});
