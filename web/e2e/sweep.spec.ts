// The closing check of Phase 5 (step 5.14), on the demo: every view and every dialog (walk.ts), in light and in dark, at 390 px
// and at full width. Nothing is wider than the window, so the page only scrolls up and down; every button, link and
// field has a name a screen reader can say, and is what a press on its middle reaches, never something over it; and with
// the keyboard alone, Tab goes through each view and each dialog without the focus landing on something hidden or
// getting stuck. In the smallest window of the app every dialog shows its buttons.
import type { Page } from '@playwright/test';
import { SCREENS, TABS, expect, openView, selectedTab, test, useSettings } from './fixtures';
import { check, shining, walkDialogs, walkViews, type Stop } from './walk';

const WIDTHS = [390, 1280] as const;
const MODES = ['light', 'dark'] as const;

/**
 * Tab through `scope` up to `times` times: the focus must move each time, stay inside a dialog that is open, and never
 * land on something hidden or of no size.
 */
async function tabThrough(page: Page, scope: string, times: number) {
  const seen: string[] = [];
  for (let i = 0; i < times; i++) {
    await page.keyboard.press('Tab');
    const at = await page.evaluate((scope) => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return { where: 'body', shown: true, inside: true };
      const box = el.getBoundingClientRect();
      return {
        where: `${el.tagName.toLowerCase()}#${el.id}.${el.className} ${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}`,
        shown: box.width > 0 && box.height > 0 && !el.closest('[hidden]'),
        inside: !!el.closest(scope),
      };
    }, scope);
    expect(at.shown, `Tab ${i + 1} in ${scope}: ${at.where} is hidden`).toBe(true);
    if (scope !== 'body') expect(at.inside, `Tab ${i + 1} left ${scope}: ${at.where}`).toBe(true);
    seen.push(at.where);
  }
  expect(new Set(seen).size, `the focus moved in ${scope}`).toBeGreaterThan(Math.min(times, 3) - 1);
}

/** The buttons at the foot of the open dialog are in the window, whatever its height. */
async function footInView(page: Page, what: string) {
  const last = page.locator('dialog[open] button:visible').last();
  await expect(last, `${what}: its last button`).toBeInViewport({ ratio: 1 });
  const foot = page.locator('dialog[open] :is(.cr-foot, .ed-foot, .sheet-foot)');
  if (await foot.count()) await expect(foot.last(), `${what}: its foot`).toBeInViewport({ ratio: 1 });
}

/** The checks of a place, named `label` too; in a dialog, no main button shines. */
const checking =
  (page: Page, label: string): Stop =>
  async (what, scope, kind) => {
    await check(page, `${what}, ${label}`, scope);
    if (kind === 'dialog') expect(await shining(page), `${what}, ${label}: no main button shines`).toEqual([]);
  };

test('in the smallest window of the app every dialog shows its foot', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 720, height: 520 }); // SMALLEST, desktop/src-tauri/src/main.rs
  const seen = checking(page, '720 × 520');
  await walkDialogs(page, async (what, scope, kind) => {
    await seen(what, scope, kind);
    if (kind) await footInView(page, what);
  });
});

for (const mode of MODES) {
  for (const width of WIDTHS) {
    test(`every view and dialog in ${mode} at ${width} px: nothing sideways, every control named`, async ({ page }) => {
      test.setTimeout(300_000);
      await page.setViewportSize({ width, height: 900 });
      if (mode === 'dark') await useSettings(page, { mode });
      const seen = checking(page, `${mode}, ${width} px`);
      await walkViews(page, seen);
      await walkDialogs(page, seen);
    });
  }
}

test('with the keyboard alone: Tab goes through every view and every dialog, never into something hidden', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const view of [...TABS.map((t) => t.view), ...SCREENS.map((s) => 'settings&screen=' + s)]) {
    await openView(page, view);
    await selectedTab(page).focus();
    await tabThrough(page, 'body', 40);
  }
  const seen = checking(page, 'keyboard');
  await walkDialogs(page, async (what, scope, kind) => {
    await seen(what, scope, kind);
    if (kind === 'dialog') await tabThrough(page, scope, 12);
  });
});

test.describe('the welcome screen, on a new database', () => {
  test.use({ demoDays: null });
  for (const mode of MODES) {
    test(`in ${mode} at 390 px and full width, and with the keyboard alone`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode });
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/');
        await expect(page.getByRole('heading', { name: 'What would you like to understand?', level: 1 })).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-mode', mode);
        await check(page, `the welcome screen, ${mode}, ${width} px`);
      }
      await tabThrough(page, 'body', 30);
    });
  }
});
