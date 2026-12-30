// Screenshots on the demo, which CI keeps with each pull request (the "screenshots" artifact), so a change to the look
// can be checked without installing anything: every tab, both sides of Timeline, the screens of Settings, the creator's, the editor's (wide and narrow) and
// History in the first palette, light and dark; and in the other three, which change only colours, the Log, Stats and
// Settings. They are pictures to look at, not comparisons: fonts render a little differently on each system.
import { allRecords, openView, test, turnCard } from './fixtures';
import { MODES, PALETTES, creatorScreens, editorScreens, forEachView, settingsScreens, useLook } from './views';

PALETTES.forEach((palette, i) => {
  for (const mode of MODES) {
    test(`screenshots: ${palette}, ${mode}`, async ({ page }) => {
      test.slow(); // up to 6 views: on a busy PC they take more than the usual 30 s
      const path = (name: string) => `test-results/screenshots/${palette}-${mode}-${name}.png`;
      const picture = async (view: string) => {
        // In Stats, one card shows its records and another every one of them.
        if (view === 'stats') await turnCard(page, 'Exercise').then(() => allRecords(page, 'Sleep'));
        await page.screenshot({ path: path(view), fullPage: true });
      };
      await useLook(page, palette, mode);
      if (i > 0) return forEachView(page, picture, ['today', 'stats', 'settings']);
      await forEachView(page, picture);
      await openView(page, 'timeline&side=goals');
      await picture('goals');
      await settingsScreens(page, (screen) => path('settings-' + screen));
      await creatorScreens(page, (screen) => path('creator-' + screen));
      await editorScreens(page, (screen) => path('editor-' + screen));
    });
  }
});
