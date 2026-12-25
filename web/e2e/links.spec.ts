// How your metrics move together, on the demo (docs/specs/design.md): the links in short sentences, any two metrics from
// their lists, the pair kept in the address, and on a phone the pair brought into view.
import type { Page } from '@playwright/test';
import { expect, openView, test, useSettings } from './fixtures';

/** What goes past the panel's edges, the page's own width or the grid that scrolls aside. */
const sideways = (page: Page) =>
  page.locator('#corr-panel').evaluate((panel) => {
    const { left, right } = panel.getBoundingClientRect();
    const out = [...panel.querySelectorAll('*')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && (r.left < left - 0.5 || r.right > right + 0.5);
    });
    const page = document.documentElement.scrollWidth > innerWidth ? ['the page'] : [];
    return [...page, ...out.map((e) => e.tagName + '.' + e.getAttribute('class'))];
  });

test('a link picked, the two swapped, and one metric’s links alone; the address keeps the pair', async ({ page }) => {
  await openView(page, 'stats');
  const links = page.locator('#corr-findings li button');
  await links.nth(1).click();
  await expect(links.nth(1)).toHaveAttribute('aria-pressed', 'true');
  const [first, second] = [page.locator('#corr-first'), page.locator('#corr-second')];
  const [a, b] = [await first.inputValue(), await second.inputValue()];
  await expect(page).toHaveURL(new RegExp(`pair=${a},${b}`));
  await page.getByRole('button', { name: 'Swap the two metrics' }).click();
  await expect(first).toHaveValue(b);
  await expect(second).toHaveValue(a);
  await expect(links.nth(1)).toHaveAttribute('aria-pressed', 'true'); // the same link, on the same day

  await page.getByRole('combobox', { name: 'Links of' }).selectOption({ label: 'Energy' });
  await expect(links.first()).toContainText('Energy');
  for (const text of await links.allTextContents()) expect(text).toContain('Energy');
  await expect(first).toHaveValue(b);

  await page.reload();
  await expect(first).toHaveValue(b);
  await expect(second).toHaveValue(a);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test('a link pressed brings its pair into view, and nothing goes sideways in large text and in Spanish', async ({
    page,
  }) => {
    await useSettings(page, { textSize: 'large', language: 'es' });
    await openView(page, 'stats');
    const link = page.locator('#corr-findings li button').last();
    await link.scrollIntoViewIfNeeded();
    await link.tap();
    await expect(link).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#corr-first')).toBeInViewport();
    expect(await sideways(page)).toEqual([]);
    await page.locator('#corr-lag label').last().click();
    await expect(page.locator('#corr-findings li button').first()).toContainText('al día siguiente');
    expect(await sideways(page)).toEqual([]);
  });
});
