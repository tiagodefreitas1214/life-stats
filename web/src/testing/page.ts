// For the component tests that draw the whole page (App.test.tsx, shell/Welcome.test.tsx): how long to wait for a
// state that comes once the page has loaded. Testing Library's 1 s is too short on a busy or slowed-down computer
// (one full run in five failed so): the wait goes on as soon as the state is there, and gives up well inside the
// test's own limit (testTimeout, vite.config.ts), so a page that never loads still fails with its own message.

/** Up to 15 s, polled as Testing Library does: for findBy* (its third argument) and vi.waitFor. */
export const UNTIL_LOADED = { timeout: 15_000 } as const;
