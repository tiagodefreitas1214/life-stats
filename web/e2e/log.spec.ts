// The Log tab in the real page, on the demo: what is saved for one day stays with that day while you move between
// days, and deleting a day empties it; controls keep their place whatever they show; the category bar lets the page
// show through until it sticks. Values are compared with what the day held before, since other tests change the same
// demo log.
import { expect, loaded, openView, test, useSettings } from './fixtures';
import type { Locator, Page } from '@playwright/test';
import { STYLES, useLook } from './views';

const coffee = (page: Page) => page.getByRole('textbox', { name: 'Coffee', exact: true });
const happiness = (page: Page) => page.getByRole('slider', { name: 'Happiness & enjoyment' });
/** The card around Happiness: a card's id holds its metric's id, which each database makes anew. */
const happinessCard = (page: Page) => page.locator('[id^="card-"]').filter({ has: happiness(page) });
const HINT = 'not rated — drag to rate';
const saved = (page: Page) => page.getByRole('status').filter({ hasText: 'Saved for' });

const plusOne = (page: Page) => page.getByRole('button', { name: 'Add 1 to Coffee' });
const undoPlusOne = (page: Page) => page.getByRole('button', { name: 'Undo the last +1 of Coffee' });

/** Start the open day with no Coffee: a correction to nothing, when it holds any. */
async function clearCoffee(page: Page) {
  if (!(await coffee(page).inputValue())) return;
  await coffee(page).fill('');
  await expect(saved(page)).toBeVisible();
}

/** Press +1 on Coffee `times` times and wait until the day is saved; answers with the value it shows. */
async function addCoffee(page: Page, times: number) {
  const before = Number((await coffee(page).inputValue()) || 0);
  for (let i = 0; i < times; i++) await plusOne(page).click();
  await expect(coffee(page)).toHaveValue(String(before + times));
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
  const clear = happinessCard(page).getByRole('button', { name: 'Clear' });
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
  const card = happinessCard(page);
  await unrate(page);
  await expect(card.getByText(HINT)).toBeVisible();
  await expect(card.getByText('/ 10', { exact: true })).toBeHidden();

  await happiness(page).fill('7');
  await expect(card.getByText('/ 10', { exact: true })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Clear' })).toBeVisible();
  await expect(card.getByText(HINT)).toBeHidden();
});

