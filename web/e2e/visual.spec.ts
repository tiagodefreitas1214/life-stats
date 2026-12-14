// The look, pixel for pixel, against pictures taken from main earlier the same day on this computer: the proof that a
// refactor (the repository, the move to React) changed nothing visible. Run only through playwright.visual.config.ts:
//   npm run visual:base      on main, right before branching
//   npm run visual:compare   on the branch
// Soft checks, so one run reports every view that differs, with its diff picture in test-results/visual/.
// Each picture is taken with the page held still (holdStill), so it doesn't depend on when it is taken.
import { expect, test } from './fixtures';
import { LOOKS, forEachView, holdStill, useLook } from './views';

for (const { style, mode } of LOOKS) {
  test(`looks the same: ${style}, ${mode}`, async ({ page, request }) => {
    await useLook(request, style, mode);
    await forEachView(page, style, async (view) => {
      await holdStill(page);
      await expect.soft(page).toHaveScreenshot(`${style}-${mode}-${view}.png`, { fullPage: true });
    });
  });
}

// #71: the over-time chart's columns grow in as Stats opens. A picture taken while they grew came out a little
// different from one taken once the page had settled (greyscale text, bar edges a fraction of a pixel off), so
// visual:compare reported Stats as changed now and then, depending on when its picture happened to be taken.
test('a picture of Stats is the same whenever it is taken', async ({ page, request }, testInfo) => {
  await useLook(request, 'fieldnotes', 'light');
  const picture = async (name: string) => {
    await holdStill(page);
    return page.screenshot({
      path: testInfo.outputPath(name),
      fullPage: true,
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
    });
  };

  await page.goto('/#stats&range=3m');
  await page.locator('#chart svg').waitFor({ state: 'attached' });
  const growing = await picture('growing.png');

  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || !(a.timeline instanceof DocumentTimeline)),
  );
  const settled = await picture('settled.png');

  expect(growing.equals(settled), `the two pictures differ: see them in ${testInfo.outputDir}`).toBe(true);
});
