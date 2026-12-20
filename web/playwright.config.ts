// End-to-end tests (plan step 3.3, ADR 0010): the built page (web/dist/), served by `vite preview`. The page keeps its
// data in its own database in the browser (ADR 0012), and each test has a browser context of its own, so each starts
// on a new database, which the page fills with the demo's made-up days. Nothing here can reach a real log.
//
//   npm run e2e                    build the page, then run every test
//   npx playwright test --ui       the same, step by step in Playwright's window
//   npm run perf                   how fast it is on five years of made-up days (playwright.perf.config.ts)
//
// Browser: Edge on Windows (what the Windows app's WebView2 is built on, and already installed), Playwright's own
// Chromium elsewhere (`npx playwright install chromium` once). PLAYWRIGHT_CHROMIUM_PATH points at another Chromium.
import { defineConfig, devices } from '@playwright/test';

const env = (globalThis as { process?: { env: Record<string, string | undefined>; platform: string } }).process;
const windows = env?.platform === 'win32';
const PORT = 8790; // not the dev server's 5173, so a page you are working on keeps running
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

export default defineConfig({
  testDir: 'e2e',
  // On this computer only: the speed (playwright.perf.config.ts).
  testIgnore: ['perf.spec.ts'],
  outputDir: 'test-results',
  // One after another: some tests time what the page does, and a busy machine would slow them.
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
  webServer: preview(PORT),
});
