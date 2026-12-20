// The 42 views that screenshots.spec.ts saves for CI: every tab, and the Log in compact rows, in each style, light and
// dark, on the demo's made-up data.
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
