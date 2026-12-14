// The 42 views that screenshots.spec.ts saves for CI and visual.spec.ts compares on this computer: every tab, and the
// Log in compact rows, in each style, light and dark, on the demo's made-up data.
import type { APIRequestContext, Page } from '@playwright/test';
import { TABS, expect, openView } from './fixtures';

export const STYLES = ['fieldnotes', 'graphite', 'daylight'] as const;
const MODES = ['light', 'dark'] as const;

/** Every style in light and dark. */
export const LOOKS = STYLES.flatMap((style) => MODES.map((mode) => ({ style, mode })));

/**
 * Save a look with the default palettes and accent and the Log in cards, as the Settings tab would. Cards too, so a look
 * starts the same even after a test that timed out in compact rows.
 */
export async function useLook(request: APIRequestContext, style: string, mode: string) {
  const settings = {
    style,
    mode,
    lightPalette: 'default',
    darkPalette: 'default',
    accent: 'classic',
    metricView: 'cards',
  };
  const saved = await request.put('/api/settings', { data: settings });
  expect(saved.ok()).toBe(true);
}

/**
 * Hold the page still for a picture that is compared pixel for pixel: no animation or transition, so each element
 * shows its own style, which is where every animation here ends. Playwright's own `animations: 'disabled'` only
 * fast-forwards them: a picture taken while the Stats chart's columns were growing in still came out with greyscale
 * text and bar edges a fraction of a pixel off (#71).
 */
export async function holdStill(page: Page) {
  await page.addStyleTag({
    content: '*, *::before, *::after { animation: none !important; transition: none !important; }',
  });
}

/** Show the Log's metrics as cards or as compact rows (Settings > Metrics). */
export async function useMetricView(request: APIRequestContext, metricView: 'cards' | 'rows') {
  const saved = await request.put('/api/settings', { data: { metricView } });
  expect(saved.ok()).toBe(true);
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
  await useMetricView(page.request, 'rows');
  try {
    await openView(page, 'today');
    await page.waitForLoadState('networkidle');
    await expect(html).toHaveAttribute('data-style', style);
    await expect(html).toHaveAttribute('data-metric-view', 'rows');
    await picture('today-rows');
  } finally {
    await useMetricView(page.request, 'cards');
  }
}
