// The contrast of every look (ADR 0020): the four palettes in light and dark, read from Settings. WCAG AA: 4.5:1 for
// text where it is used, 3:1 for icons, category colours, goal signs, rings and outlines. Read in the real browser, so
// the cascade, the palettes and color-mix all apply; each colour is drawn onto a canvas and read back as sRGB,
// whatever format the browser writes it in. The colours of metrics and categories are every `--color-*` token the
// page's style sheets declare (colors.test.ts ties them to colors.ts); they draw icons and dots, never text.
import type { Page } from '@playwright/test';
import { choose, expect, openView, test } from './fixtures';
import { TONE, toneColor } from '../src/stats/tones';
import { contrast, GRAPHIC, TEXT } from './contrast';
import { MODES, PALETTES } from './views';

const v = (token: string) => `var(--${token})`;
const mix = (over: string, percent: number, under: string) => `color-mix(in srgb, ${over} ${percent}%, ${under})`;
const tint = (over: string, percent: number, under: string) => `color-mix(in oklab, ${over} ${percent}%, ${under})`;

/** The names of the colours the page's style sheets declare: "blue", "orange"… */
const declared = (page: Page) =>
  page.evaluate(() => {
    const names = new Set<string>();
    const walk = (rules: CSSRuleList) => {
      for (const r of rules) {
        if (r instanceof CSSStyleRule) {
          for (const prop of r.style) if (prop.startsWith('--color-')) names.add(prop.slice('--color-'.length));
        }
        if ('cssRules' in r) walk((r as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of document.styleSheets) walk(sheet.cssRules);
    return [...names];
  });

/** Each colour on the page as it is now (a CSS value: "var(--page)", "color-mix(…)"), as [r, g, b] in 0–255. */
const read = (page: Page, values: string[]) =>
  page.evaluate((names) => {
    const probe = document.createElement('div');
    document.body.append(probe);
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const out: Record<string, number[]> = {};
    for (const name of names) {
      probe.style.color = '';
      probe.style.color = name;
      if (!probe.style.color) throw new Error('not a colour: ' + name);
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = getComputedStyle(probe).color;
      ctx.fillRect(0, 0, 1, 1);
      out[name] = [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    }
    probe.remove();
    return out;
  }, values);

/** What is drawn on what, in one mode: [colour, what is under it, the contrast it needs]. */
function pairs(mode: 'light' | 'dark', colors: string[]): [string, string, number][] {
  const light = mode === 'light';
  const states = ['going', 'behind', 'far', 'met', 'ideal', 'missed'];
  const out: [string, string, number][] = [];
  const all = (over: string[], under: string[], min: number) =>
    over.forEach((o) => under.forEach((u) => out.push([o, u, min])));
  const surfaces = [v('page'), v('card'), v('control')];

  // Text: titles, values and hints on every surface; the main colour and a warning only on a card.
  all([v('text'), v('quiet')], surfaces, TEXT);
  all([v('main'), v('far')], [v('card')], TEXT);
  all([v('notice')], [v('notice-face')], TEXT);
  // On the main button, from one end of its colour to the other, and on the button that deletes.
  const lit = light ? mix(v('main'), 86, '#000000') : mix(v('main'), 84, '#ffffff');
  all([v('on-main')], [v('main'), lit, v('far')], TEXT);
  // Done and a dialog's main button, without that light.
  all([v('on-main')], [v('press')], TEXT);
  // An open row: what its sunken box says and what is pressed in it; the outline of a number typed there, against the box
  // and against its own face; the bar's fill and how full a goal is, against the box round their track.
  all([v('text'), v('quiet')], [v('sunk'), v('raised')], TEXT);
  all([v('open-outline')], [v('sunk'), v(light ? 'card' : 'page')], GRAPHIC);
  all([v('main'), ...states.map(v)], [v('sunk')], GRAPHIC);
  // "+1": the day's total, quiet while it is only the default, and what a press adds.
  all([v('text'), v('quiet')], [v('pill')], TEXT);
  all([v('text')], [v('pill-add')], TEXT);
  // On a tint: the chosen step, a goal's status, an error, and the strongest squares of By weekday and of the
  // correlations (stats/WeekdaysPanel.tsx stops at 44%, correlations/pairs.ts at 42%).
  all([v('text')], [v('main-soft'), mix(v('far'), 14, v('card'))], TEXT);
  all([v('text')], ['ideal', 'met', 'behind'].map((s) => mix(v(s), 18, v('card'))), TEXT); // prettier-ignore
  all([v('text')], colors.map((c) => tint(v('color-' + c), 44, v('card'))), TEXT); // prettier-ignore
  all([v('text')], ['main', 'second'].map((c) => tint(v(c), 42, v('card'))), TEXT); // prettier-ignore
  // The number in a month's circle of a year (.yearcard in styles/stats-cards.css), over what fills it.
  all([v('text')], ['main', 'behind'].map((c) => mix(v(c), 34, v('card'))), TEXT); // prettier-ignore

  // Graphics: a category's icon and dot, a goal's sign and its ring on the empty track, the main colour as an icon or
  // as a filled bar, and the outline of a field, a tick or a switch.
  all(colors.map((c) => v('color-' + c)), surfaces, GRAPHIC); // prettier-ignore
  all(states.map(v), [v('card'), v('track')], GRAPHIC);
  all([v('main')], [...surfaces, v('track')], GRAPHIC);
  all([v('outline')], surfaces, GRAPHIC);
  // How much, from pale to strong: the marks of Stats, at the ends of the scale, on both sides of a goal and between.
  const { pale, strong, middle } = TONE;
  // On a card's own two boxes too, "So far" and "Each day", with the words and the lines there.
  const boxes = [v('box-sum'), v('box-each')];
  const tones = [0, pale / 2, pale, (pale + middle) / 2, middle, strong, 0.8, 1].map(toneColor);
  all(tones, [v('page'), v('card'), ...boxes], GRAPHIC);
  all([v('outline'), v('main')], boxes, GRAPHIC);
  all([v('text'), v('quiet')], boxes, TEXT);
  // The sign of a level or a word, on its tile and on the one chosen; in amber, a slip of "none at all".
  all([v('main'), v('behind')], [v('card'), v('chosen')], GRAPHIC);
  all([v('text')], [v('chosen')], TEXT);
  // A month at a glance: its sign and number on the state's solid colour, under the lines of an incomplete one too, and
  // each cell on the card; then the empty days over it.
  const lines = light ? 20 : 28;
  for (const state of ['met', 'behind', 'far', 'missed', 'ideal']) {
    const [words, face] = [v(state === 'ideal' ? 'on-ideal' : 'on-solid'), v(state + '-solid')];
    all([words], [face, mix('#000000', lines, face)], TEXT);
    all([face], [v('card')], GRAPHIC);
  }
  all([v('notice')], [v('card')], TEXT);
  // A year goal's card: its icon on a tint of its colour, grey when it has none; what is done and what is past the number, on
  // the empty pieces too; the mark of where it would be by now, across the bar. And the sign of a screen with nothing yet.
  for (const color of [...colors.map((c) => v('color-' + c)), v('quiet')])
    all([color], [mix(color, 13, v('card'))], GRAPHIC);
  all([v('tone-middle'), v('met'), v('text')], [v('card'), v('track')], GRAPHIC);
  all([v('main')], [v('main-soft')], GRAPHIC);
  // A pair of metrics: the words on the half with more of the first (.pr-half in styles/correlations.css), where it is strongest and
  // where it ends, and the dot of each day.
  all(
    [v('text')],
    (light ? [20, 10] : [34, 20]).map((n) => mix(v('main'), n, v('card'))),
    TEXT,
  );
  all([mix(v('main'), 72, v('card'))], [v('card')], GRAPHIC);
  // An average's line, against the edge in the card's colour that parts it from the shape of each day behind it: at its
  // goal, below it and past its ideal. The goal's line has no edge, over the shape at its darkest.
  all([v('main'), v('tone-low'), v('ideal')], [v('card')], GRAPHIC);
  all([v('text')], [mix(v('main'), 46, v('card'))], GRAPHIC);
  // Two metrics compared, on the chart's card: the second one's line, and its words, in the example of the "i" too.
  all([v('compared')], [v('card')], GRAPHIC);
  all([v('compared-words')], [v('card'), v('box-sum')], TEXT);
  return out;
}

test('every text, icon, goal sign and outline has its contrast in the four palettes, light and dark', async ({
  page,
}) => {
  await openView(page, 'settings');
  const palettes = await page
    .locator('#setting-palette input')
    .evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  expect(palettes).toHaveLength(4);
  const colors = await declared(page);
  expect(colors).toHaveLength(8);

  const failures: string[] = [];
  const mains = new Set<string>();
  for (const palette of palettes) {
    for (const mode of ['light', 'dark'] as const) {
      await page.evaluate(
        ([p, m]) => {
          document.documentElement.setAttribute('data-palette', p!);
          document.documentElement.setAttribute('data-mode', m!);
        },
        [palette, mode],
      );
      const list = pairs(mode, colors);
      const seen = await read(page, [...new Set(list.flatMap(([over, under]) => [over, under]))]);
      mains.add(seen[v('main')]!.join());
      for (const [over, under, min] of list) {
        const ratio = contrast(seen[over]!, seen[under]!);
        if (ratio < min) failures.push(`${palette} ${mode}: ${over} on ${under} is ${ratio.toFixed(2)}:1, not ${min}`);
      }
    }
  }
  expect(mains.size).toBe(8); // each look really was a look of its own
  expect(failures).toEqual([]);
});

/** The page's own background, nothing else on it, as the browser paints it: its different colours, top 400 px. */
async function painted(page: Page): Promise<number[][]> {
  const { width } = page.viewportSize()!;
  const png = await page.screenshot({ clip: { x: 0, y: 0, width, height: 400 } });
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + data;
    await img.decode();
    const ctx = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext(
      '2d',
      { willReadFrequently: true },
    )!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, img.width, img.height).data;
    const seen = new Set<number>();
    for (let i = 0; i < px.length; i += 4) seen.add((px[i]! << 16) | (px[i + 1]! << 8) | px[i + 2]!);
    return [...seen].map((c) => [c >> 16, (c >> 8) & 255, c & 255]);
  }, png.toString('base64'));
}

test('the glow at the top of the page keeps text at 4.5:1 and icons at 3:1, on a laptop and on a phone', async ({
  page,
}) => {
  const failures: string[] = [];
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.addStyleTag({ content: '#root { visibility: hidden }' });
    for (const palette of PALETTES) {
      for (const mode of MODES) {
        await page.evaluate(
          ([p, m]) => {
            document.documentElement.setAttribute('data-palette', p!);
            document.documentElement.setAttribute('data-mode', m!);
          },
          [palette, mode],
        );
        const under = await painted(page);
        expect(under.length, 'a glow, not one flat colour').toBeGreaterThan(5);
        const inks = await read(page, [v('text'), v('quiet'), v('main')]);
        for (const [ink, min] of [
          [v('text'), TEXT],
          [v('quiet'), TEXT],
          [v('main'), GRAPHIC], // an icon: as text it is only on a card, and so is every field with its outline
        ] as const) {
          const worst = Math.min(...under.map((u) => contrast(inks[ink]!, u)));
          if (worst < min) failures.push(`${palette} ${mode} at ${width} px: ${ink} is ${worst.toFixed(2)}:1`);
        }
      }
    }
  }
  expect(failures).toEqual([]);
});

test('each palette is shown in its own two colours, whatever look the page has', async ({ page }) => {
  await openView(page, 'settings');
  const dots = () =>
    page.locator('.palette-dots > i').evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));
  const shown = await dots();
  expect(new Set(shown).size).toBe(8);
  await choose(page, 'Colours', 'Ink & mint');
  await choose(page, 'Light or dark', 'Dark');
  expect(await dots()).toEqual(shown);
});

test.describe('on the welcome screen', () => {
  test.use({ demoDays: null });
  test('a preview shows its own palette, whatever look the page has', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.sp').first()).toBeVisible();
    const shown = await page
      .locator('.sp')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el.querySelector('.sp-bar svg')!).color));
    expect(new Set(shown).size).toBe(8);
  });
});
