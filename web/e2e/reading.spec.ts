// The text size from end to end: saved, on <html> and still there after a reload; at the large size no control cuts
// off its text on any tab, in English or in Spanish; and nothing goes past the edge of a narrow phone.
import type { Page } from '@playwright/test';
import { choose, expect, openView, test } from './fixtures';
import { PALETTES, forEachView, useLook } from './views';

const checked = (page: Page, group: string) =>
  page.getByRole('radiogroup', { name: group }).getByRole('radio', { checked: true });

test('the text size is saved, goes on the page at once and stays after a reload', async ({ page }) => {
  await openView(page, 'settings');
  const html = page.locator('html');
  const bodyFont = () => page.evaluate(() => getComputedStyle(document.body).fontSize);
  expect(await bodyFont()).toBe('15px');
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?Inter"?,/);

  await choose(page, 'Text size', 'Large');
  await expect(html).toHaveAttribute('data-text-size', 'large');
  expect(await bodyFont()).toBe('17.25px'); // 15px × 1.15

  await page.reload();
  await expect(html).toHaveAttribute('data-text-size', 'large');
  await expect(checked(page, 'Text size')).toHaveValue('large');

  await choose(page, 'Text size', 'Small');
  expect(await bodyFont()).toBe('13.5px'); // 15px × 0.9
});

/** Controls on the page whose text doesn't fit their box: wider or taller than it, so it is cut off or spills. */
function cutOff(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const controls = 'button, select, input, textarea, summary, label, [role="tab"], [role="radio"], a';
    for (const el of document.querySelectorAll<HTMLElement>(controls)) {
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height || getComputedStyle(el).visibility === 'hidden') continue;
      const wide = el.scrollWidth - el.clientWidth > 1;
      const tall = el.scrollHeight - el.clientHeight > 1;
      if (!wide && !tall) continue;
      const name = (el.getAttribute('aria-label') || el.textContent || (el as HTMLInputElement).value || '').trim();
      found.push(
        `${el.tagName.toLowerCase()} "${name.slice(0, 40)}": ${el.scrollWidth}×${el.scrollHeight} in ${el.clientWidth}×${el.clientHeight}`,
      );
    }
    return found;
  });
}

for (const language of ['en', 'es']) {
  test(`at the large text size no control cuts off its text: ${language}`, async ({ page }) => {
    test.slow(); // 6 views: on a busy PC they take more than the usual 30 s
    await useLook(page, PALETTES[0], 'light', { textSize: 'large', language });
    await forEachView(page, async (view) => {
      await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
      expect(await cutOff(page), `${view} in ${language}`).toEqual([]);
    });
  });
}

/** What sticks out past the window's right edge: the page's own width, and the widest elements that cause it. */
function sideways(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= width) return [];
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      const box = el.getBoundingClientRect();
      if (box.width && box.right > width + 1 && !el.closest('[data-scroll-x]')) {
        const name = (el.getAttribute('aria-label') || el.id || el.className || el.tagName).toString();
        out.push(`${el.tagName.toLowerCase()} ${name.slice(0, 50)}: right edge at ${Math.round(box.right)}`);
      }
    }
    return [`page ${document.documentElement.scrollWidth} px wide in ${width}`, ...out.slice(0, 5)];
  });
}

for (const language of ['en', 'es']) {
  test(`at 360 px no view scrolls sideways: ${language}`, async ({ page }) => {
    test.slow(); // 6 views
    await page.setViewportSize({ width: 360, height: 800 });
    await useLook(page, PALETTES[0], 'light', { language });
    await forEachView(page, async (view) => {
      expect(await sideways(page), `${view} in ${language}`).toEqual([]);
    });
  });
}
