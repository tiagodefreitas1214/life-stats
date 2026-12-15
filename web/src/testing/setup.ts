// Run before every test file (vite.config.ts, test.setupFiles). After each test: the real clock again, and in a
// component test (jsdom) what it drew is taken away, as Testing Library does by itself only where Vitest's globals are
// on. Each test sets up the store it needs (seedStore in fixtures.ts).
import { afterEach, vi } from 'vitest';

afterEach(async () => {
  vi.useRealTimers();
  if (typeof document !== 'undefined') (await import('@testing-library/react')).cleanup();
});
