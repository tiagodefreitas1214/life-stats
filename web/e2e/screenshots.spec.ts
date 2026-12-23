// Screenshots of every tab, the Log in compact rows, the creator's screens, the editor's (wide and narrow) and History,
// in each style, light and dark, on the demo: CI keeps them with each pull request (the "screenshots" artifact), so a change to
// the look can be checked without installing anything.
// They are pictures to look at, not comparisons: fonts render a little differently on each system.
import { test } from './fixtures';
import { LOOKS, creatorScreens, editorScreens, forEachView, useLook } from './views';

for (const { style, mode } of LOOKS) {
  test(`screenshots: ${style}, ${mode}`, async ({ page }) => {
    test.slow(); // 7 views: on a busy PC they take more than the usual 30 s
    await useLook(page, style, mode);
    await forEachView(page, style, async (view) => {
      await page.screenshot({ path: `test-results/screenshots/${style}-${mode}-${view}.png`, fullPage: true });
    });
    await creatorScreens(page, (screen) => `test-results/screenshots/${style}-${mode}-creator-${screen}.png`);
    await editorScreens(page, (screen) => `test-results/screenshots/${style}-${mode}-editor-${screen}.png`);
  });
}
