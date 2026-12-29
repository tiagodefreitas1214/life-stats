// How your metrics move together, on the demo (docs/specs/design/stats-patterns.md): the links in short sentences, any
// two metrics from their lists, the pair kept in the address, its three drawings read by mouse, keyboard and finger,
// both opened in the main chart, and on a phone the pair brought into view.
import type { Page } from '@playwright/test';
import { expect, finger, mainChart, openView, test, useSettings } from './fixtures';

const pair = (page: Page) => page.locator('#corr-detail');
const drawing = (page: Page) => pair(page).getByRole('slider');
const label = (page: Page) => pair(page).locator('.reading-label');

/** Two metrics chosen by name from the two lists. */
async function choosePair(page: Page, first: string, second: string) {
  await page.locator('#corr-first').selectOption({ label: first });
  await page.locator('#corr-second').selectOption({ label: second });
}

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

test('a pair is said, compared in two groups and drawn three ways, read by mouse and by keyboard', async ({ page }) => {
  await openView(page, 'stats');
  await choosePair(page, 'Sleep', 'Energy');
  await expect(pair(page).getByRole('heading', { level: 3 })).toContainText('Sleep');
  await expect(pair(page).locator('.pr-half')).toHaveCount(2);
  for (const view of ['Average', 'Each day', 'Over time']) {
    await pair(page).getByRole('radio', { name: view }).check();
    const chart = drawing(page);
    await chart.scrollIntoViewIfNeeded();
    const { x, y, width, height } = (await chart.boundingBox())!;
    for (const at of [0.1, 0.5, 0.95]) {
      await page.mouse.move(x + width * at, y + height / 2);
      await expect(label(page)).toBeVisible();
      await expect(label(page)).toContainText('Energy');
      const said = (await label(page).boundingBox())!;
      expect(said.x).toBeGreaterThanOrEqual(0);
      expect(said.x + said.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    }
    await page.mouse.move(0, 0);
    await expect(label(page)).toBeHidden();
    await chart.focus();
    await page.keyboard.press('Home');
    await expect(label(page)).toBeVisible();
    const first = await chart.getAttribute('aria-valuetext');
    await page.keyboard.press('ArrowRight');
    await expect(chart).not.toHaveAttribute('aria-valuetext', first!);
  }
  // The drawing chosen stays for the next pair; a yes or no has a column for each answer.
  await choosePair(page, 'Exercise', 'Water');
  await expect(pair(page).getByRole('radio', { name: 'Over time' })).toBeChecked();
  await pair(page).getByRole('radio', { name: 'Average' }).check();
  await expect(pair(page).locator('.pr-under')).toHaveText('Without ExerciseWith Exercise');
});

test('both are opened in the main chart, the first one first', async ({ page }) => {
  await openView(page, 'stats');
  await choosePair(page, 'Sleep', 'Energy');
  await pair(page).getByRole('button', { name: 'Open both in the main chart' }).click();
  await expect(mainChart(page)).toBeInViewport();
  const chart = page.locator('#chart-panel');
  await expect(chart).toContainText('Sleep');
  await expect(chart).toContainText('Energy');
  await expect(page).toHaveURL(/metric=[^&]+&compare=[^&]+/);
});

for (const [width, height] of [
  [1280, 800],
  [390, 800],
] as const)
  test(`"Explain this pair" goes down to it over cards that were never drawn, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openView(page, 'stats');
    await page.locator('#chart-metric').selectOption({ label: 'Sleep' });
    await page.locator('#chart-compare').selectOption({ label: 'Energy' });
    await page.getByRole('button', { name: 'Explain this pair' }).click();
    // Where it stays, right under what sticks to the top, however tall the cards on the way turned out to be.
    const under = await page.locator('#corr-pair').evaluate((el) => {
      const px = (value: string) => Number.parseFloat(value) || 0;
      return px(getComputedStyle(el).scrollMarginTop) + px(getComputedStyle(document.documentElement).scrollPaddingTop);
    });
    await expect
      .poll(async () => Math.abs((await page.locator('#corr-pair').boundingBox())!.y - under), { timeout: 10_000 })
      .toBeLessThan(2);
    await expect(pair(page).getByRole('heading', { level: 3 })).toContainText('Sleep');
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

  test('a finger reads the drawing, and every kind of pair fits in its three drawings', async ({ page }) => {
    test.slow(); // seven pairs, three drawings of each
    await useSettings(page, { textSize: 'large', language: 'es' });
    await openView(page, 'stats');
    const names = await page.locator('#corr-first option').allTextContents();
    expect(names).toContain('Phone screen time');
    const pairs = [
      ['Sleep', 'Phone screen time'],
      ['Phone screen time', 'Exercise'],
      ['Exercise', 'Water'],
      ['Alcohol', 'Sugary drinks'],
      ['Sugary drinks', 'Alcohol'],
      ['Weight', 'Alcohol'],
      ['Energy', 'Weight'],
    ] as const;
    for (const [first, second] of pairs) {
      await choosePair(page, first, second);
      for (const view of await pair(page).getByRole('radio').all()) {
        await view.check();
        await expect(drawing(page)).toBeVisible();
        expect([first, second, await sideways(page)]).toEqual([first, second, []]);
      }
    }
    await pair(page).getByRole('radio', { name: 'Media' }).check();
    await drawing(page).scrollIntoViewIfNeeded();
    const { x, y, width, height } = (await drawing(page).boundingBox())!;
    const one = await finger(page);
    await one.to('touchStart', x + width * 0.3, y + height / 2);
    await one.lift();
    await expect(label(page)).toBeVisible();
    await expect(label(page)).toContainText('Weight');
  });
});
