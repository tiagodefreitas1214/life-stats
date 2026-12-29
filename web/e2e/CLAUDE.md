# web/e2e: the app in a real browser

Playwright on the demo, by role and visible text. `npm run e2e` builds the page and runs all of it (`npm run e2e -- e2e/log.spec.ts` for one
spec); Edge on Windows, Chromium elsewhere. What each spec holds is in its first comment.

- **Every page is on a day of the tests' own** (`TEST_DAY` in `fixtures.ts`), so a week, a month and a year all have days behind them.
- **Each test starts on a new database**, filled with the demo (`/?demo-days=150`). `test.use({ demoDays: null })` starts on an empty one, the
  welcome screen.
- **One test at a time on each machine** (`workers: 1`): some measure time. GitHub runs them in parts, each on its own machine, test by test, so
  **no test may need another of its file to have run before it**.
- **`DEV_SPECS`** (`playwright.config.ts`) run on the Vite dev server, where StrictMode runs each effect twice, as the user sees the app under
  `npm run dev`. What needs the page's own modules or `/parts.html` is there too.
- **Use what `fixtures.ts` has:** `useSettings()` and `choose()`, `openScreen()` (a screen of Settings), `openView()`, which waits until the
  view's panel is no longer `aria-busy`, `TABS`, `pickDay()`, `turnCard()` and `allRecords()`, and `finger()`, the browser's own touch.
- **A new screen, menu or dialog is a stop in `walk.ts`.** `sweep.spec.ts` goes there in light and dark, on a phone and a laptop: nothing
  sideways, every control named, Tab never into something hidden. `everywhere.spec.ts` goes there in Spanish and in the 8 looks. A new
  menu goes in `menus-whole.spec.ts` too: always seen whole, with every choice inside the window and free to press.
- **Which one to run:** the spec of the screen you change; `colors.spec.ts` or `parts.spec.ts` for a colour or a part; `motion.spec.ts` for
  anything that moves; `sweep.spec.ts` for a new place to go.
- Screenshots are in `web/test-results/screenshots/` (`screenshots.spec.ts`), and on GitHub in the artifact `screenshots`: every view, screen and
  dialog in the first palette, and the Log, Stats and Settings in the other three, light and dark.
- `perf.spec.ts` is not one of these: `npm run perf`, on this PC only.
