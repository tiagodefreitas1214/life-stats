// The page in Spanish (plan step 3.7): the language changes from Settings without a reload, stays after one, and no
// English text from the page's own words is left on any tab. Names the user wrote ([data-user-text]) are skipped:
// they are never translated. The test puts the language back at the end, as the other tests expect English.
import type { Page } from '@playwright/test';
import en from '../src/locales/en.json' with { type: 'json' };
import es from '../src/locales/es.json' with { type: 'json' };
import { TABS, expect, openView, test } from './fixtures';

type Tree = { [key: string]: string | Tree };
const flatten = (tree: Tree, prefix = ''): [string, string][] =>
  Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [[prefix + k, v]] : flatten(v, prefix + k + '.')));
const SPANISH = new Map(flatten(es));

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * Every English text that Spanish writes differently, as a pattern for a whole text on the page: its {{placeholders}}
 * match anything. A text with placeholders and only a word or two of its own ("No {{name}}", "{{n}} time") would also
 * match Spanish around a name someone wrote, so it needs at least 6 letters of its own to be looked for.
 */
const ENGLISH = flatten(en)
  .filter(([key, text]) => SPANISH.get(key) !== text && !text.includes('<'))
  .map(([key, text]) => {
    const fixed = text.split(/\{\{\w+\}\}/);
    return { key, text, fixed: fixed.join(''), pattern: new RegExp('^' + fixed.map(escape).join('.+') + '$') };
  })
  .filter((x) => x.fixed === x.text || (x.fixed.match(/[a-z]/gi)?.length ?? 0) >= 6);
/** Longer English sentences are also looked for inside texts that were put together from several pieces. */
const PHRASES = ENGLISH.filter((x) => x.fixed === x.text && x.text.length >= 15);

/** The texts a person sees in the open tab and the header: words, and labels, titles and placeholders. */
const shownTexts = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const mine = (el: Element) => !el.closest('[data-user-text]');
    const seen = (el: Element) => el.tagName === 'OPTION' || el.checkVisibility();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      const text = node.textContent?.trim();
      if (el && text && mine(el) && seen(el) && !['SCRIPT', 'STYLE'].includes(el.tagName)) out.push(text);
    }
    for (const el of document.body.querySelectorAll('[aria-label], [title], [placeholder]')) {
      if (!mine(el) || !seen(el)) continue;
      for (const attr of ['aria-label', 'title', 'placeholder']) {
        const v = el.getAttribute(attr)?.trim();
        if (v) out.push(v);
      }
    }
    return out;
  });

/** English left on the page: whole texts that are an English text, and English sentences inside longer ones. */
async function englishOn(page: Page): Promise<string[]> {
  const found: string[] = [];
  for (const text of await shownTexts(page)) {
    const whole = ENGLISH.find((x) => x.pattern.test(text));
    const inside = PHRASES.find((x) => text.includes(x.text));
    if (whole || inside) found.push(`"${text}" (${(whole ?? inside)!.key})`);
  }
  return found;
}

/** Choose a language on the Settings tab, by the group's and the choice's visible names. */
async function chooseLanguage(page: Page, group: string, choice: string) {
  await page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: choice }).click();
}

test.afterEach(async ({ request }) => {
  // Whatever happened, the next tests get the default language back (English in this browser).
  await request.put('/api/settings', { data: { language: 'system' } });
});

test('in Spanish no English is left on any tab, and the choice stays after a reload', async ({ page }) => {
  await openView(page, 'settings');
  await page.evaluate(() => Object.assign(window, { notReloaded: true }));
  await chooseLanguage(page, 'Language', 'Español');

  // At once, without a reload: the tabs, <html lang> and the status line.
  await expect(page.getByRole('tab', { name: 'Registro' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('#settings-status')).toHaveText('✓ Guardado');
  expect(await page.evaluate(() => 'notReloaded' in window)).toBe(true);

  // Saved: a reload comes back in Spanish.
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('html')).toHaveAttribute('data-language', 'es');
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Ajustes');

  const left: string[] = [];
  for (const { view } of TABS) {
    await page.goto('/#' + (view === 'stats' ? 'stats&range=3m' : view));
    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('#view-' + view)).toBeVisible();
    // Open what is folded away, so its words are checked too.
    if (view === 'stats') {
      await page.locator('details.allpairs > summary').click();
      await page.locator('#chart-table summary').click();
    }
    if (view === 'timeline') await page.locator('details.ev-numbers > summary').first().click();
    if (view === 'missing' && (await page.locator('#missing-skipped summary').count()))
      await page.locator('#missing-skipped summary').click();
    left.push(...(await englishOn(page)).map((x) => view + ': ' + x));
  }
  expect(left, 'English on the Spanish page').toEqual([]);

  // Back to the default, which is English in this browser.
  await page.goto('/#settings');
  await page.reload();
  await chooseLanguage(page, 'Idioma', 'Sistema');
  await expect(page.getByRole('tab', { name: 'Settings' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
