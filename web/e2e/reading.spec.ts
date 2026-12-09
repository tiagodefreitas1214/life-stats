// The reading settings from end to end: the week start, the font and the text size are saved, go on <html> and stay
// after a reload; and at the large text size no control cuts off its text, in any style, on any tab or in the Log's
// compact rows.
import type { Page } from '@playwright/test';
import { expect, openView, test } from './fixtures';
import { forEachView, useLook } from './views';

const DEFAULTS = { weekStart: 'monday', font: 'default', textSize: 'normal' };

test.afterEach(async ({ request }) => {
  // Whatever happened, the next tests get the default look back.
  await useLook(request, 'fieldnotes', 'system');
  await request.put('/api/settings', { data: DEFAULTS });
});

/** Choose on the Settings tab, by the group's and the choice's visible names, and wait until it is saved. */
async function choose(page: Page, group: string, choice: string) {
  await page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: choice, exact: true }).click();
  await expect(page.locator('#settings-status')).toHaveText('✓ Saved');
}

const checked = (page: Page, group: string) =>
  page.getByRole('radiogroup', { name: group }).getByRole('radio', { checked: true });

test('week start, font and text size are saved, go on the page at once and stay after a reload', async ({ page }) => {
  await openView(page, 'settings');
  const html = page.locator('html');
  const bodyFont = () => page.evaluate(() => getComputedStyle(document.body).fontSize);
  expect(await bodyFont()).toBe('15px');

  await choose(page, 'Week starts on', 'Sunday');
  await choose(page, 'Font', 'Inter');
  await choose(page, 'Text size', 'Large');
  await expect(html).toHaveAttribute('data-week-start', 'sunday');
  await expect(html).toHaveAttribute('data-font', 'inter');
  await expect(html).toHaveAttribute('data-text-size', 'large');
  expect(await bodyFont()).toBe('17.25px'); // 15px × 1.15
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?Inter"?,/);

  await page.reload();
  await expect(html).toHaveAttribute('data-week-start', 'sunday');
  await expect(html).toHaveAttribute('data-font', 'inter');
  await expect(html).toHaveAttribute('data-text-size', 'large');
  await expect(checked(page, 'Week starts on')).toHaveText('Sunday');
  await expect(checked(page, 'Font')).toHaveText('Inter');
  await expect(checked(page, 'Text size')).toHaveText('Large');

  // The week now starts on Sunday: By weekday begins with it.
  await openView(page, 'stats&range=3m');
  await expect(page.locator('#weekdays thead th').nth(1)).toHaveText('Sun');

  await openView(page, 'settings');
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

for (const style of ['fieldnotes', 'graphite', 'daylight']) {
  test(`at the large text size no control cuts off its text: ${style}`, async ({ page, request }) => {
    test.slow(); // 7 views: on a busy PC they take more than the usual 30 s
    await useLook(request, style, 'light');
    expect((await request.put('/api/settings', { data: { textSize: 'large' } })).ok()).toBe(true);
    await forEachView(page, style, async (view) => {
      await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large');
      expect(await cutOff(page), `${view} in ${style}`).toEqual([]);
    });
  });
}
