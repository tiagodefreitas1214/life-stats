// The Log tab in the real page, on the demo: what is saved for one day stays with that day while you move between
// days, and deleting a day empties it; one row is open at a time, and nothing beside a number moves while it
// changes. Values are compared with what the day held before, since
// other tests change the same demo log.
import {
  dayMenu,
  expect,
  finger,
  loaded,
  numberIn,
  openRow,
  openView,
  row,
  rowSays,
  test,
  unfoldAll,
  useSettings,
} from './fixtures';
import type { Locator, Page } from '@playwright/test';

const HAPPINESS = 'Happiness & enjoyment';
const coffee = (page: Page) => rowSays(page, 'Coffee');
const saved = (page: Page) => page.getByRole('status').filter({ hasText: 'Saved for' });
const plusOne = (page: Page) => page.getByRole('button', { name: 'Add 1: Coffee' });
const undoPlusOne = (page: Page) => page.getByRole('button', { name: 'Undo the last +1 of Coffee' });
/** Close the open row with the keyboard, as Esc does from anywhere in it. */
const closeRow = async (page: Page, name: string) => {
  await row(page, name).locator('.metric-panel :is(input, button)').first().press('Escape');
  await expect(row(page, name)).not.toHaveClass(/is-open/);
};

/** Start the open day with no Coffee: a correction to nothing, when it holds any. */
async function clearCoffee(page: Page) {
  const box = await numberIn(page, 'Coffee');
  if (await box.inputValue()) {
    await box.fill('');
    await expect(saved(page)).toBeVisible();
  }
  await closeRow(page, 'Coffee');
}

/** Press +1 on Coffee `times` times and wait until the day is saved; answers with the total it shows. */
async function addCoffee(page: Page, times: number): Promise<string> {
  const before = Number(await coffee(page).textContent());
  for (let i = 0; i < times; i++) await plusOne(page).click();
  await expect(coffee(page)).toHaveText(String(before + times));
  await expect(saved(page)).toBeVisible();
  return String(before + times);
}

for (const width of [1280, 390]) {
  test(`a bar moves with a real mouse at ${width} px: pressed on its track, and dragged`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openView(page, 'today');
    await unfoldAll(page);
    for (const name of ['Energy', 'Water']) {
      const bar = (await openRow(page, name)).getByRole('slider', { name });
      const ends = await bar.evaluate((b) => [
        Number((b as HTMLInputElement).min),
        Number((b as HTMLInputElement).max),
      ]);
      const [min, max] = ends as [number, number];
      const share = async () => (Number(await bar.inputValue()) - min) / (max - min);
      const { x, y, width: wide, height } = (await bar.boundingBox())!;
      const at = (part: number) => [x + wide * part, y + height / 2] as const;
      await page.mouse.click(...at(0.8));
      expect(await share(), `${name}, pressed`).toBeCloseTo(0.8, 0);
      expect(await share()).toBeGreaterThan(0.65);
      await page.mouse.down(); // on the handle, where the press left it
      await page.mouse.move(...at(0.5), { steps: 5 });
      await page.mouse.move(...at(0.2), { steps: 5 });
      await page.mouse.up();
      expect(await share(), `${name}, dragged`).toBeLessThan(0.35);
      await expect(row(page, name)).toHaveClass(/is-open/);
    }
  });
}

test("moving to another day and back keeps both days' values", async ({ page }) => {
  await openView(page, 'today');
  const today = await addCoffee(page, 1);

  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.locator('#day-eyebrow')).toHaveText('Yesterday');
  const yesterday = await addCoffee(page, 2);

  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(page.locator('#day-eyebrow')).toHaveText('Today');
  await expect(coffee(page)).toHaveText(today);
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(coffee(page)).toHaveText(yesterday);

  await page.reload();
  await expect(coffee(page)).toHaveText(today);
});

