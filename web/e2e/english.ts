// The page's own words left in English while it speaks Spanish. Names the user wrote ([data-user-text]) are skipped: they are
// never translated. Shared by spanish.spec.ts and everywhere.spec.ts.
import type { Page } from '@playwright/test';
import en from '../src/locales/en.json' with { type: 'json' };
import es from '../src/locales/es.json' with { type: 'json' };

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
    // A message keeps the words it was said in, and nobody can change the language with something open over it.
    const over = document.querySelector('dialog[open]');
    const isBehind = (el: Element) => over !== null && !over.contains(el) && el.closest('.noticebar') !== null;
    const mine = (el: Element) => !el.closest('[data-user-text]') && !isBehind(el);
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
export async function englishOn(page: Page): Promise<string[]> {
  const found: string[] = [];
  for (const text of await shownTexts(page)) {
    const whole = ENGLISH.find((x) => x.pattern.test(text));
    const inside = PHRASES.find((x) => text.includes(x.text));
    if (whole || inside) found.push(`"${text}" (${(whole ?? inside)!.key})`);
  }
  return found;
}
