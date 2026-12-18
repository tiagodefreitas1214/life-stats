// Pixel-for-pixel comparison of the 42 views (e2e/visual.spec.ts) with pictures from main, on this computer only:
// fonts render a little differently on each system, so the pictures are never committed (e2e-baseline/ is
// gitignored) and CI never runs this. Take them the same day you compare: the demo data follows today's date.
//
//   npm run visual:base      on main, right before branching: build the page and save the pictures
//   npm run visual:compare   on the branch: build the page and compare; diffs land in test-results/visual/
//
// The browser draws without the GPU: GPU drawing dithers colour gradients (the correlation bar) a little differently
// on each run, which a zero-tolerance comparison would report as a change. It also draws everything again whenever it
// draws (no partial raster): a full-page picture makes the window as tall as the page, and redrawing only part of what
// was there left the Log's rounded chips in one of two versions a few pixels apart (#102).
// A view gets 15 s (not 5) to settle into two identical pictures in a row: the long Stats page sometimes needs it.
// A look gets 150 s (not 30) for its 7 views: a view that differs uses its whole 15 s before it is reported.
import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base,
  testMatch: 'visual.spec.ts',
  testIgnore: [],
  outputDir: 'test-results/visual',
  snapshotPathTemplate: '{testDir}/../e2e-baseline/{arg}{ext}',
  timeout: 150_000,
  expect: { ...base.expect, timeout: 15_000, toHaveScreenshot: { maxDiffPixels: 0, threshold: 0 } },
  projects: (base.projects ?? []).map((project) => ({
    ...project,
    use: {
      ...project.use,
      launchOptions: { ...project.use?.launchOptions, args: ['--disable-gpu', '--disable-partial-raster'] },
    },
  })),
});