test('deleting a day empties it', async ({ page }) => {
  await openView(page, 'today');
  const day = new Date(Date.now() - 20 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('Pick a day').fill(day);
  await expect(page.locator('#day-eyebrow')).toHaveText(/days ago$/);
  await addCoffee(page, 1); // so the day surely holds something

  page.once('dialog', (dialog) => void dialog.accept());
  await (await dayMenu(page)).getByRole('button', { name: 'Delete this day' }).click();
  await expect(page.getByRole('status')).toHaveText('Deleted');
  await expect((await dayMenu(page)).getByRole('button', { name: 'Delete this day' })).toHaveCount(0);

  await page.reload();
  await page.getByLabel('Pick a day').fill(day);
  await expect(page.getByRole('status')).toHaveText('Not logged yet');
});

/** Leave Happiness unrated, its row open: press Clear if it is rated, and wait until Clear is gone. */
async function unrate(page: Page, name = 'Clear') {
  const r = await openRow(page, HAPPINESS);
  const clear = r.getByRole('button', { name });
  if (await clear.isVisible()) await clear.click();
  await expect(clear).toBeHidden();
  return r;
}

/** Every control of an open row, pressed in the middle the way `press` does, and its bar pressed and dragged. */
async function useOpenRows(page: Page, press: (el: Locator) => Promise<void>, drag: (bar: Locator) => Promise<void>) {
  await openView(page, 'today');
  await unfoldAll(page);
  const water = await openRow(page, 'Water');
  const bar = water.getByRole('slider');
  await drag(bar);
  expect(Number(await bar.inputValue())).toBeLessThan(2); // of 6 L
  const now = Number(await bar.inputValue());
  await press(water.getByRole('button', { name: 'Increase Water' }));
  await expect(bar).toHaveValue(String(now + 0.25));
  await press(water.getByRole('button', { name: 'Decrease Water' }));
  await expect(bar).toHaveValue(String(now));
  await press(water.getByRole('button', { name: 'Clear' }));
  await expect(water.getByRole('textbox')).toHaveValue('');
  await press(water.getByRole('button', { name: 'Increase Water' }));
  await press(water.getByRole('button', { name: /^Done, .*: Water$/ }));
  await expect(water).not.toHaveClass(/is-open/);

  const weight = await openRow(page, 'Weight');
  const number = weight.getByRole('textbox');
  const quick = weight.getByRole('group', { name: 'Your usual values' }).getByRole('button');
  await press(quick.nth(1));
  await expect(quick.nth(1)).toHaveAttribute('aria-pressed', 'true');
  const chosen = parseFloat((await quick.nth(1).textContent())!);
  await expect(number).toHaveValue(String(chosen));
  await press(weight.getByRole('button', { name: 'Increase Weight' }));
  await expect(number).toHaveValue(String(Math.round(chosen * 10 + 1) / 10));
  await press(number);
  await expect(number).toBeFocused();
  await press(weight.getByRole('button', { name: /^Done, .*: Weight$/ }));
  await expect(weight).not.toHaveClass(/is-open/);

  // A level and one of two words: one press answers and closes, and pressed again it is taken back.
  const alcohol = await openRow(page, 'Alcohol');
  await press(alcohol.getByRole('button', { name: 'Moderate', exact: true }));
  await expect(alcohol).not.toHaveClass(/is-open/);
  await expect(rowSays(page, 'Alcohol')).toHaveText('Moderate');
  await openRow(page, 'Alcohol');
  await press(alcohol.getByRole('button', { name: 'Moderate', exact: true }));
  await expect(rowSays(page, 'Alcohol')).toHaveText('Pick');
  const sugary = row(page, 'Sugary drinks');
  await press(sugary.getByRole('button', { name: 'None', exact: true }));
  await openRow(page, 'Sugary drinks');
  await press(sugary.getByRole('button', { name: 'Had one', exact: true }));
  await expect(sugary).not.toHaveClass(/is-open/);
  await expect(rowSays(page, 'Sugary drinks')).toHaveText('Had one');
}

test('every control of an open row works with the mouse', async ({ page }) => {
  const press = async (el: Locator) => {
    await el.scrollIntoViewIfNeeded();
    const box = (await el.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  await useOpenRows(page, press, async (bar) => {
    await bar.scrollIntoViewIfNeeded();
    const { x, y, width, height } = (await bar.boundingBox())!;
    await page.mouse.click(x + width * 0.8, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width * 0.2, y + height / 2, { steps: 5 });
    await page.mouse.up();
  });
});

test.describe('by touch, at 390 px', () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true });

  test('every control of an open row works with a finger', async ({ page }) => {
    const press = async (el: Locator) => {
      await el.scrollIntoViewIfNeeded();
      const box = (await el.boundingBox())!;
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    };
    const touch = await finger(page);
    await useOpenRows(page, press, async (bar) => {
      await bar.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      const { x, y, width, height } = (await bar.boundingBox())!;
      const at = (part: number) => [x + width * part, y + height / 2] as const;
      await page.touchscreen.tap(...at(0.8));
      expect(Number(await bar.inputValue())).toBeGreaterThan(4);
      await touch.to('touchStart', ...at(0.8));
      for (const part of [0.6, 0.4, 0.2]) await touch.to('touchMove', ...at(part));
      await touch.lift();
    });
  });
});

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

