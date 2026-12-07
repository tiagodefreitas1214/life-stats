// Screenshots of every tab in each style, light and dark, on the demo: CI keeps them with each pull request
// (the "screenshots" artifact), so a change to the look can be checked without installing anything.
// They are pictures to look at, not comparisons: fonts render a little differently on each system. The comparison
// runs on one computer, against its own pictures from main: visual.spec.ts.
import { test } from './fixtures';
import { LOOKS, forEachTab, useLook } from './views';

for (const { style, mode } of LOOKS) {
  test(`screenshots: ${style}, ${mode}`, async ({ page, request }) => {
    await useLook(request, style, mode);
    await forEachTab(page, style, async (view) => {
      await page.screenshot({ path: `test-results/screenshots/${style}-${mode}-${view}.png`, fullPage: true });
    });
  });
}
