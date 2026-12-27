// A new user's first days (step R.4e), the whole way from an empty database: the welcome screen, a first metric with a
// goal, the Log before and after the first tap, Stats with nothing and then with one day, and the second day. With the
// clock on a Monday (a whole week ahead), on a Saturday (a first week of two days) and on the last day of a month, in
// both languages, on a phone and on a laptop. And the other empty end: the only metric archived, and brought back.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

test.use({ demoDays: null }); // a new database, as a new user's

const STARTS = [
  { when: 'a Monday', day: '2026-12-07', next: '2026-12-08' },
  { when: 'a Saturday', day: '2026-12-05', next: '2026-12-06' },
  { when: 'the last day of a month', day: '2026-09-30', next: '2026-10-01' },
];
const WORDS = {
  en: {
    language: 'English',
    title: 'What would you like to understand?',
    template: 'Exercise',
    goal: 'Step 3: Goal',
    reach: /^Get to/,
    toSave: 'Step 4: Save',
    save: 'Create metric',
    start: 'Log one thing to start',
    help: 'Tap when you did it. A day you don’t tap counts as no.',
    nothing: 'Nothing logged yet.',
    toLog: 'Go to the Log',
    streak: '1 day in a row',
    needs: ['Months at a glance needs', 'By weekday needs 1 more week', 'How your metrics move together needs two'],
  },
  es: {
    language: 'Español',
    title: '¿Qué te gustaría entender?',
    template: 'Ejercicio',
    goal: 'Paso 3: Objetivo',
    reach: /^Llegar a/,
    toSave: 'Paso 4: Guardar',
    save: 'Crear métrica',
    start: 'Registra algo para empezar',
    help: 'Toca cuando lo hayas hecho. Un día sin tocar cuenta como no.',
    nothing: 'Aún no hay nada registrado.',
    toLog: 'Ir al Registro',
    streak: '1 día seguido',
    needs: ['Los meses de un vistazo:', 'Por día de la semana: falta 1 semana', 'Cómo se mueven juntas tus métricas:'],
  },
};

const tab = (page: Page, view: string) => page.locator('#tab-' + view);
const row = (page: Page) => page.locator('#metrics .metric');
const at = (page: Page, day: string) => page.clock.setFixedTime(new Date(day + 'T10:00:00Z'));
const noSideways = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
/** The first days never say that a goal goes badly: no amber, no red, no grey. */
const nothingBad = (page: Page) =>
  expect(page.locator('#metrics :is([data-state="behind"], [data-state="far"], [data-state="missed"])')).toHaveCount(0);

for (const { when, day, next } of STARTS)
  for (const lang of ['en', 'es'] as const)
    for (const width of [390, 1280])
      test(`from nothing to the second day, starting on ${when}, in ${lang}, at ${width} px`, async ({ page }) => {
        const w = WORDS[lang];
        await page.setViewportSize({ width, height: 844 });
        await at(page, day);
        await page.goto('/');
        await page.getByRole('radio', { name: w.language }).click();
        await expect(page.getByRole('heading', { name: w.title, level: 1 })).toBeVisible();
        await expect(tab(page, 'today')).toHaveCount(0);
        await noSideways(page);

        // A template, with a goal in days: the Log opens on its row.
        await page.getByRole('button', { name: w.template, exact: true }).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByRole('button', { name: w.goal }).click();
        await dialog.getByRole('radio', { name: w.reach }).check();
        await dialog.getByRole('button', { name: w.toSave }).click();
        await dialog.getByRole('button', { name: w.save, exact: true }).click();
        await expect(dialog).toBeHidden();
        const tick = row(page).locator('.tickbtn');
        await expect(tick).toBeFocused();
        await expect(page.locator('#streak-title')).toHaveText(w.start);
        await expect(row(page)).toContainText(w.help);
        await expect(page.locator('#fill-head, #listchips, .weekcard')).toHaveCount(0);
        await expect(page.locator('.cats-column')).toHaveCount(1);
        await nothingBad(page);
        await noSideways(page);
        const beside = await page.locator('.logview').evaluate((node) => {
          const { left, right } = node.getBoundingClientRect();
          return { left, right: document.documentElement.clientWidth - right };
        });
        expect(Math.abs(beside.left - beside.right)).toBeLessThanOrEqual(1); // in the middle

        // Stats with nothing logged: one message, and the way back.
        await tab(page, 'stats').click();
        const stats = page.locator('#view-stats');
        await expect(stats).toContainText(w.nothing);
        await expect(stats.locator('.rangebar, #chart-panel, .statcard, table')).toHaveCount(0);
        await noSideways(page);
        await stats.getByRole('button', { name: w.toLog }).click();

        // The first tap.
        await tick.click();
        await expect(tick).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#streak-title')).toHaveText(w.streak);
        await expect(page.locator('#savestate svg')).toBeVisible();
        await expect(row(page)).toHaveCount(1); // its category doesn't fold away
        await nothingBad(page);

        // Stats with one day: its figure, nothing to compare with, and a line for each part that needs more.
        await tab(page, 'stats').click();
        await expect(stats.locator('.statcard .sc-value strong')).toHaveText(['1', '1']); // and the days fully logged
        await expect(stats.locator('.sc-change')).toHaveCount(0);
        for (const press of await stats.locator('.sc-front .sc-press').all()) await press.click();
        await expect(stats.locator('.sc-back .sc-records')).toHaveCount(2); // each has its first record already
        await expect(stats.locator('.sc-back').first()).not.toContainText(/NaN|undefined|null/);
        const needs = stats.locator('.needsmore');
        await expect(needs).toHaveCount(w.needs.length);
        for (const [i, words] of w.needs.entries()) await expect(needs.nth(i)).toContainText(words);
        await noSideways(page);

        // The second day: the streak waits for today, and nothing is asked about yesterday.
        await at(page, next);
        await page.goto('/');
        await expect(tick).toBeVisible();
        await expect(tick).toHaveAttribute('aria-pressed', 'false');
        await expect(page.locator('#streak-title')).toHaveText(w.streak);
        await expect(row(page)).not.toContainText(w.help);
        await expect(page.locator('#fill-head')).toHaveCount(0);
        await nothingBad(page);
        await noSideways(page);
      });

test('the only metric archived: the Log says so, and leads to where it comes back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Reading', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create metric' }).click();
  await row(page).getByLabel('Options for Reading').click();
  await row(page).getByRole('button', { name: 'Archive' }).click();
  const nothing = page.locator('#log-nothing');
  await expect(nothing).toContainText('Every metric is archived or deleted.');
  await expect(nothing.getByRole('button', { name: 'New metric' })).toBeVisible();
  await nothing.getByRole('button', { name: 'See the archived ones' }).click();
  const back = page.locator('#setting-archived').getByRole('button', { name: /^Use again/ });
  await expect(back).toBeFocused();
  await expect(back).toBeInViewport();
  await page.keyboard.press('Enter');
  await tab(page, 'today').click();
  await expect(row(page)).toHaveCount(1);
});
