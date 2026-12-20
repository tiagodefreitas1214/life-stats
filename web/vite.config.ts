/// <reference types="vitest/config" />
// Builds the Life Stats page into dist/. `npm run dev` serves it from src/ with live reload; `vite preview` serves the
// built page, as the end-to-end and speed tests use it. The page keeps its data in its own SQLite database (ADR 0012),
// so neither needs a server behind it. See ADR 0010.
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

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
    include: ['src/**/*.test.{ts,tsx}'],
    // Node by default; a component test asks for a DOM with a `// @vitest-environment jsdom` first line.
    environment: 'node',
    // The first test in a component file pays for loading React and jsdom while the other files run alongside: a
    // second or two alone, more than the default 5 s on a busy machine.
    testTimeout: 20_000,
    // The old demo's log, for ADR 0011's round trip (until step 4.4c).
    globalSetup: ['src/model-0011/demo-export.mjs'],
    // After each test, the real clock again and a component test's drawing taken away.
    setupFiles: ['src/testing/setup.ts'],
    // The test files of a worker share their modules instead of loading them again for each file: most of the time a
    // run took went into loading. So each set-up puts what it needs in the store itself (seedStore, testing/), and
    // nothing one file leaves behind reaches the next.
    isolate: false,
    // Vitest empties style sheets it isn't told to process; style.test.ts reads style.css's text (?raw).
    css: { include: [/style\.css/] },
  },
});
