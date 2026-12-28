// Run before every test file (vite.config.ts, test.setupFiles). After each test: the real clock again, in a component
// test (jsdom) what it drew is taken away, as Testing Library does by itself only where Vitest's globals are on, and the
// page speaks English again: a test that fails before switching back would leave the rest of its file in Spanish. A
// question left open is closed. Each test sets up the store it needs (seedStore in fixtures.ts); each file has its own modules, so its own store.
import { afterEach, vi } from 'vitest';

// jsdom lays nothing out: each element's box is empty there, and what is written has none at all.
if (typeof Range !== 'undefined') Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;

afterEach(async () => {
  vi.useRealTimers();
  if (typeof document !== 'undefined') (await import('@testing-library/react')).cleanup();
  const { language, setLanguage } = await import('../i18n');
  if (language() !== 'en') setLanguage('en');
  (await import('./questions')).stopAnswering();
});
