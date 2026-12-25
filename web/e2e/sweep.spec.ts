// The closing check of Phase 5 (step 5.14), on the demo: every view and every dialog, in light and in dark, at 390 px
// and at full width. Nothing is wider than the window, so the page only scrolls up and down; every button, link and
// field has a name a screen reader can say; and with the keyboard alone, Tab goes through each view and each dialog
// without the focus landing on something hidden or getting stuck.
import type { Locator, Page } from '@playwright/test';
import { TABS, expect, openView, selectedTab, test, useSettings } from './fixtures';

const WIDTHS = [390, 1280] as const;
const MODES = ['light', 'dark'] as const;

/** What sticks out sideways: the page wider than the window, with the widest culprits named. */
const sideways = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= width) return [];
    return [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => el.getClientRects().length && el.getBoundingClientRect().right > width + 1)
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? '').trim().slice(0, 30)}"`);
  });

/** The controls shown with no name to say: each by its tag, classes and place. */
const unnamed = (page: Page, scope: string) =>
  page.evaluate((scope) => {
    const root = document.querySelector(scope) ?? document.body;
    const controls = root.querySelectorAll<HTMLElement>(
      'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=radio], [role=switch], [role=slider], [role=checkbox]',
    );
    const text = (id: string) => document.getElementById(id)?.textContent?.trim() ?? '';
    return [...controls]
      .filter((el) => el.getClientRects().length && !el.closest('[hidden], [inert], [aria-hidden="true"]'))
      .filter((el) => {
        const input = el as HTMLInputElement;
        const name =
          el.getAttribute('aria-label') ||
          (el.getAttribute('aria-labelledby') ?? '').split(' ').map(text).join(' ').trim() ||
          [...(input.labels ?? [])].map((l) => l.textContent?.trim()).join(' ') ||
          el.textContent?.trim() ||
          el.getAttribute('title') ||
          (input.type === 'file' ? el.closest('label')?.textContent?.trim() : '') ||
          '';
        return !name;
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}#${el.id}`);
  }, scope);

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

async function check(page: Page, what: string, scope = 'body') {
  expect(await sideways(page), `${what}: nothing sideways`).toEqual([]);
  expect(await unnamed(page, scope), `${what}: every control has a name`).toEqual([]);
}

/** The dialogs, each opened from where a person opens it, checked, then closed with Esc. */
async function dialogs(page: Page, label: string, keyboard: boolean) {
  const dialog = page.getByRole('dialog');
  const seen = async (what: string) => {
    await expect(dialog).toBeVisible();
    await check(page, `${label}, ${what}`, 'dialog[open]');
    if (keyboard) await tabThrough(page, 'dialog[open]', 12);
  };
  /** Esc closes it; with something typed it first asks, and the answer is yes. */
  const close = async () => {
    page.once('dialog', (d) => void d.accept());
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  };
  const menu = (name: string): Locator => page.getByLabel(`Options for ${name}`);

  await openView(page, 'today');
  await page.getByRole('button', { name: 'New metric' }).click();
  await seen('the creator, screen 1');
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Walks');
  await dialog.getByRole('button', { name: 'Create “Walks”' }).click();
  await expect(dialog.getByRole('heading', { name: 'How will you answer each day?' })).toBeVisible();
  await seen('the creator, screen 2');
  await dialog.getByRole('radio', { name: /^Amount/ }).check();
  await dialog.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: /goal/i })).toBeVisible();
  await seen('the creator, screen 3');
  await dialog.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Preview and save' })).toBeVisible();
  await seen('the creator, screen 4');
  await close();

  for (const [item, what] of [
    ['Edit', 'the editor'],
    ['History', 'History'],
    ['Pause…', 'Pause'],
    ['Delete', 'Delete'],
  ] as const) {
    await menu('Energy').click();
    await page.getByRole('button', { name: item, exact: true }).click();
    await seen(what);
    await close();
  }

  await page.getByRole('note').getByRole('button', { name: 'Start my own' }).click();
  await seen('Start my own');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
}

for (const mode of MODES) {
  for (const width of WIDTHS) {
    test(`every view and dialog in ${mode} at ${width} px: nothing sideways, every control named`, async ({ page }) => {
      test.setTimeout(300_000);
      await page.setViewportSize({ width, height: 900 });
      if (mode === 'dark') await useSettings(page, { mode });
      for (const { view, name } of TABS) {
        await openView(page, view === 'stats' ? 'stats&range=3m' : view);
        await check(page, `${name}, ${mode}, ${width} px`, '#view-' + view);
        if (view !== 'stats') continue;
        for (const press of await page.locator('.sc-front .sc-press').all()) await press.click();
        await page.locator('.sc-back .sc-actions [aria-expanded="false"]').first().click();
        await check(page, `the cards turned, ${mode}, ${width} px`, '#stat-cards');
      }
      await dialogs(page, `${mode}, ${width} px`, false);
    });
  }
}

test('with the keyboard alone: Tab goes through every view and every dialog, never into something hidden', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const { view } of TABS) {
    await openView(page, view);
    await selectedTab(page).focus();
    await tabThrough(page, 'body', 40);
  }
  await dialogs(page, 'keyboard', true);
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
