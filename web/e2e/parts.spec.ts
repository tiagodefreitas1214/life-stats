// The developers' page (web/parts.html): every part in every state and look, on the dev server, the only place that
// has it. Contrast and the size of what is pressed are read from the parts themselves, as drawn.
import { expect, test, type Locator } from '@playwright/test';
import { contrast, GRAPHIC, tooFaint } from './contrast';
import { MODES, PALETTES } from './views';

const GROUPS = ['main', 'calm', 'soft', 'text', 'danger'].map((kind) => 'Button: ' + kind);
GROUPS.push(
  'A sign alone',
  "A row's end button",
  'Field',
  'Tick, switch, chips and choice',
  'List that opens',
  'Bar',
  'Messages',
  'Card, menu and sheet',
  'Chart frame',
);
GROUPS.push('Goal ring: states', 'Goal ring: kinds of goal', 'Without a goal', 'Extremes');
GROUPS.push("A metric's row: open", "A metric's row: extremes");

test('the page shows the eight looks, each with every part', async ({ page }) => {
  await page.goto('/parts.html');
  await expect(page.locator('.look')).toHaveCount(8);
  for (const look of await page.locator('.look').all()) {
    expect(await look.locator('.group').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).toEqual(
      GROUPS,
    );
  }
});

for (const palette of PALETTES) {
  test(`${palette}: every text and icon can be read, and what is pressed is 44 px`, async ({ page }) => {
    for (const mode of MODES) {
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/parts.html?palette=${palette}&mode=${mode}`);
        const look = page.locator('.look');
        await expect(look).toHaveCount(1);
        const { read, faint } = await tooFaint(look);
        expect(read).toBeGreaterThan(100);
        expect(faint, `${mode}, ${width} px`).toEqual([]);
        const small = await look.locator('button, summary, input, .segment label, .tickline').evaluateAll((els) =>
          // The box's own height: what opens or is pressed is drawn a little smaller for a moment. A tick in a list is
          // pressed by its whole line, and an open row's name by all there is under it (its ::after).
          els.flatMap((el) => {
            const under = parseFloat(getComputedStyle(el, '::after').height) || 0;
            const high = Math.max((el as HTMLElement).offsetHeight, el.matches('.namebtn') ? under : 0);
            if (el.matches('[type="radio"], .tickline input') || !high) return [];
            return high < 44 ? [`${el.outerHTML.slice(0, 90)}: ${high}`] : [];
          }),
        );
        expect(small).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      }
    }
  });
}

/** Every line, dot and part of the rings and the small drawings, its colour, and what it is drawn on. */
const strokesIn = (look: Locator) =>
  look.evaluate((el) => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const rgb = (color: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    return [...el.querySelectorAll('.on-card .ring')].flatMap((ring) => {
      const card = rgb(getComputedStyle(ring.closest('.on-card')!).backgroundColor);
      const track = ring.querySelector('[data-tone="track"]');
      const under = track ? [card, rgb(getComputedStyle(track).stroke)] : [card];
      return [...ring.querySelectorAll('[data-tone]:not([data-tone="track"]), .needle, .curve, .day, .level')].map(
        (m) => {
          const { stroke, fill } = getComputedStyle(m);
          const what = `${ring.getAttribute('data-state')} ${m.getAttribute('data-tone') ?? m.getAttribute('class')}`;
          return { what, ink: rgb(m.matches('.day') ? fill : stroke), under };
        },
      );
    });
  });

for (const mode of MODES) {
  test(`${mode}: a ring's colours stand out from its card and its empty track, in the four palettes`, async ({
    page,
  }) => {
    for (const palette of PALETTES) {
      await page.goto(`/parts.html?palette=${palette}&mode=${mode}`);
      const look = page.locator('.look');
      await expect(look.locator('.ring').first()).toBeVisible();
      const strokes = await strokesIn(look);
      expect(strokes.length).toBeGreaterThan(60);
      const faint = strokes.flatMap(({ what, ink, under }) => {
        const ratio = Math.min(...under.map((u) => contrast(ink, u)));
        return ratio < GRAPHIC ? [`${what} is ${ratio.toFixed(2)}:1`] : [];
      });
      expect([...new Set(faint)], palette).toEqual([]);
      // Each state has a colour of its own, so none is taken for another; the main colour is none of them.
      const states = new Map(strokes.filter((s) => s.what.endsWith(' state')).map((s) => [s.what, s.ink.join()]));
      expect(states.size).toBe(7);
      expect(new Set(states.values()).size, palette).toBe(states.size);
      // And every drawing has the same place.
      const places = await look
        .locator('.ring')
        .evaluateAll((all) => all.map((r) => [(r as HTMLElement).offsetWidth, (r as HTMLElement).offsetHeight].join()));
      expect(new Set(places)).toEqual(new Set(['44,44']));
    }
  });
}

