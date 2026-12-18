// The look, pixel for pixel, against pictures taken from main earlier the same day on this computer: the proof that a
// refactor (the repository, the move to React) changed nothing visible. Run only through playwright.visual.config.ts:
//   npm run visual:base      on main, right before branching
//   npm run visual:compare   on the branch
// Soft checks, so one run reports every view that differs, with its diff picture in test-results/visual/.
// Each picture is taken with the page held still (holdStill), so it doesn't depend on when it is taken.
import type { Page, TestInfo } from '@playwright/test';
import { expect, openView, test } from './fixtures';
import { LOOKS, forEachView, holdStill, useLook, useMetricView } from './views';

for (const { style, mode } of LOOKS) {
  test(`looks the same: ${style}, ${mode}`, async ({ page, request }) => {
    await useLook(request, style, mode);
    await forEachView(page, style, async (view) => {
      await holdStill(page);
      await expect.soft(page).toHaveScreenshot(`${style}-${mode}-${view}.png`, { fullPage: true });
    });
  });
}

/** One full-page picture, kept with the test's results. */
function picture(page: Page, testInfo: TestInfo, name: string) {
  return page.screenshot({
    path: testInfo.outputPath(name),
    fullPage: true,
    animations: 'disabled',
    caret: 'hide',
    scale: 'css',
  });
}

// #71: the over-time chart's columns grow in as Stats opens. A picture taken while they grew came out a little
// different from one taken once the page had settled (greyscale text, bar edges a fraction of a pixel off), so
// visual:compare reported Stats as changed now and then, depending on when its picture happened to be taken.
test('a picture of Stats is the same whenever it is taken', async ({ page, request }, testInfo) => {
  await useLook(request, 'fieldnotes', 'light');

  await page.goto('/#stats&range=3m');
  await page.locator('#chart svg').waitFor({ state: 'attached' });
  await holdStill(page);
  const growing = await picture(page, testInfo, 'growing.png');

  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || !(a.timeline instanceof DocumentTimeline)),
  );
  await holdStill(page);
  const settled = await picture(page, testInfo, 'settled.png');

  expect(growing.equals(settled), `the two pictures differ: see them in ${testInfo.outputDir}`).toBe(true);
});

// #102: the Log's category bar sticks to the top, so Edge draws it apart from the page. A full-page picture makes the
// window as tall as the page, and Edge then redrew only part of what it had drawn before (partial raster): the bar's
// rounded chips, and in Daylight a category's "0 / 4 done" pill, came out in one of two versions a few pixels apart,
// and visual:compare could settle on either. playwright.visual.config.ts turns partial raster off. Without that, the
// first picture here differed from the next ones in every try at full speed. On a slow CPU the first version can last
// for all four pictures, so there this test can pass even without the switch.
test('a picture of the Log is the same every time it is taken', async ({ page, request }, testInfo) => {
  await useLook(request, 'fieldnotes', 'dark');
  await useMetricView(request, 'rows');
  try {
    await openView(page, 'today');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('data-metric-view', 'rows');
    // Wait until nothing moves any more (half a second at the same height), so only the drawing can differ.
    let height = -1;
    await expect
      .poll(
        async () => {
          const before = height;
          height = await page.evaluate(() => document.documentElement.scrollHeight);
          return height === before;
        },
        { intervals: [500] },
      )
      .toBe(true);

    await holdStill(page);
    const first = await picture(page, testInfo, 'log-1.png');
    for (const name of ['log-2.png', 'log-3.png', 'log-4.png']) {
      const next = await picture(page, testInfo, name);
      expect(next.equals(first), `${name} differs from log-1.png: see them in ${testInfo.outputDir}`).toBe(true);
    }
  } finally {
    await useMetricView(request, 'cards');
  }
});
