// Screenshots of every tab, and the Log in compact rows, in each style, light and dark, on the demo: CI keeps them
// with each pull request (the "screenshots" artifact), so a change to the look can be checked without installing
// anything.
// They are pictures to look at, not comparisons: fonts render a little differently on each system. The comparison
// runs on one computer, against its own pictures from main: visual.spec.ts.
import { test } from './fixtures';
import { LOOKS, forEachView, useLook } from './views';

for (const { style, mode } of LOOKS) {
  test(`screenshots: ${style}, ${mode}`, async ({ page, request }) => {
    test.slow(); // 7 views: on a busy PC they take more than the usual 30 s
    await useLook(request, style, mode);
    await forEachView(page, style, async (view) => {
      await page.screenshot({ path: `test-results/screenshots/${style}-${mode}-${view}.png`, fullPage: true });
    });
  });
}
