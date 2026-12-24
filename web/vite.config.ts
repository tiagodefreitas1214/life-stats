/// <reference types="vitest/config" />
// Builds the Life Stats page into dist/. `npm run dev` serves it from src/ with live reload; `vite preview` serves the
// built page, as the end-to-end and speed tests use it. The page keeps its data in its own SQLite database (ADR 0012),
// so neither needs a server behind it. See ADR 0010.
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The test files that draw the whole page (`<App>`), each run on fresh modules. App.tsx starts the page once per
 * module load (`started`), as a browser loads it once: two of these files sharing their modules would start it only
 * for the first, and the second would never load its data. `src/project.test.ts` checks that every test file that
 * draws `<App>` is listed here.
 */
export const WHOLE_PAGE_TESTS = ['src/App.test.tsx', 'src/shell/Welcome.test.tsx'];

export default defineConfig({
  plugins: [react()],
  // SQLite WASM finds its .wasm file next to its own module: Vite must serve the package as it is, not pre-bundle it.
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  // The database's worker (src/db/worker.ts) is an ES module, as the page is.
  worker: { format: 'es' },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // The page runs in WebView2 (Windows app) and current browsers only.
    target: 'es2022',
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    // Node by default; a component test asks for a DOM with a `// @vitest-environment jsdom` first line.
    environment: 'node',
    // The first test in a component file pays for loading React and jsdom while the other files run alongside: a
    // second or two alone, more than the default 5 s on a busy machine.
    testTimeout: 20_000,
    // After each test, the real clock again and a component test's drawing taken away.
    setupFiles: ['src/testing/setup.ts'],
    // Vitest empties style sheets it isn't told to process; style.test.ts reads the text (?raw) of these.
    css: { include: [/(style|parts)\.css/] },
    // Two projects, each with the options above (extends: true).
    projects: [
      {
        extends: true,
        test: {
          name: 'shared',
          include: ['src/**/*.test.{ts,tsx}'],
          exclude: WHOLE_PAGE_TESTS,
          // The test files of a worker share their modules instead of loading them again for each file: most of the
          // time a run took went into loading. So what a module keeps can reach the next file: each set-up puts what
          // it needs in the store itself (seedStore, testing/), and setup.ts undoes the clock, the drawing and the
          // language after each test. What a module keeps for good, as App.tsx's `started`, needs the other project.
          isolate: false,
        },
      },
      {
        extends: true,
        test: { name: 'whole-page', include: WHOLE_PAGE_TESTS, isolate: true },
      },
    ],
  },
});
