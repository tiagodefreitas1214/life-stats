// Screenshots of every tab in each style, light and dark, on the demo: CI keeps them with each pull request
// (the "screenshots" artifact), so a change to the look can be checked without installing anything.
// They are pictures to look at, not comparisons: fonts render a little differently on each system.
import { TABS, expect, openView, test } from './fixtures';

const STYLES = ['fieldnotes', 'graphite', 'daylight'];
const MODES = ['light', 'dark'];

for (const style of STYLES) {
  for (const mode of MODES) {
    test(`screenshots: ${style}, ${mode}`, async ({ page, request }) => {
      const settings = { style, mode, lightPalette: 'default', darkPalette: 'default', accent: 'classic' };
      const saved = await request.put('/api/settings', { data: settings });
      expect(saved.ok()).toBe(true);
      for (const { view } of TABS) {
        await openView(page, view === 'stats' ? 'stats&range=3m' : view);
        await page.waitForLoadState('networkidle');
        await expect(page.locator('html')).toHaveAttribute('data-style', style);
        await page.screenshot({ path: `test-results/screenshots/${style}-${mode}-${view}.png`, fullPage: true });
      }
    });
  }
}