test('one row is open at a time; opening one stores nothing, and Esc closes it with the focus on its button', async ({
  page,
}) => {
  await openView(page, 'today');
  const before = await page.locator('#savestate').textContent();
  const open = page.locator('#metrics .metric.is-open .name');
  for (const name of ['Sleep', HAPPINESS, 'Sleep quality']) {
    await openRow(page, name);
    await expect(open).toHaveText([name]);
  }
  const sleep = await openRow(page, 'Sleep');
  await expect(await numberIn(page, 'Sleep')).toBeFocused(); // with a mouse the number is ready to type
  await page.keyboard.press('Escape');
  await expect(open).toHaveCount(0);
  await expect(sleep.locator('.answer button')).toBeFocused();
  await page.waitForTimeout(900); // longer than the autosave waits
  expect(await page.locator('#savestate').textContent()).toBe(before);
});

test('a bar waits untouched, with no Clear; one arrow is an answer, and Done closes the row with it', async ({
  page,
}) => {
  await openView(page, 'today');
  const happy = await unrate(page);
  await expect(happy.locator('.slide')).toHaveClass(/is-untouched/);
  await expect(happy.getByRole('textbox')).toHaveValue('');
  await happy.getByRole('slider').focus();
  await page.keyboard.press('ArrowRight');
  await expect(happy.getByRole('textbox')).toHaveValue('5.25');
  await expect(happy.getByRole('button', { name: 'Clear' })).toBeVisible();
  await happy.getByRole('button', { name: `Done, 5.25: ${HAPPINESS}` }).click();
  await expect(happy).not.toHaveClass(/is-open/);
  await expect(rowSays(page, HAPPINESS)).toHaveText('5.25');
});

test('the total of a +1 and its button keep their place whatever the total', async ({ page }) => {
  await openView(page, 'today');
  await clearCoffee(page);
  // To a tenth of a pixel or so: the browser rounds a text's width to 1/32.
  const controls = [coffee(page), plusOne(page)];
  const still = (was: Awaited<ReturnType<typeof places>>) =>
    was.map((box) => Object.fromEntries(Object.entries(box!).map(([side, n]) => [side, expect.closeTo(n, 1)])));
  const blank = still(await places(controls));
  await plusOne(page).click();
  await expect(undoPlusOne(page)).toBeVisible(); // drawn before them: neither moves
  expect(await places(controls)).toEqual(blank);
  const box = await numberIn(page, 'Coffee');
  await box.fill('12');
  await expect(coffee(page)).toHaveText('12');
  expect(await places(controls), 'typed, the row open').toEqual(blank);
});

test('on a phone, the menu of the last row opens where the bar at the bottom doesn’t cover it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openView(page, 'today');
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const last = page.locator('#metrics .metric').last();
  await last.locator('summary').click();
  const box = (await last.locator('.menu-items').boundingBox())!;
  const bar = (await page.getByRole('tablist').boundingBox())!;
  expect(box.y).toBeGreaterThan(0);
  expect(box.y + box.height).toBeLessThan(bar.y);
  await last.getByRole('button', { name: 'Delete', exact: true }).click({ trial: true, timeout: 5000 });
});

