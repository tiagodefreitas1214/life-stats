// The screen for the user's data of another version (shell/OtherVersion.tsx), on a made-up database written straight
// into the browser: the copy, the demo beside it and a new start, each after a real reload; and that it can be read and
// fits, in light and dark, on a narrow phone and in Spanish with large text. On the dev server, whose modules can write
// a database this version doesn't make.
import type { Page } from '@playwright/test';
import { tooFaint } from './contrast';
import { expect, openTab, test } from './fixtures';

test.use({ demoDays: null });

const dialog = (page: Page) => page.getByRole('alertdialog');
const older = (page: Page) => page.getByRole('heading', { name: 'Your data is from an earlier version' });

/** Put it in this browser from a page that opens no database of its own (parts.html), then open the app. */
async function openOther(page: Page, version: number, look: Record<string, string> = {}) {
  await page.goto('/parts.html');
  await page.evaluate(
    async ([v, attributes]) => {
      // Paths the dev server serves, not this file's imports: only there are the modules themselves.
      const load = (path: string) => import(path) as Promise<Record<string, (...all: unknown[]) => unknown>>;
      const db = (await (
        await load('/src/db/browser.ts')
      ).browserDriver!()) as {
        batch: (statements: unknown) => Promise<void>;
        close: () => Promise<void>;
      };
      await db.batch((await load('/src/testing/otherVersion.ts')).otherVersionStatements!(v));
      await db.close();
      localStorage.setItem('life-stats.look', JSON.stringify(attributes)); // as the last start left it
    },
    [version, look] as const,
  );
  await page.goto('/');
}

test('an earlier version: a copy, the demo beside it, and a new start only after two yeses', async ({ page }) => {
  test.slow(); // the dev server compiles each module the first time it is asked for
  await openOther(page, 3);
  await expect(older(page)).toBeVisible();

  const saving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save a copy' }).click();
  const name = (await saving).suggestedFilename();
  expect(name).toMatch(/^life-stats-version-3-\d{4}-\d\d-\d\d\.json$/);
  await expect(page.getByRole('status')).toContainText(name);

  // The demo works, says what happens to its changes and offers no file; out of it, the data is as it was.
  await page.getByRole('button', { name: 'See the demo' }).click();
  await expect(page.getByRole('note')).toContainText('lost when you reload');
  await expect(page.locator('#metrics .metric').first()).toBeVisible();
  await openTab(page, 'Settings');
  await expect(page.locator('[data-screen="metrics"]')).toBeVisible();
  await expect(page.locator('[data-screen="export"]')).toHaveCount(0);
  await openTab(page, 'Stats');
  await expect(page.locator('.sc-turn').first()).toBeVisible();
  await page.getByRole('button', { name: 'Leave the demo' }).click();
  await expect(older(page)).toBeVisible();

  await page.getByRole('button', { name: 'Start from zero' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(dialog(page)).toContainText('Delete your data for good?');
  await page.reload(); // no second yes
  await expect(older(page)).toBeVisible();
  await page.getByRole('button', { name: 'Start from zero' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Delete and start' }).click();
  await expect(page.getByRole('button', { name: 'Look around with made-up days' })).toBeVisible();
});

const LOOKS: { name: string; width: number; look: Record<string, string> }[] = [
  { name: 'dark', width: 1280, look: { 'data-mode-pref': 'dark' } },
  { name: 'light', width: 390, look: { 'data-mode-pref': 'light', 'data-palette': 'green-amber' } },
  {
    name: 'es-large',
    width: 360,
    look: { 'data-mode-pref': 'dark', 'data-language': 'es', 'data-text-size': 'large' },
  },
];
for (const { name, width, look } of LOOKS) {
  test(`it can be read and fits: ${name}, ${width} px`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height: 720 });
    await openOther(page, 99, look);
    const es = 'data-language' in look;
    await expect(
      page.getByRole('heading', {
        name: es ? 'Tus datos son de una versión más nueva' : 'Your data is from a newer version',
      }),
    ).toBeVisible();
    const looks = async (screen: string) => {
      await page.screenshot({ path: `test-results/screenshots/other-version-${name}-${screen}.png`, fullPage: true });
      expect((await tooFaint(page.locator('main, dialog').last())).faint, screen).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), screen).toBe(true);
    };
    await looks('1');
    await page.getByRole('button', { name: es ? 'Guardar copia' : 'Save a copy' }).click();
    await expect(page.getByRole('status')).toContainText('life-stats-version-99');
    await looks('2');
    await page.getByRole('button', { name: es ? 'Empezar de cero' : 'Start from zero' }).click();
    await looks('3');
    await page.getByRole('button', { name: es ? 'Continuar' : 'Continue' }).click();
    await looks('4');
    await expect(page.getByRole('button', { name: es ? 'Borrar y empezar' : 'Delete and start' })).toBeInViewport({
      ratio: 1,
    });
  });
}
