// End-to-end tests (plan step 3.3, ADR 0010): the built page (web/dist/), served by `vite preview`. The page keeps its
// data in its own database in the browser (ADR 0012), and each test has a browser context of its own, so each starts
// on a new database, which the page fills with the demo's made-up days when the address asks (e2e/fixtures.ts opens
// /?demo-days=150 first; a new database without it opens on the welcome screen). Nothing here can reach a real log.
//
//   npm run e2e                    build the page, then run every test: on the built page, and dev.spec.ts on the
//                                  Vite dev server too (React's StrictMode runs each effect twice there)
//   npx playwright test --ui       the same, step by step in Playwright's window
//   npm run perf                   how fast it is on five years of made-up days (playwright.perf.config.ts)
//
// Browser: Edge on Windows (what the Windows app's WebView2 is built on, and already installed), Playwright's own
// Chromium elsewhere (`npx playwright install chromium` once). PLAYWRIGHT_CHROMIUM_PATH points at another Chromium.
import { defineConfig, devices } from '@playwright/test';

const env = (globalThis as { process?: { env: Record<string, string | undefined>; platform: string } }).process;
const windows = env?.platform === 'win32';
const PORT = 8790; // not the dev server's 5173, so a page you are working on keeps running
const DEV_PORT = 8792; // the dev server of dev.spec.ts, not yours either
const DEV_SPECS = [
  'dev.spec.ts',
  'parts.spec.ts',
  'other-version.spec.ts',
  'everywhere.spec.ts',
  'goal-extremes.spec.ts',
];
/** Serve the built page on a port, for this config and the speed check's. */
export const preview = (port: number) => ({
  command: `npx vite preview --host 127.0.0.1 --port ${port} --strictPort`,
  url: `http://127.0.0.1:${port}/`,
  reuseExistingServer: false,
  timeout: 30_000,
  stdout: 'ignore' as const,
  stderr: 'pipe' as const,
});
const executablePath = env?.env.PLAYWRIGHT_CHROMIUM_PATH;
/** The browser every project runs in: this config's and the speed check's. */
export const browser = {
  ...devices['Desktop Chrome'],
  viewport: { width: 1280, height: 900 },
  ...(windows && !executablePath ? { channel: 'msedge' } : {}),
  ...(executablePath ? { launchOptions: { executablePath } } : {}),
};

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  // One after another: some tests time what the page does, and a busy machine would slow them.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!env?.env.CI,
  retries: 0,
  // On GitHub they run in parts, each on a machine of its own: the last reporter writes what this part ran, for the job
  // that adds them all up (.github/workflows/ci.yml).
  reporter: env?.env.CI ? [['list'], ['html', { open: 'never' }], ['./test/e2e-parts.mjs']] : 'list',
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
      // A project's testIgnore replaces the config's, so both are here: the speed runs on this computer only
      // (playwright.perf.config.ts), and DEV_SPECS in the project below.
      testIgnore: ['perf.spec.ts', ...DEV_SPECS],
      use: browser,
    },
    {
      // The page as `npm run dev` serves it, where the user checks by hand: what only development mode does (StrictMode
      // runs each effect twice) must not break it. The developers' page (parts.html) is only there, and so are the
      // modules other-version.spec.ts writes its database with, and the one everywhere.spec.ts changes the language with.
      name: 'dev',
      testMatch: DEV_SPECS,
      use: { ...browser, baseURL: `http://127.0.0.1:${DEV_PORT}` },
    },
  ],
  webServer: [
    preview(PORT),
    {
      command: `npx vite --host 127.0.0.1 --port ${DEV_PORT} --strictPort`,
      url: `http://127.0.0.1:${DEV_PORT}/`,
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
