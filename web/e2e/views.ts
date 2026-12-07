// The 36 views that screenshots.spec.ts saves for CI and visual.spec.ts compares on this computer: every tab in each
// style, light and dark, on the demo's made-up data.
import type { APIRequestContext, Page } from '@playwright/test';
import { TABS, expect, openView } from './fixtures';

const STYLES = ['fieldnotes', 'graphite', 'daylight'] as const;
const MODES = ['light', 'dark'] as const;

/** Every style in light and dark. */
export const LOOKS = STYLES.flatMap((style) => MODES.map((mode) => ({ style, mode })));

/** Save a look with the default palettes and accent, as the Settings tab would. */
export async function useLook(request: APIRequestContext, style: string, mode: string) {
  const settings = { style, mode, lightPalette: 'default', darkPalette: 'default', accent: 'classic' };
  const saved = await request.put('/api/settings', { data: settings });
  expect(saved.ok()).toBe(true);
}

/** Open each tab in turn, Stats on its 3-month range, and hand it over once it has loaded in the given style. */
export async function forEachTab(page: Page, style: string, picture: (view: string) => Promise<void>) {
  for (const { view } of TABS) {
    await openView(page, view === 'stats' ? 'stats&range=3m' : view);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('data-style', style);
    await picture(view);
  }
}
