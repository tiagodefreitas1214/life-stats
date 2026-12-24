// No module may touch the page when it is imported: modules are imported before React has drawn anything. Only
// main.tsx starts things, so it is left out, with the developers' page's own (parts/page/main.tsx), the database's
// worker (db/worker.ts, which a worker runs on its own and which answers messages from the moment it loads) and the
// tests' set-up file, which Vitest runs before each test file to register what happens after each test. This runs in
// Node, where there is no `document` or `window`, so a module that touches either while loading fails to import.
import { expect, test } from 'vitest';

const modules = import.meta.glob([
  './**/*.{ts,tsx}',
  '!./main.tsx',
  '!./parts/page/main.tsx',
  '!./db/worker.ts',
  '!./testing/setup.ts',
  '!./**/*.test.{ts,tsx}',
]);

test('there are modules to check', () => {
  expect(Object.keys(modules).length).toBeGreaterThan(10);
});

// The first module imported loads and transforms most of the page's: seconds alone, and 14 s at a slowed-down
// processor with every other file loading too, close to the 20 s a test has. So 30 s, as lint.test.ts gives its first
// run of ESLint.
const COLD_START_MS = 30_000;

test.each(Object.keys(modules))(
  '%s does nothing to the page when imported',
  async (path) => {
    await expect(modules[path]?.()).resolves.toBeDefined();
  },
  COLD_START_MS,
);
