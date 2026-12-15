// How fast the page is on a long log (e2e/perf.spec.ts): five years of the demo's made-up days, in a temporary
// folder that the demo deletes when it stops, never data/ or %APPDATA%\LifeStats.
//
//   npm run perf      build the page, measure it, print a table and save test-results/perf.json
//
// Never in CI, whose machines vary too much to compare: run it on this computer before and after a change meant to be
// faster, with the CPU at full speed before and after each run (how to check: docs/dev-setup.md).
import { defineConfig } from '@playwright/test';
import base, { python } from './playwright.config';

const PORT = 8791; // not the e2e tests' 8790, the demo's 8766 or the app's 8765
const DAYS = 1825;
const serve =
  `import sys; sys.path.insert(0, '..'); import demo, lifestats; demo.DAYS = ${DAYS}; ` +
  `sys.exit(lifestats.main(['--demo', '--no-browser', '--port', '${PORT}']))`;

export default defineConfig({
  ...base,
  testMatch: 'perf.spec.ts',
  testIgnore: [],
  outputDir: 'test-results/perf',
  timeout: 600_000,
  reporter: [['list'], ['./test/perf-reporter.mjs']],
  // No trace or screenshot: recording them on every action would be most of what is measured.
  use: { ...base.use, baseURL: `http://127.0.0.1:${PORT}`, trace: 'off', screenshot: 'off' },
  webServer: {
    command: `${python} -c "${serve}"`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'ignore', // a request cut short by the next page load prints a traceback (#93)
  },
});