/** The colours the page shows at some points of a strip one pixel high, from its left end. */
async function seen(at: Locator, strip: { x: number; y: number; width: number }, points: number[]) {
  const png = await at.page().screenshot({ clip: { ...strip, height: 1 } });
  return at.evaluate(
    async (_, { data, points }) => {
      const picture = new Image();
      picture.src = 'data:image/png;base64,' + data;
      await picture.decode();
      const canvas = document.createElement('canvas');
      canvas.width = picture.width;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(picture, 0, 0);
      return points.map((x) => [...ctx.getImageData(x, 0, 1, 1).data].slice(0, 3));
    },
    { data: png.toString('base64'), points },
  );
}
const token = (at: Locator, name: string) =>
  at.evaluate((el, name) => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.fillStyle = getComputedStyle(el).getPropertyValue(name);
    ctx.fillRect(0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, name);

for (const palette of PALETTES) {
  test(`${palette}: the bar’s handle is solid, in light and dark: nothing of the line shows through it`, async ({
    page,
  }) => {
    for (const mode of MODES) {
      await page.goto(`/parts.html?palette=${palette}&mode=${mode}`);
      // Not the one that is off, which is faded as a whole.
      for (const bar of await page.locator('.group[aria-label="Bar"] .slide:not(:has(:disabled))').all()) {
        await bar.scrollIntoViewIfNeeded();
        const box = (await bar.locator('input').boundingBox())!;
        const [share, untouched] = await bar.evaluate((el) => [
          Number(getComputedStyle(el).getPropertyValue('--at')),
          el.classList.contains('is-untouched'),
        ]);
        const left = Math.round(box.x + (box.width - 24) * share); // where the handle's 24 px start
        const [fill, ring] = [await token(bar, untouched ? '--outline' : '--main'), await token(bar, '--knob')];
        // The ring at each side, a place inside each, and the middle.
        expect(
          await seen(bar, { x: left, y: Math.round(box.y + 24), width: 24 }, [1, 6, 12, 17, 22]),
          `${mode}, ${share}`,
        ).toEqual([ring, fill, fill, fill, ring]);
      }
    }
  });
}

test('the bar, the choice, the menu and the sheet work with the keyboard alone', async ({ page }) => {
  await page.goto('/parts.html?palette=blue-violet&mode=light');
  // Untouched, the bar waits in the middle with nothing filled; one arrow is an answer.
  const bar = page.getByRole('slider', { name: 'Stress', exact: true });
  const untouched = page.getByRole('region', { name: 'Bar', exact: true }).locator('.slide.is-untouched');
  await expect(untouched).toHaveCount(1);
  await bar.focus();
  await page.keyboard.press('ArrowRight');
  await expect(bar).toHaveValue('6');
  await expect(untouched).toHaveCount(0);

  await page.getByRole('radio', { name: 'Month' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Year' })).toBeChecked();
  await page.keyboard.press('ArrowRight'); // past "Off", which can't be chosen
  await expect(page.getByRole('radio', { name: 'Week' })).toBeChecked();

  const menu = page.locator('summary');
  await menu.focus();
  await page.keyboard.press('Enter');
  const edit = page.locator('details[open]').getByRole('button', { name: 'Edit' });
  await expect(edit).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(edit).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(edit).toBeHidden();
  await expect(menu).toBeFocused();

  const open = page.getByRole('button', { name: 'Open the sheet' });
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'A sheet' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(open).toBeFocused();
});

test('on a phone the sheet comes from the bottom edge; with "reduce motion" nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/parts.html?palette=blue-violet&mode=dark');
  await page.getByRole('button', { name: 'Open the sheet' }).click();
  const sheet = page.getByRole('dialog', { name: 'A sheet' });
  await expect(sheet).toBeVisible();
  const box = (await sheet.boundingBox())!;
  expect(box.width).toBe(390);
  expect(Math.round(box.y + box.height)).toBe(844);
  const moving = await page.evaluate(() =>
    document.getAnimations().filter((a) => a.playState === 'running' && Number(a.effect!.getTiming().duration) > 1),
  );
  expect(moving).toEqual([]);
});

for (const width of [360, 1280]) {
  test(`${width} px: the longest names, words and numbers stay inside their row, closed and open, in the large text too`, async ({
    page,
  }) => {
    test.slow(); // 17 rows opened, twice
    await page.setViewportSize({ width, height: 900 });
    for (const size of ['normal', 'large']) {
      await page.goto('/parts.html?palette=blue-violet&mode=light');
      await page.evaluate((s) => document.documentElement.setAttribute('data-text-size', s), size);
      const rows = page.getByRole('region', { name: "A metric's row: extremes" }).locator('.metric');
      await expect(rows).toHaveCount(17);
      for (const row of await rows.all()) {
        const name = await row.locator('.name').textContent();
        const outside = () =>
          row.evaluate((el) => {
            const box = el.getBoundingClientRect();
            const all = [...el.querySelectorAll('.place, .namebtn, .line, .answer *, .metric-panel, .metric-panel *')];
            return all
              .filter((e) => {
                const b = e.getBoundingClientRect();
                return b.width > 0 && !e.closest('.vh') && (b.right > box.right + 1 || b.left < box.left - 1);
              })
              .map((e) => e.outerHTML.slice(0, 80));
          });
        expect(await outside(), `${size}: ${name}`).toEqual([]);
        // The line is whole, on as many lines as it needs, its state's word on one; and the name keeps room to be read.
        const { cut, state, words } = await row.evaluate((el) => {
          const line = el.querySelector('.line');
          return {
            cut: line ? line.scrollWidth > line.clientWidth || line.scrollHeight > line.clientHeight + 1 : false,
            state: Math.max(0, ...[...el.querySelectorAll('.line-state')].map((s) => s.getBoundingClientRect().height)),
            words: el.querySelector('.words')!.getBoundingClientRect().width,
          };
        });
        expect(cut, `${size}: the line of ${name} is cut`).toBe(false);
        expect(state, `${size}: the state's word of ${name}`).toBeLessThan(26);
        expect(words, `${size}: the room of ${name}`).toBeGreaterThan(80);
        const opener = row.locator('.answer [aria-expanded="false"]');
        if (!(await opener.count())) continue;
        await opener.click();
        await expect(row).toHaveClass(/is-open/);
        expect(await outside(), `${size}: ${name}, open`).toEqual([]);
        const low = await row
          .locator('.metric-panel :is(button, input):visible, .answer :is(button, input)')
          .evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetHeight < 44).map((e) => e.outerHTML));
        expect(low, `${size}: ${name}, too small to press`).toEqual([]);
        await page.keyboard.press('Escape');
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  });
}
