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
    // Node by default; a component test asks for a DOM with a `// @vitest-environment jsdom` first line.
    environment: 'node',
    // The first test in a component file pays for loading React and jsdom while the other files run alongside, and a
    // test that judges every goal the creator can make takes 8 s alone: both take several times longer when every
    // core is busy with another file.
    testTimeout: 60_000,
    // After each test, the real clock again and a component test's drawing taken away.
    setupFiles: ['src/testing/setup.ts'],
    // Vitest empties style sheets it isn't told to process; testing/styles.ts reads the text (?raw) of these.
    css: { include: [/(style|parts)\.css/, /src\/styles\//] },
    include: ['src/**/*.test.{ts,tsx}'],
    // Each test file loads its own modules, so nothing one file leaves behind reaches the next, however the files are
    // spread over workers. Sharing them is faster, and made dozens of tests fail together with one or two workers.
    isolate: true,
  },
});
