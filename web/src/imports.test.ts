// No module may touch the page when it is imported: modules are imported before React has drawn anything. Only
// main.tsx starts things, so it is the one module left out, with the tests' set-up file, which Vitest runs before each
// test file to register what happens after each test. This runs in Node, where there is no `document` or `window`, so
// a module that touches either while loading fails to import.
import { expect, test } from 'vitest';

const modules = import.meta.glob(['./**/*.{ts,tsx}', '!./main.tsx', '!./testing/setup.ts', '!./**/*.test.{ts,tsx}']);

test('there are modules to check', () => {
  expect(Object.keys(modules).length).toBeGreaterThan(10);
});

test.each(Object.keys(modules))('%s does nothing to the page when imported', async (path) => {
  await expect(modules[path]?.()).resolves.toBeDefined();
});
