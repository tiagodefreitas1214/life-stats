// Pausing in the real page, on the demo (step 5.11a): from a card's menu, with the keyboard, how long or its two days,
// then the card greyed with "Paused until" and Resume, at 390 px with nothing sideways; a category from its
// head; everything from Settings → Metrics, resumed from the Log. Each is said in a message with Undo.
import type { Page } from '@playwright/test';
import { categoryMenu, expect, inDays, openScreen, openTab, openView, test } from './fixtures';

const card = (page: Page, name: string) =>
  page.locator('.metric').filter({ has: page.getByText(name, { exact: true }) });
const notice = (page: Page) => page.locator('.noticebar');

test('a card paused from its menu with the keyboard: greyed, "Paused until"; Resume, then Undo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openView(page, 'today');
  const water = card(page, 'Water');
  await water.getByLabel('Options for Water').focus();
  await page.keyboard.press('Enter');
  await water.getByRole('button', { name: 'Pause…' }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Pause Water' });
  await expect(dialog).toContainText('goals and streaks neither add nor break');
  // It opens on a week; with the last day in three days, it comes back the day after it.
  await expect(dialog.getByRole('button', { name: 'A week' })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('textbox', { name: 'Until' }).fill(inDays(3));
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'A week' })).toHaveAttribute('aria-pressed', 'false');
  await expect(dialog).toContainText(new RegExp(`It comes back by itself on \\w+,? ${Number(inDays(4).slice(-2))} `));
  await dialog.getByRole('button', { name: 'Pause' }).press('Enter');
  await expect(dialog).toBeHidden();
  await expect(water).toHaveClass(/is-paused/);
  await expect(water).toContainText('Paused until');
  await expect(notice(page)).toContainText('Water is paused until');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  // Resume, at once; Undo puts the pause back as it was.
  await water.getByRole('button', { name: 'Resume Water' }).click();
  await expect(water).not.toHaveClass(/is-paused/);
  await expect(notice(page)).toContainText('Water is resumed: from today it is asked for again.');
  await notice(page).getByRole('button', { name: 'Undo the resume' }).click();
  await expect(water).toHaveClass(/is-paused/);
  await page.reload();
  await expect(card(page, 'Water')).toContainText('Paused until');
});

test('a category paused from its head, everything from Settings; Resume everything on the Log', async ({ page }) => {
  await openView(page, 'today');
  await (await categoryMenu(page, 'Mood')).getByRole('button', { name: 'Pause its metrics…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Pause the category Mood' });
  await expect(dialog).toContainText(/This pauses \d+ metrics in use\./);
  await dialog.getByRole('button', { name: 'Until I resume' }).click();
  await expect(dialog).toContainText('It lasts until you press “Resume”.');
  await dialog.getByRole('button', { name: 'Pause' }).click();
  await expect(notice(page)).toContainText(/metrics of Mood are paused until resumed\./);
  const mood = await categoryMenu(page, 'Mood');
  await expect(mood.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();

  await openScreen(page, 'paused');
  await expect(page.locator('#setting-paused .set-row')).toHaveCount(6);
  await page.locator('#view-settings').getByRole('button', { name: 'Pause everything…' }).click();
  await page.getByRole('dialog', { name: 'Pause everything' }).getByRole('button', { name: 'Pause' }).click();
  await expect(notice(page)).toContainText(/were already paused on some of those days/);

  await openTab(page, 'Log');
  await expect(page.locator('.metric:not(.is-paused)')).toHaveCount(0);
  await page.locator('#view-today').getByRole('button', { name: 'Resume everything' }).click();
  await expect(notice(page)).toContainText(/metrics are resumed from today\./);
  await expect(page.locator('.metric.is-paused')).toHaveCount(0);
});
