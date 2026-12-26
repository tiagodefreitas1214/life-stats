// The Log tab in the real page, on the demo: what is saved for one day stays with that day while you move between
// days, and deleting a day empties it; one row is open at a time, and nothing beside a number moves while it
// changes. Values are compared with what the day held before, since
// other tests change the same demo log.
import {
  dayMenu,
  expect,
  finger,
  finish,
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
/** The message at the foot of the page. */
const message = (page: Page) => page.locator('.noticebar-box .grow');

/** Start the open day with nothing logged in a metric: "Clear", when it holds something. The row ends closed. */
async function clearDay(page: Page, name: string) {
  const r = await openRow(page, name);
  const clear = r.getByRole('button', { name: `Clear: ${name}` });
  if (await clear.isVisible()) {
    await clear.click();
    await expect(message(page)).toContainText('was cleared in ' + name);
  } else await r.getByRole('button', { name: `Close: ${name}` }).click();
  await expect(r).not.toHaveClass(/is-open/);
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
  await press(water.getByRole('button', { name: /^Done, .*: Water$/ }));
  await expect(water).not.toHaveClass(/is-open/);
  await openRow(page, 'Water');
  await press(water.getByRole('button', { name: 'Clear: Water' }));
  await expect(water).not.toHaveClass(/is-open/);
  await expect(rowSays(page, 'Water')).toHaveText('Add');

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

  test('a press outside with a finger closes the row and says what wasn’t saved; scrolling with it doesn’t', async ({
    page,
  }) => {
    const press = async (el: Locator) => {
      await el.scrollIntoViewIfNeeded();
      await el.tap();
    };
    await closeOutside(page, press);
    const happy = await openRow(page, HAPPINESS);
    const touch = await finger(page);
    const y0 = await page.evaluate(() => scrollY);
    const from = (await happy.boundingBox())!.y > 400 ? 200 : 600; // on the page, out of the row
    await touch.to('touchStart', 195, from);
    for (const by of [20, 60, 100]) await touch.to('touchMove', 195, from - by);
    await touch.lift();
    await expect.poll(() => page.evaluate(() => scrollY)).not.toBe(y0);
    await expect(happy).toHaveClass(/is-open/);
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
  expect(await page.locator('#savestate').textContent()).toBe(before);
  await expect(message(page)).toHaveCount(0); // nothing was lost
});

test('a bar waits untouched, with no Clear; one arrow only shows, and Done stores it', async ({ page }) => {
  await openView(page, 'today');
  await clearDay(page, HAPPINESS);
  const happy = await openRow(page, HAPPINESS);
  const clear = happy.getByRole('button', { name: `Clear: ${HAPPINESS}` });
  await expect(happy.locator('.slide')).toHaveClass(/is-untouched/);
  await expect(happy.getByRole('textbox')).toHaveValue('');
  await happy.getByRole('slider').focus();
  await page.keyboard.press('ArrowRight');
  await expect(happy.getByRole('textbox')).toHaveValue('5.25');
  await expect(clear).toHaveCount(0);
  await happy.getByRole('button', { name: `Done, 5.25: ${HAPPINESS}` }).click();
  await expect(happy).not.toHaveClass(/is-open/);
  await expect(rowSays(page, HAPPINESS)).toHaveText('5.25');
  await openRow(page, HAPPINESS);
  await expect(clear).toBeVisible();
});

/** The heading of the day, outside any row, and what a press on it does with a row open and changed. */
async function closeOutside(page: Page, press: (el: Locator) => Promise<void>) {
  await openView(page, 'today');
  await unfoldAll(page);
  const sleep = row(page, 'Sleep');
  await clearDay(page, 'Sleep');
  await (await numberIn(page, 'Sleep')).fill('6.25');
  await press(page.locator('#day-eyebrow'));
  await expect(sleep).not.toHaveClass(/is-open/);
  await expect(message(page)).toHaveText('6.25 h wasn’t saved in Sleep');
  await press(page.getByRole('button', { name: 'Recover 6.25 h in Sleep' }));
  await expect(sleep).toHaveClass(/is-open/);
  await expect(sleep.getByRole('textbox')).toHaveValue('6.25');
  // Another row's button closes this one and opens that one, with one press.
  await press(row(page, 'Weight').locator('.btn-row'));
  await expect(page.locator('#metrics .metric.is-open .name')).toHaveText(['Weight']);
  await expect(message(page)).toHaveText('6.25 h wasn’t saved in Sleep');
  // And a +1 pressed with a row open counts once.
  const before = Number(await coffee(page).textContent());
  await press(plusOne(page));
  await expect(coffee(page)).toHaveText(String(before + 1));
  await expect(page.locator('#metrics .metric.is-open')).toHaveCount(0);
  await page.reload();
  await expect(coffee(page)).toHaveText(String(before + 1));
  await expect(rowSays(page, 'Sleep')).toHaveText('Add');
}

test('a press outside with the mouse closes the row and says what wasn’t saved; it still does its own thing, once', async ({
  page,
}) => {
  await closeOutside(page, (el) => el.click());
  // A drag that starts on the bar and ends out of the row leaves it open; scrolling and Tab do too.
  const happy = await openRow(page, HAPPINESS);
  await happy.getByRole('slider').scrollIntoViewIfNeeded();
  const bar = (await happy.getByRole('slider').boundingBox())!;
  const all = (await happy.boundingBox())!;
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width * 0.7, all.y + all.height + 30, { steps: 4 });
  await page.mouse.up();
  await page.mouse.wheel(0, 200);
  for (let i = 0; i < 8; i++) await page.keyboard.press('Tab');
  await expect(happy).toHaveClass(/is-open/);
  expect(await happy.evaluate((n) => n.contains(document.activeElement))).toBe(false);
});

test('closing the page with a change in an open row asks first; without one it doesn’t', async ({ page }) => {
  await openView(page, 'today');
  const asked: string[] = [];
  page.on('dialog', (d) => {
    asked.push(d.type());
    void d.accept();
  });
  await openRow(page, 'Sleep');
  await page.reload();
  expect(asked).toEqual([]);
  await (await numberIn(page, 'Sleep')).fill('6.25');
  await page.reload();
  expect(asked).toEqual(['beforeunload']);
  await expect(rowSays(page, 'Sleep')).toHaveText('Add');
});

test('Ctrl+S is the open row’s Done', async ({ page }) => {
  await openView(page, 'today');
  await (await numberIn(page, 'Sleep')).fill('6.25');
  await page.keyboard.press('Control+s');
  await expect(rowSays(page, 'Sleep')).toHaveText('6.25 h');
  await expect(saved(page)).toBeVisible();
  // From anywhere on the page too.
  await openRow(page, 'Weight');
  await page.getByRole('button', { name: 'Increase Weight' }).click();
  await page.locator('#day-eyebrow').focus();
  await page.keyboard.press('Control+s');
  await expect(rowSays(page, 'Weight')).toHaveText(/kg$/);
  await expect(row(page, 'Weight')).not.toHaveClass(/is-open/);
});

test('the total of a +1 and its button keep their place whatever the total', async ({ page }) => {
  await openView(page, 'today');
  await clearDay(page, 'Coffee');
  // To a tenth of a pixel or so: the browser rounds a text's width to 1/32.
  const controls = [coffee(page), plusOne(page)];
  const still = (was: Awaited<ReturnType<typeof places>>) =>
    was.map((box) => Object.fromEntries(Object.entries(box!).map(([side, n]) => [side, expect.closeTo(n, 1)])));
  const blank = still(await places(controls));
  await plusOne(page).click();
  expect(await places(controls)).toEqual(blank);
  await (await numberIn(page, 'Coffee')).fill('12');
  await finish(page, 'Coffee');
  await expect(coffee(page)).toHaveText('12');
  expect(await places(controls), 'with two figures').toEqual(blank);
});

test('twenty quick presses: "+1" never moves, never blinks and never changes its words', async ({ page }) => {
  await openView(page, 'today');
  await clearDay(page, 'Coffee');
  await page.evaluate(() => document.fonts.ready);
  // In the page itself, so nothing outside slows them down: a press every 60 ms, and every frame, what is drawn of the
  // piece: where it is, its words, how much of them shows and how much of a turning circle.
  const seen = await plusOne(page).evaluate(async (button) => {
    const looks = new Set<string>();
    let pressing = true;
    const look = () => {
      if (!pressing) return;
      const { x, y, width, height } = button.getBoundingClientRect();
      const shown = (part: string) => {
        const el = button.querySelector(part);
        return el ? getComputedStyle(el).opacity : 'none';
      };
      const circle = shown('.turning') === 'none' ? '0' : shown('.turning');
      looks.add(
        JSON.stringify([[x, y, width, height].map(Math.round), button.textContent, shown('.tap-word'), circle]),
      );
      requestAnimationFrame(look);
    };
    look();
    for (let i = 0; i < 20; i++) {
      (button as HTMLElement).click();
      await new Promise((next) => setTimeout(next, 60));
    }
    pressing = false;
    return [...looks].map((l) => JSON.parse(l) as [number[], string, string, string]);
  });
  expect(seen).toEqual([[seen[0]![0], '+1', '1', '0']]);
  await expect(coffee(page)).toHaveText('20');
});

for (const width of [1280, 390, 360]) {
  test(`the top of a row stays where it was as it opens, whatever answers it, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openView(page, 'today');
    await unfoldAll(page);
    for (const name of [HAPPINESS, 'Sleep', 'Weight', 'Coffee', 'Alcohol', 'Focused study', 'Energy']) {
      const r = row(page, name);
      await r.scrollIntoViewIfNeeded();
      const top = [r.locator('.place'), r.locator('.name'), r.locator('.line')];
      const from = async () => {
        const [whole, ...parts] = await places([r, ...top]);
        return parts.map((p) => [p!.x - whole!.x, p!.y - whole!.y].map(Math.round));
      };
      const closed = await from();
      await openRow(page, name);
      expect(await from(), name).toEqual(closed);
      await page.keyboard.press('Escape');
      await expect(r).not.toHaveClass(/is-open/);
    }
  });
}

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
  // so the bar never changes under the finger.
  for (const language of ['en', 'es'] as const)
    for (const width of [390, 1280])
      test(`${language}, ${width} px`, async ({ page }) => {
        test.slow(); // 41 values
        await page.setViewportSize({ width, height: 900 });
        await useSettings(page, { language });
        await page.goto('/#today'); // the Log, in either language
        await page.reload();
        await loaded(page);
        const r = await openRow(page, HAPPINESS);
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
  await clearDay(page, 'Coffee');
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

test('3 taps, a correction to 5 and one more tap make 6; the total, −, Done takes back only that tap', async ({
  page,
}) => {
  await openView(page, 'today');
  await clearDay(page, 'Coffee');
  for (let i = 0; i < 3; i++) await plusOne(page).click();
  await expect(coffee(page)).toHaveText('3');
  const box = await numberIn(page, 'Coffee');
  await expect(box).toHaveValue('3');
  await box.fill('5');
  await box.press('Enter');
  await expect(row(page, 'Coffee')).not.toHaveClass(/is-open/);
  await expect(saved(page)).toBeVisible();
  await plusOne(page).click();
  await expect(coffee(page)).toHaveText('6');
  await openRow(page, 'Coffee');
  await page.getByRole('button', { name: 'Decrease Coffee' }).click();
  await finish(page, 'Coffee');
  await expect(coffee(page)).toHaveText('5');
  await expect(coffee(page)).toBeFocused();
  await expect(saved(page)).toBeVisible();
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