test.describe('compact rows', () => {
  // Each style draws the numbers in its own font, so each gets the check.
  for (const style of STYLES) {
    test(`a slider and a number box keep their place whatever they show: ${style}`, async ({ page }) => {
      await useLook(page, style, 'light', { metricView: 'rows' });
      await openView(page, 'today');
      const slider = happiness(page);
      const more = page.getByRole('button', { name: 'Increase Happiness & enjoyment' });
      const controls = [slider, page.getByRole('button', { name: 'Decrease Happiness & enjoyment' }), more];

      await unrate(page);
      // Unrated, a row shows "– / 10" like a rated one; the hint is the slider's tooltip.
      await expect(happinessCard(page).getByText(HINT)).toBeHidden();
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
      const steppers = [box, plusOne(page)];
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

/**
 * What a slider's card shows, measured in one go, to the tenth of a pixel: the left edges of "/ 10" and Clear in the
 * card (0 while hidden), the bar's length, the card's height and the number.
 */
const sliderCard = (card: Locator) =>
  card.evaluate((el) => {
    const x = el.getBoundingClientRect().x;
    const box = (selector: string) => el.querySelector(selector)!.getBoundingClientRect();
    const tenth = (n: number) => Math.round(n * 10) / 10;
    const left = (selector: string) => (box(selector).width ? tenth(box(selector).x - x) : 0);
    return {
      edges: { of: left('.sliderhead .of'), clear: left('.sliderhead .textbtn') },
      size: { height: tenth(el.getBoundingClientRect().height), bar: tenth(box('input[type="range"]').width) },
      number: el.querySelector('.readout')!.textContent,
    };
  });

test.describe('the slider’s number keeps its place over the whole range', () => {
  // Every value from 0 to 10 in 0.25s: the number shows its step's decimals in a box as wide as "10.00", so "/ 10",
  // Clear, the bar and the card's height never move, rated or not.
  for (const language of ['en', 'es'] as const)
    for (const metricView of ['cards', 'rows'] as const)
      for (const width of [390, 0])
        test(`${language}, ${metricView}, ${width ? width + ' px' : 'full width'}`, async ({ page }) => {
          test.slow(); // 41 values, each saved
          if (width) await page.setViewportSize({ width, height: 900 });
          await useSettings(page, { language, metricView });
          await page.goto('/#today'); // the Log, in either language
          await page.reload();
          await loaded(page);
          const slider = happiness(page);
          const card = happinessCard(page);
          const clear = card.locator('.sliderhead .textbtn'); // "Clear", "Borrar"
          if (await clear.isVisible()) await clear.click();
          await expect(card.locator('.slider.unset')).toBeVisible();
          const unrated = await sliderCard(card);

          await slider.focus();
          await page.keyboard.press('Home'); // rates it at 0
          await expect(slider).toHaveValue('0');
          const { edges } = await sliderCard(card);
          // Compact rows keep "/ 10" and Clear's place while unrated; cards hide them.
          if (metricView === 'rows') expect(edges, 'unrated, then 0').toEqual(unrated.edges);
          for (let i = 0; i <= 40; i++) {
            if (i > 0) await page.keyboard.press('ArrowRight');
            const value = i / 4;
            await expect(slider).toHaveValue(String(value));
            const now = await sliderCard(card);
            const said = value.toFixed(2);
            expect(now.number).toBe(language === 'es' ? said.replace('.', ',') : said);
            expect(now.edges, `"/ 10" and Clear at ${value}`).toEqual(edges);
            expect(now.size, `the card and the bar at ${value}, as unrated`).toEqual(unrated.size);
          }
        });
});

test('20 quick taps on +1 make 20, with another value saved in the middle, and are still there after a reload', async ({
  page,
}) => {
  await openView(page, 'today');
  const box = coffee(page);
  await clearCoffee(page);
  for (let i = 0; i < 10; i++) await plusOne(page).click();
  const outdoors = page.getByRole('textbox', { name: 'Time outdoors', exact: true });
  await page.getByRole('button', { name: 'Increase Time outdoors' }).click();
  const outside = await outdoors.inputValue();
  for (let i = 0; i < 10; i++) await plusOne(page).click();
  await expect(box).toHaveValue('20');
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(box).toHaveValue('20');
  await expect(outdoors).toHaveValue(outside);
});

test('3 taps, a correction to 5 and one more tap make 6; Undo +1 takes back only that tap', async ({ page }) => {
  await openView(page, 'today');
  const box = coffee(page);
  await clearCoffee(page);
  for (let i = 0; i < 3; i++) await plusOne(page).click();
  await expect(box).toHaveValue('3');
  await box.fill('5');
  await expect(undoPlusOne(page)).toBeHidden(); // the taps before a correction are part of the total it says
  await box.blur();
  await expect(saved(page)).toBeVisible();
  await plusOne(page).click();
  await expect(box).toHaveValue('6');
  await undoPlusOne(page).click();
  await expect(box).toHaveValue('5');
  await expect(undoPlusOne(page)).toBeHidden();
  await expect(plusOne(page)).toBeFocused();
  await page.reload();
  await expect(box).toHaveValue('5');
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

test('a dialog opened from a card’s menu and closed with Esc gives the focus back to the menu’s ⋯', async ({
  page,
}) => {
  await openView(page, 'today');
  const water = page.locator('.metric').filter({ has: page.locator('.name', { hasText: /^Water$/ }) });
  const menu = water.getByLabel('Options for Water');
  for (const [choice, title] of [
    ['Edit', 'Water'],
    ['History', 'History'],
    ['Pause…', 'Pause Water'],
    ['Delete', 'Delete Water?'],
  ]) {
    await menu.focus();
    await page.keyboard.press('Enter');
    await water.getByRole('button', { name: choice, exact: true }).focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(title!);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(menu, choice).toBeFocused();
  }
});
