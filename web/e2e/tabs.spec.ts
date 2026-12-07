// The tab bar as a keyboard and screen reader user meets it (WAI-ARIA tabs pattern, plan step 3.5), in the real page.
import { TABS, expect, openView, selectedTab, test } from './fixtures';

test('the sections are a named tab list, each tab tied to its panel', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Sections' });
  const list = nav.getByRole('tablist', { name: 'Sections' });
  await expect(list.getByRole('tab')).toHaveText(TABS.map((t) => t.name));
  for (const { view, name } of TABS) {
    const tab = list.getByRole('tab', { name, exact: true });
    const panelId = await tab.getAttribute('aria-controls');
    expect(panelId).toBe('view-' + view);
    const panel = page.locator('#' + panelId);
    await expect(panel).toHaveRole('tabpanel');
    await expect(panel).toHaveAttribute('aria-labelledby', (await tab.getAttribute('id')) ?? '');
  }
});

test('only the open tab is in the Tab order, and only its panel is shown', async ({ page }) => {
  await openView(page, 'records');
  const tabs = page.getByRole('tab');
  await expect(tabs.and(page.locator('[tabindex="0"]'))).toHaveText(['Records']);
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Records');
  await expect(page.getByRole('tabpanel')).toHaveCount(1); // the hidden ones are out of the accessibility tree
  await expect(page.getByRole('tabpanel')).toHaveAttribute('id', 'view-records');
});

test('the arrow keys, Home and End move between tabs and open them', async ({ page }) => {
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
