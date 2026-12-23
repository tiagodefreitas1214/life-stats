// How fast the page is on a long log (e2e/perf.spec.ts): five years of the demo's made-up days, which the page makes
// in its own database in the test's browser (the address asks for them: ?demo-days=1825). Nothing here reads a real log.
//
//   npm run perf      build the page, measure it, print a table and save test-results/perf.json
//
// Never in CI, whose machines vary too much to compare: run it on this computer before and after a change meant to be
// faster, with the CPU at full speed before and after each run (how to check: docs/dev-setup.md).
import { defineConfig } from '@playwright/test';
import base, { browser, preview } from './playwright.config';

const PORT = 8791; // not the e2e tests' 8790 or the dev server's 5173

export default defineConfig({
  ...base,
  testMatch: 'perf.spec.ts',
  testIgnore: [],
  // A project of its own: the e2e config's projects bring their own testMatch and testIgnore, which would replace
  // these (the e2e tests' project ignores perf.spec.ts, and the dev server's runs dev.spec.ts on a port not served).
  projects: [{ name: 'perf', use: browser }],
  outputDir: 'test-results/perf',
  timeout: 600_000,
  // Five years take longer than the e2e tests' 150 days to come up, more so on a slow CPU: what is slow shows in the
  // table, and an assertion fails only when something never happens.
  expect: { timeout: 60_000 },
  reporter: [['list'], ['./test/perf-reporter.mjs']],
  // No trace or screenshot: recording them on every action would be most of what is measured.
  use: { ...base.use, baseURL: `http://127.0.0.1:${PORT}`, trace: 'off', screenshot: 'off' },
  webServer: preview(PORT),
});