/** Where everything in an open bar's row is, measured in one go to the tenth of a pixel, and its number. */
const barRow = (r: Locator) =>
  r.evaluate((el) => {
    const at = el.getBoundingClientRect();
    const tenth = (n: number) => Math.round(n * 10) / 10;
    const boxes = [...el.querySelectorAll('.bar-number, .bar-number input, .slide, .slide input, .slide-under *')];
    boxes.push(...el.querySelectorAll('.bar-row > button, .clear, .row-done'));
    return {
      number: el.querySelector<HTMLInputElement>('.bar-number input')!.value,
      height: tenth(at.height),
      places: boxes.map((e) => {
        const b = e.getBoundingClientRect();
        return [b.x - at.x, b.y - at.y, b.width].map(tenth);
      }),
    };
  });

test.describe('nothing beside a bar’s number moves over the whole range', () => {
  // Every value from 0 to 10 in 0.25s, and untouched: the number shows its step's decimals in a box as wide as "10.00",
  // and Clear keeps its place while there is nothing to clear, so the bar never changes under the finger.
  for (const language of ['en', 'es'] as const)
    for (const width of [390, 1280])
      test(`${language}, ${width} px`, async ({ page }) => {
        test.slow(); // 41 values, each saved
        await page.setViewportSize({ width, height: 900 });
        await useSettings(page, { language });
        await page.goto('/#today'); // the Log, in either language
        await page.reload();
        await loaded(page);
        const r = await unrate(page, language === 'es' ? 'Borrar' : 'Clear');
        const slider = r.getByRole('slider');
        const untouched = await barRow(r);
        expect(untouched.number).toBe('');

        await slider.focus();
        await page.keyboard.press('Home'); // rates it at 0
        await expect(slider).toHaveValue('0');
        for (let i = 0; i <= 40; i++) {
          if (i > 0) await page.keyboard.press('ArrowRight');
          const value = i / 4;
          await expect(slider).toHaveValue(String(value));
          const now = await barRow(r);
          const said = value.toFixed(2);
          expect(now.number).toBe(language === 'es' ? said.replace('.', ',') : said);
          expect([now.height, now.places], `at ${value}`).toEqual([untouched.height, untouched.places]);
        }
      });
});

test('20 quick taps on +1 make 20, with another value saved in the middle, and are still there after a reload', async ({
  page,
}) => {
  await openView(page, 'today');
  await clearCoffee(page);
  for (let i = 0; i < 10; i++) await plusOne(page).click();
  await openRow(page, 'Time outdoors');
  await page.getByRole('button', { name: 'Increase Time outdoors' }).click();
  await page.getByRole('button', { name: /^Done, .*: Time outdoors$/ }).click();
  const outside = (await rowSays(page, 'Time outdoors').textContent())!;
  for (let i = 0; i < 10; i++) await plusOne(page).click();
  await expect(coffee(page)).toHaveText('20');
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(coffee(page)).toHaveText('20');
  await expect(rowSays(page, 'Time outdoors')).toHaveText(outside);
});

test('3 taps, a correction to 5 and one more tap make 6; Undo +1 takes back only that tap', async ({ page }) => {
  await openView(page, 'today');
  await clearCoffee(page);
  for (let i = 0; i < 3; i++) await plusOne(page).click();
  await expect(coffee(page)).toHaveText('3');
  const box = await numberIn(page, 'Coffee');
  await expect(box).toHaveValue('3');
  await box.fill('5');
  await expect(undoPlusOne(page)).toBeHidden(); // the taps before a correction are part of the total it says
  await box.press('Enter');
  await expect(row(page, 'Coffee')).not.toHaveClass(/is-open/);
  await expect(saved(page)).toBeVisible();
  await plusOne(page).click();
  await expect(coffee(page)).toHaveText('6');
  await undoPlusOne(page).click();
  await expect(coffee(page)).toHaveText('5');
  await expect(undoPlusOne(page)).toBeHidden();
  await expect(plusOne(page)).toBeFocused();
  await page.reload();
  await expect(coffee(page)).toHaveText('5');
});

test('a dialog opened from a row’s menu and closed with Esc gives the focus back to the metric’s name', async ({
  page,
}) => {
  await openView(page, 'today');
  const water = row(page, 'Water');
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
