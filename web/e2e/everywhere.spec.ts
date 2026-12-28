// The closing check of the Redesign (step S3b.14): the whole walk (walk.ts), on a phone and on a laptop. At each stop the
// page turns to Spanish, where no English may be left, nothing may be wider than the window and nothing may cover a
// control, and back; and on the laptop every text and icon keeps its contrast in the 8 looks. On the Vite dev server,
// whose modules a test can call: a language can't be chosen from the page while a dialog is open.
import type { Page } from '@playwright/test';
import { tooFaint } from './contrast';
import { englishOn } from './english';
import { expect, openView, test } from './fixtures';
import { MODES, PALETTES } from './views';
import { check, walkDialogs, walkViews, type Stop } from './walk';

/** The language of the page, whatever is open on it. */
async function speak(page: Page, lang: 'en' | 'es') {
  await page.evaluate(async (lang) => {
    const module = '/src/i18n.ts';
    const i18n = (await import(/* @vite-ignore */ module)) as { setLanguage: (l: string) => void };
    i18n.setLanguage(lang);
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    dispatchEvent(new Event('resize')); // an open menu or calendar finds its place again, with its new words
  }, lang);
}

/** What is too faint in each of the 8 looks, and then the look there was. */
async function faintInAnyLook(page: Page, scope: string): Promise<string[]> {
  const root = page.locator('html');
  const before = await root.evaluate((html) => [html.dataset.palette, html.dataset.mode]);
  const wear = (palette?: string, mode?: string) =>
    root.evaluate((html, [p, m]) => Object.assign(html.dataset, { palette: p, mode: m }), [palette, mode]);
  const found: string[] = [];
  for (const palette of PALETTES) {
    for (const mode of MODES) {
      await wear(palette, mode);
      for (const place of await page.locator(scope).all())
        found.push(...(await tooFaint(place)).faint.map((f) => `${palette} ${mode}: ${f}`));
    }
  }
  await wear(...before);
  return found;
}

test.use({ reducedMotion: 'reduce' }); // a colour half way between two looks is neither

for (const [width, height] of [
  [390, 844],
  [1280, 900],
] as const) {
  test(`every view and dialog in Spanish at ${width} px${width > 390 ? ', and readable in the 8 looks' : ''}`, async ({
    page,
  }) => {
    test.setTimeout(900_000);
    await page.setViewportSize({ width, height });
    await openView(page, 'today');
    const found: string[] = [];
    const stop: Stop = async (what, scope) => {
      await speak(page, 'es');
      // A question keeps the words it was asked with: nobody can change the language behind it (spanish.spec.ts reads one).
      if (!scope.includes('.is-question'))
        found.push(...(await englishOn(page)).map((x) => `${what}: in English, ${x}`));
      await expect.soft(check(page, `${what}, in Spanish`, scope), what).resolves.toBeUndefined();
      await speak(page, 'en');
      if (width > 390) found.push(...(await faintInAnyLook(page, scope)).map((x) => `${what}, ${x}`));
    };
    await walkViews(page, stop);
    await walkDialogs(page, stop);
    expect([...new Set(found)]).toEqual([]);
  });
}
