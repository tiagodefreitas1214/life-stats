// End-to-end tests (plan step 3.3, ADR 0010): the built page (web/dist/) against a real Life Stats server on the
// demo's made-up data, in a temporary folder that is deleted when the server stops. Nothing here can reach a real log:
// --demo never opens data/ or %APPDATA%\LifeStats.
//
//   npm run e2e                    build the page, then run every test
//   npx playwright test --ui       the same, step by step in Playwright's window
//   npm run visual:compare         the look against pictures from main (playwright.visual.config.ts)
//   npm run perf                   how fast it is on five years of made-up days (playwright.perf.config.ts)
//
// Browser: Edge on Windows (what the Windows app's WebView2 is built on, and already installed), Playwright's own
// Chromium elsewhere (`npx playwright install chromium` once). PLAYWRIGHT_CHROMIUM_PATH points at another Chromium.
import { defineConfig, devices } from '@playwright/test';

const env = (globalThis as { process?: { env: Record<string, string | undefined>; platform: string } }).process;
const windows = env?.platform === 'win32';
const PORT = 8790; // not the demo's 8766 or the app's 8765, so a demo you are using keeps running
/** The Python that runs the server: also used by the speed check's config. */
export const python = env?.env.LIFESTATS_PYTHON || (windows ? 'py' : 'python3');
const executablePath = env?.env.PLAYWRIGHT_CHROMIUM_PATH;

export default defineConfig({
  testDir: 'e2e',
  // On this computer only: the look (playwright.visual.config.ts) and the speed (playwright.perf.config.ts).
  testIgnore: ['visual.spec.ts', 'perf.spec.ts'],
  outputDir: 'test-results',
  // One server holds the data, and some tests change it: they run one after another.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!env?.env.CI,
  retries: 0,
  reporter: env?.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'en-GB',
    timezoneId: 'Europe/Berlin',
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 900 },
        ...(windows && !executablePath ? { channel: 'msedge' } : {}),
        ...(executablePath ? { launchOptions: { executablePath } } : {}),
      },
    },
  ],
  webServer: {
    command: `${python} ../lifestats.py --demo --no-browser --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 30_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
