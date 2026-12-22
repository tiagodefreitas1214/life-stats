// The views that screenshots.spec.ts saves for CI: every tab, the Log in compact rows and the creator's screens, in
// each style, light and dark, on the demo's made-up data.
import type { Page } from '@playwright/test';
import { TABS, expect, openView, useSettings } from './fixtures';

export const STYLES = ['fieldnotes', 'graphite', 'daylight'] as const;
const MODES = ['light', 'dark'] as const;

/** Every style in light and dark. */
export const LOOKS = STYLES.flatMap((style) => MODES.map((mode) => ({ style, mode })));

/** Choose a style and a mode on the Settings tab; the rest stays at the defaults a new database starts with. */
export async function useLook(page: Page, style: string, mode: string, more: Record<string, string> = {}) {
  await useSettings(page, { style, mode, ...more });
}

/** Show the Log's metrics as cards or as compact rows (Settings > Metrics). */
export async function useMetricView(page: Page, metricView: 'cards' | 'rows') {
  await useSettings(page, { metricView });
}

/**
 * Open each tab in turn, Stats on its 3-month range, then the Log in compact rows ("today-rows"), and hand each view
 * over once it has loaded in the given style. The Log goes back to cards afterwards, whatever happened.
 */
export async function forEachView(page: Page, style: string, picture: (view: string) => Promise<void>) {
  const html = page.locator('html');
  for (const { view } of TABS) {
    await openView(page, view === 'stats' ? 'stats&range=3m' : view);
    await page.waitForLoadState('networkidle');
    await expect(html).toHaveAttribute('data-style', style);
    await picture(view);
  }
  await useMetricView(page, 'rows');
  try {
    await openView(page, 'today');
    await page.waitForLoadState('networkidle');
    await expect(html).toHaveAttribute('data-style', style);
    await expect(html).toHaveAttribute('data-metric-view', 'rows');
    await picture('today-rows');
  } finally {
    await useMetricView(page, 'cards');
  }
}

/** The creator's screens 2 to 4 for an amount with a goal, then screen 4 in a narrow window, each as a picture. */
export async function creatorScreens(page: Page, path: (screen: string) => string) {
  await openView(page, 'today');
  await page.getByRole('button', { name: '+ New metric' }).click();
  const d = page.getByRole('dialog');
  await d.getByRole('textbox', { name: 'Name' }).fill('Reading');
  await d.getByRole('button', { name: 'Create “Reading”' }).click();
  await d.getByRole('radio', { name: /^Amount/ }).check();
  await d.getByRole('textbox', { name: 'Unit' }).fill('min');
  await page.screenshot({ path: path('2') });
  await d.getByRole('button', { name: 'Next', exact: true }).click();
  await d.getByRole('radio', { name: /^Reach/ }).check();
  await d.getByRole('textbox', { name: 'Goal' }).fill('20');
  await page.screenshot({ path: path('3') });
  await d.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(d.getByRole('heading', { name: 'Preview and save' })).toBeVisible();
  await page.screenshot({ path: path('4') });
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path('4-narrow') });
  if (size) await page.setViewportSize(size);
}
