// The look, pixel for pixel, against pictures taken from main earlier the same day on this computer: the proof that a
// refactor (the repository, the move to React) changed nothing visible. Run only through playwright.visual.config.ts:
//   npm run visual:base      on main, right before branching
//   npm run visual:compare   on the branch
// Soft checks, so one run reports every view that differs, with its diff picture in test-results/visual/.
import { expect, test } from './fixtures';
import { LOOKS, forEachView, useLook } from './views';

for (const { style, mode } of LOOKS) {
  test(`looks the same: ${style}, ${mode}`, async ({ page, request }) => {
    await useLook(request, style, mode);
    await forEachView(page, style, async (view) => {
      await expect.soft(page).toHaveScreenshot(`${style}-${mode}-${view}.png`, { fullPage: true });
    });
  });
}
