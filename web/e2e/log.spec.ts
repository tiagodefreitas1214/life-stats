// The Log tab in the real page, on the demo: what is saved for one day stays with that day while you move between
// days, and deleting a day empties it; controls keep their place whatever they show; the category bar lets the page
// show through until it sticks. Values are compared with what the day held before, since other tests change the same
// demo log.
import { expect, openView, test } from './fixtures';
import type { Locator, Page } from '@playwright/test';
import { STYLES, useLook, useMetricView } from './views';

const coffee = (page: Page) => page.getByRole('textbox', { name: 'Coffee', exact: true });
const happiness = (page: Page) => page.getByRole('slider', { name: 'Happiness & enjoyment' });
const HINT = 'not rated — drag to rate';
const saved = (page: Page) => page.getByRole('status').filter({ hasText: 'Saved for' });

/** Press + on Coffee `times` times and wait until the day is saved; answers with the value it shows. */
async function addCoffee(page: Page, times: number) {
  for (let i = 0; i < times; i++) await page.getByRole('button', { name: 'Increase Coffee' }).click();
  await expect(saved(page)).toBeVisible();
  return coffee(page).inputValue();
}

test("moving to another day and back keeps both days' values", async ({ page }) => {
  await openView(page, 'today');
  const today = await addCoffee(page, 1);

  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.locator('#day-eyebrow')).toHaveText('Yesterday');
  const yesterday = await addCoffee(page, 2);

  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(page.locator('#day-eyebrow')).toHaveText('Today');
  await expect(coffee(page)).toHaveValue(today);
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(coffee(page)).toHaveValue(yesterday);

  await page.reload();
  await expect(coffee(page)).toHaveValue(today);
});

test('deleting a day empties it', async ({ page }) => {
  await openView(page, 'today');
  const day = new Date(Date.now() - 20 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('Pick a day').fill(day);
  await expect(page.locator('#day-eyebrow')).toHaveText(/days ago$/);
  await addCoffee(page, 1); // so the day surely holds something

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete this day' }).click();
  await expect(page.getByRole('status')).toHaveText('Deleted');
  await expect(page.getByRole('button', { name: 'Delete this day' })).toBeHidden();

  await page.reload();
  await page.getByLabel('Pick a day').fill(day);
  await expect(page.getByRole('status')).toHaveText('Not logged yet');
  await expect(page.getByRole('button', { name: 'Delete this day' })).toBeHidden();
});

/** Leave Happiness unrated: press Clear if it is rated, and wait until Clear is gone. */
async function unrate(page: Page) {
  const clear = page.locator('#card-happiness').getByRole('button', { name: 'Clear' });
  if (await clear.isVisible()) await clear.click();
  await expect(clear).toBeHidden();
}

/** Where each control sits on the page, to the pixel (a click may scroll, so not on screen). */
const places = (controls: Locator[]) =>
  Promise.all(
    controls.map((c) =>
      c.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return { x: box.x + scrollX, y: box.y + scrollY, width: box.width, height: box.height };
      }),
    ),
  );

test('cards: an unrated slider shows the hint and no Clear; a rated one shows "/ 10" and Clear', async ({ page }) => {
  await openView(page, 'today');
  const card = page.locator('#card-happiness');
  await unrate(page);
  await expect(card.getByText(HINT)).toBeVisible();
  await expect(card.getByText('/ 10', { exact: true })).toBeHidden();

  await happiness(page).fill('7');
  await expect(card.getByText('/ 10', { exact: true })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Clear' })).toBeVisible();
  await expect(card.getByText(HINT)).toBeHidden();
});

test.describe('compact rows', () => {
  test.afterEach(async ({ request }) => {
    // Whatever happened, the next tests get cards and the default look back.
    await useMetricView(request, 'cards');
    await useLook(request, 'fieldnotes', 'system');
  });

  // Each style draws the numbers in its own font, so each gets the check.
  for (const style of STYLES) {
    test(`a slider and a number box keep their place whatever they show: ${style}`, async ({ page, request }) => {
      await useLook(request, style, 'light');
      await useMetricView(request, 'rows');
      await openView(page, 'today');
      const slider = happiness(page);
      const more = page.getByRole('button', { name: 'Increase Happiness & enjoyment' });
      const controls = [slider, page.getByRole('button', { name: 'Decrease Happiness & enjoyment' }), more];

      await unrate(page);
      // Unrated, a row shows "– / 10" like a rated one; the hint is the slider's tooltip.
      await expect(page.locator('#card-happiness').getByText(HINT)).toBeHidden();
      await expect(slider).toHaveAttribute('title', HINT);
      const unrated = await places(controls);
      await more.click(); // + rates it
      await expect(slider).not.toHaveAttribute('title');
      expect(await places(controls), 'Happiness rated with +').toEqual(unrated);
      for (const value of ['7', '10', '7.25']) {
        await slider.fill(value);
        await expect(slider).toHaveValue(value);
        expect(await places(controls), `Happiness at ${value}`).toEqual(unrated);
      }

      const box = coffee(page);
      const steppers = [box, page.getByRole('button', { name: 'Increase Coffee' })];
      await box.fill('');
      const blank = await places(steppers);
      for (const value of ['1', '12']) {
        await box.fill(value);
        await expect(box).toHaveValue(value);
        expect(await places(steppers), `Coffee at ${value}`).toEqual(blank);
      }
    });
  }
});

test('the category bar lets the page show at the top, and has a background only while stuck over the cards', async ({
  page,
}) => {
  await openView(page, 'today');
  const bar = page.getByRole('navigation', { name: 'Jump to a category' });
  // The bar's own boxes (the nav and anything in it but the chips): a colour or a blur of their own.
  const hasBackground = () =>
    bar.evaluate((nav) =>
      [nav, ...nav.querySelectorAll(':scope > :not(button)')].some((el) => {
        const look = getComputedStyle(el);
        return look.backgroundColor !== 'rgba(0, 0, 0, 0)' || look.backdropFilter !== 'none';
      }),
    );
  expect(await hasBackground()).toBe(false);

  await page.evaluate(() => window.scrollTo(0, 1500));
  await expect.poll(async () => (await bar.boundingBox())?.y).toBeLessThan(1); // stuck at the top
  await expect.poll(hasBackground).toBe(true);

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(hasBackground).toBe(false);
});
