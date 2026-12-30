// The year goals at the limits of what the app allows (src/testing/goalExtremes.ts): names of 60 letters, one with no space
// in it, a billion with three decimals, a list of 100, terms of one day and of ten years. Each is drawn whole, on its card or in
// its line and in its sheet, on the narrowest phone with the largest text, on a tablet and on a laptop: nothing sideways, no
// letter cut or outside its card, and nothing over a control. On the Vite dev server, whose modules a test can call.
import type { Page } from '@playwright/test';
import { expect, openView, settled, test } from './fixtures';
import { check } from './walk';

/** Those goals in the page, on a repository that holds nothing else. */
const withExtremes = (page: Page) =>
  page.evaluate(async () => {
    const load = (path: string) => import(path) as Promise<Record<string, (...all: unknown[]) => unknown>>;
    const [data, extremes, fixtures] = await Promise.all(
      ['/src/data.ts', '/src/testing/goalExtremes.ts', '/src/testing/fixtures.ts'].map(load),
    );
    const goals = (extremes!.goalExtremes!(data!.today!()) as object[]).map((goal) => ({ ...goal, tag: null }));
    data!.setRepository!(fixtures!.memoryRepository!(undefined, [], undefined, goals));
    data!.setYearGoals!({ goals, deleted: [] });
  });

/** The texts that can't be read whole: cut by what holds them, or outside the card, the sheet or the control they are in. */
const cut = (page: Page, scope: string) =>
  page.evaluate((scope) => {
    const found = new Set<string>();
    for (const root of document.querySelectorAll(scope)) {
      const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = words.nextNode(); node; node = words.nextNode()) {
        const holder = node.parentElement!;
        if (!node.textContent!.trim() || !holder.checkVisibility({ visibilityProperty: true })) continue;
        if (holder.closest('.vh, [aria-hidden="true"], .goal-rest, #edit-why')) continue; // both are cut on purpose, with a way to the rest
        const range = document.createRange();
        range.selectNodeContents(node);
        const letters = range.getBoundingClientRect();
        for (let el: Element | null = holder; el; el = el === root ? null : el.parentElement) {
          const { overflowX, display } = getComputedStyle(el);
          if (display === 'inline' || display === 'contents') continue;
          const slides = overflowX === 'auto' || overflowX === 'scroll';
          if (slides && el !== root && el.scrollWidth > el.clientWidth + 1) break; // a chart that is slid
          if (overflowX === 'visible' && el !== root && !el.matches('button, .surface')) continue;
          const box = el.getBoundingClientRect();
          if (letters.left < box.left - 1 || letters.right > box.right + 1)
            found.add(`“${node.textContent!.trim().slice(0, 40)}” out of ${el.tagName.toLowerCase()}.${el.className}`);
        }
      }
    }
    return [...found];
  }, scope);

for (const [width, height, size] of [
  [320, 640, 'large'],
  [768, 1024, 'large'],
  [1280, 900, 'normal'],
] as const)
  test(`at ${width} px with ${size} text, every goal is drawn whole, on the page and open`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width, height });
    await openView(page, 'timeline&side=goals');
    await page.locator('html').evaluate((html, size) => (html.dataset.textSize = size), size);
    await withExtremes(page);
    await page.locator('.goal-more').click();
    await page.locator('button.goal-grouphead').click();
    const all = page.locator('.goal, .goal-row');
    await expect(all).toHaveCount(20);
    // One out of view isn't laid out until it comes near (content-visibility).
    await page.addStyleTag({ content: '.goal-place, .goal, .goal-row { content-visibility: visible !important; }' });
    await check(page, 'the goals side', '#view-timeline');
    expect(await cut(page, '#view-timeline :is(.goal, .goal-group)')).toEqual([]);

    const sheet = page.locator('dialog.sheet[open]');
    for (let i = 0; i < 20; i++) {
      const one = all.nth(i);
      const name = `${await one.locator('.goal-opener').textContent()}, ${i + 1}`;
      await one.locator('.goal-opener').press('Enter');
      await expect(sheet).toBeVisible();
      const whole = async (what: string) => {
        await settled(page);
        await check(page, what, 'dialog[open]');
        expect(await cut(page, 'dialog[open]'), what).toEqual([]);
      };
      await whole(name);
      // The box that writes in it, on what it says of the largest number that was written.
      const box = sheet.locator('.goal-foot [aria-expanded="false"]');
      if (await box.count()) {
        await box.click();
        await whole(`${name}, its box`);
        await page.keyboard.press('Escape');
        await expect(sheet.locator('.goal-box')).toHaveCount(0);
      }
      if (i % 3 === 0 && (await sheet.getByRole('button', { name: 'Edit', exact: true }).count())) {
        await sheet.getByRole('button', { name: 'Edit', exact: true }).click();
        await expect(page.locator('dialog[open]').getByText('How it is measured')).toBeVisible();
        await whole(`${name}, to edit`);
      }
      await page.keyboard.press('Escape');
      await expect(page.locator('dialog[open]')).toHaveCount(0);
    }
  });
