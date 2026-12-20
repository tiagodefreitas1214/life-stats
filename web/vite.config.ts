/// <reference types="vitest/config" />
// Builds the Life Stats page into dist/, which lifestats.py serves (and which goes inside lifestats-server.exe).
// `npm run dev` serves the page from src/ with live reload and sends /api/ to a running Life Stats server: the demo
// on port 8766 (`py lifestats.py --demo`) unless LIFESTATS_API names another one. See ADR 0010.
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// process is Node's; this file runs in Node, but the page's type settings don't declare it.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const API = env.LIFESTATS_API || 'http://127.0.0.1:8766';

/**
 * The server puts the saved style, mode, palettes, accent, layout and language on <html> before it sends the page
 * (page_with_settings in lifestats.py), so the first frame is drawn in them. The dev server does the same from
 * /api/settings.
 */
function savedSettingsOnHtml(): Plugin {
  return {
    name: 'life-stats-saved-settings',
    apply: 'serve',
    async transformIndexHtml(html) {
      try {
        const st = (await (await fetch(API + '/api/settings')).json()) as Record<string, string>;
        const attrs = {
          'data-style': st.style,
          'data-mode-pref': st.mode,
          'data-light-palette': st.lightPalette,
          'data-dark-palette': st.darkPalette,
          'data-accent': st.accent,
          'data-metric-view': st.metricView,
          'data-language': st.language,
          'data-week-start': st.weekStart,
          'data-font': st.font,
          'data-text-size': st.textSize,
        };
        const tag =
          `<html lang="${st.language === 'es' ? 'es' : 'en'}" ` +
          Object.entries(attrs)
            .map(([k, v]) => `${k}="${v}"`)
            .join(' ') +
          '>';
        return html.replace('<html lang="en">', tag);
      } catch {
        return html; // no server yet: the page shows its own "can't reach the server" banner
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), savedSettingsOnHtml()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // The page runs in WebView2 (Windows app) and current browsers only.
    target: 'es2022',
  },
  server: {
    port: 5173,
    strictPort: true,
    // The server only answers its own Host (127.0.0.1:<port>); changeOrigin sends that instead of the dev server's.
    proxy: { '/api': { target: API, changeOrigin: true } },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    // Node by default; a component test asks for a DOM with a `// @vitest-environment jsdom` first line.
    environment: 'node',
    // The first test in a component file pays for loading React and jsdom while the other files run alongside: a
    // second or two alone, more than the default 5 s on a busy machine.
    testTimeout: 20_000,
    // A real Life Stats server on a temporary folder, for the HttpRepository tests; the demo's log, for ADR 0011's
    // round trip (until step 4.4c); five years of the demo's days, for the test that pins every metric's records.
    globalSetup: ['test/api-server.mjs', 'src/model-0011/demo-export.mjs', 'test/demo-five-years.mjs'],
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
