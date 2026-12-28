// The views that screenshots.spec.ts saves for CI: every view, the creator's screens, the editor's and History, on the
// demo's made-up data, and the four palettes they are drawn in.
import type { Page } from '@playwright/test';
import { SCREENS, TABS, expect, inPart, openView, useSettings } from './fixtures';

export const PALETTES = ['blue-violet', 'coral-indigo', 'green-amber', 'ink-mint'] as const;
export const MODES = ['light', 'dark'] as const;

/** Choose a palette and a mode on the Settings tab; the rest stays at the defaults a new database starts with. */
export async function useLook(page: Page, palette: string, mode: string, more: Record<string, string> = {}) {
  await useSettings(page, { palette, mode, ...more });
}

/** Open each view in turn (or the ones named), Stats on its 3-month range, and hand it over once it has loaded. */
export async function forEachView(
  page: Page,
  picture: (view: string) => Promise<void>,
  views: readonly string[] = TABS.map((v) => v.view),
) {
  for (const view of views) {
    await openView(page, view === 'stats' ? 'stats&range=3m' : view);
    await page.waitForLoadState('networkidle');
    await picture(view);
  }
}

/** Each screen of Settings, as a picture. */
export async function settingsScreens(page: Page, path: (screen: string) => string) {
  for (const screen of SCREENS) {
    await openView(page, 'settings&screen=' + screen);
    await page.screenshot({ path: path(screen) });
  }
}

/** The creator's screens 2 to 4 for an amount with a goal, then screen 4 in a narrow window, each as a picture. */
export async function creatorScreens(page: Page, path: (screen: string) => string) {
  await openView(page, 'today');
  await page.getByRole('button', { name: 'New metric' }).click();
  const d = page.getByRole('dialog');
  await d.getByRole('textbox', { name: 'Name' }).fill('Reading');
  await d.getByRole('button', { name: 'Create “Reading”' }).click();
  await d.getByRole('radio', { name: /^Amount/ }).check();
  await d.getByRole('textbox', { name: 'Unit' }).fill('min');
  await page.screenshot({ path: path('2') });
  await d.getByRole('button', { name: 'Next', exact: true }).click();
  await d.getByRole('radio', { name: /^Get to/ }).check();
  await d.getByRole('textbox', { name: 'Goal' }).fill('20');
  await page.screenshot({ path: path('3') });
  await d.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(d.getByRole('heading', { name: 'Preview' })).toBeVisible();
  await page.screenshot({ path: path('4') });
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path('4-narrow') });
  if (size) await page.setViewportSize(size);
}

/**
 * Editing: a row's menu open on the Log; Energy's History with Undo's question open on its halfway change; then the card
 * that edits it, as it opens, and with its range changed from yesterday, wide and narrow. Nothing is saved.
 */
export async function editorScreens(page: Page, path: (screen: string) => string) {
  await openView(page, 'today');
  const energy = page.locator('[id^="card-"]').filter({ has: page.getByText('Energy', { exact: true }) });
  await energy.getByLabel('Options for Energy').click();
  await page.screenshot({ path: path('menu') });
  await energy.getByRole('button', { name: 'History', exact: true }).click();
  const d = page.getByRole('dialog');
  await d
    .getByRole('button', { name: /^Undo the change of/ })
    .first()
    .click();
  await expect(d.getByRole('heading', { name: 'Undo this change?' })).toBeVisible();
  await page.screenshot({ path: path('history') });
  await d.getByRole('button', { name: 'Cancel' }).click();
  await d.getByRole('button', { name: 'Close' }).click();
  await expect(d).toBeHidden();
  await energy.getByLabel('Options for Energy').click();
  await energy.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.screenshot({ path: path('card') });
  await inPart(d, 'Answer', async () => {
    await d.getByRole('button', { name: 'Limits and step' }).click();
    await d.getByRole('textbox', { name: 'Highest', exact: true }).fill('20');
  });
  await d.getByRole('radio', { name: 'From another day' }).check();
  await d.getByRole('region', { name: 'Before saving' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: path('changed') });
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await d.getByRole('region', { name: 'Before saving' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: path('changed-narrow') });
  if (size) await page.setViewportSize(size);
}
