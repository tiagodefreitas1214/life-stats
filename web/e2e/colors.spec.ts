// The colours of metrics and categories (step 5.8b) in every look the app offers: each style with each light palette,
// and each style with each dark one, read from Settings. The colours draw icons, edges and chart lines, never text,
// so each needs 3:1 (WCAG AA for graphics) against the page, the cards and the boxes: --bg, --surface and --raised.
// Read in the real browser, so the cascade, the palettes and color-mix all apply; each colour is drawn onto a canvas
// and read back as sRGB, whatever format the browser writes it in. The colours are every `--color-*` token the page's
// style sheets declare (colors.test.ts ties them to colors.ts). The one place with text on a colour, Stats' weekday
// heat map (stats/panels.tsx: a tint of at most 44% over --surface), keeps 4.5:1 for its numbers.
import type { Page } from '@playwright/test';
import { expect, openView, test } from './fixtures';

const MIN = 3;
const SURFACES = ['--bg', '--surface', '--raised'];
const TEXT_MIN = 4.5;
const HEAT_MAX = 44;
const heat = (color: string) => `color-mix(in oklab, var(--color-${color}) ${HEAT_MAX}%, var(--surface))`;

/** The values a look setting offers, as Settings lists them. */
const offered = (page: Page, key: string) =>
  page.locator(`#setting-${key} [data-value]`).evaluateAll((els) => els.map((e) => e.getAttribute('data-value')!));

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

/** Each colour on the page as it is now (a CSS value: "var(--bg)", "color-mix(…)"), as [r, g, b] in 0–255. */
const read = (page: Page, values: string[]) =>
  page.evaluate((names) => {
    const probe = document.createElement('div');
    document.body.append(probe);
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const out: Record<string, number[]> = {};
    for (const name of names) {
      probe.style.color = name;
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = getComputedStyle(probe).color;
      ctx.fillRect(0, 0, 1, 1);
      out[name] = [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    }
    probe.remove();
    return out;
  }, values);

const channel = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: number[]) => 0.2126 * channel(r!) + 0.7152 * channel(g!) + 0.0722 * channel(b!);
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

test('every colour is 3:1 or more against the page, the cards and the boxes, in every look; text on one 4.5:1', async ({
  page,
}) => {
  await openView(page, 'settings');
  const styles = await offered(page, 'style');
  const palettes = { light: await offered(page, 'lightPalette'), dark: await offered(page, 'darkPalette') };
  expect(styles).toHaveLength(3);
  expect(palettes.light.length + palettes.dark.length).toBe(7);

  const colors = await declared(page);
  expect(colors).toHaveLength(8);
  const tokens = [...colors.map((c) => '--color-' + c), ...SURFACES].map((t) => `var(${t})`);
  const values = [...tokens, 'var(--fg)', ...colors.map(heat)];
  const failures: string[] = [];
  let looks = 0;
  for (const style of styles) {
    for (const mode of ['light', 'dark'] as const) {
      for (const palette of palettes[mode]) {
        await page.evaluate(
          ({ s, m, p }) => {
            const root = document.documentElement;
            root.setAttribute('data-style', s);
            root.setAttribute('data-mode', m);
            root.setAttribute('data-palette', p);
          },
          { s: style, m: mode, p: palette },
        );
        const seen = await read(page, values);
        looks++;
        for (const color of colors) {
          for (const surface of SURFACES) {
            const ratio = contrast(seen[`var(--color-${color})`]!, seen[`var(${surface})`]!);
            if (ratio < MIN)
              failures.push(`${style} ${mode} ${palette}: ${color} on ${surface} is ${ratio.toFixed(2)}:1`);
          }
          const text = contrast(seen['var(--fg)']!, seen[heat(color)]!);
          if (text < TEXT_MIN)
            failures.push(`${style} ${mode} ${palette}: text on ${color}'s heat map tint is ${text.toFixed(2)}:1`);
        }
      }
    }
  }
  expect(looks).toBe(21);
  expect(failures).toEqual([]);
});
