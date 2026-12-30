// Every font size follows the text size setting (Small 90 %, Normal, Large 115 %): in the styles (style.css, parts.css) and the charts'
// SVG text, a size is calc(Npx * var(--text-scale)) (textPx in util.ts), never a bare px size that would stay put.
import { expect, test } from 'vitest';
import { SETTING_OPTIONS } from './settings/options';
import { appCss as css, partsCss as parts, styleFiles } from './testing/styles';

const SCALED = /calc\(\s*[0-9.]+px\s*\*\s*var\(--text-scale\)\s*\)/g;
const BARE_PX = /(^|[^\w.-])[0-9.]+px/;

/** The declarations in a style sheet that set a font size with a bare px value, scaled ones left out. */
function barePxFontSizes(sheet: string): string[] {
  const plain = sheet.replace(/\/\*[\s\S]*?\*\//g, '').replace(SCALED, 'scaled');
  const declarations = [...plain.matchAll(/([\w-]+)\s*:\s*([^;{}]*);/g)].map(([, prop = '', value = '']) => ({
    prop,
    value,
  }));
  const sizing = declarations.filter((d) => d.prop === 'font-size' || d.prop === 'font');
  // Tokens a font size is made of (--figure-size, --label-size, …): their own values must be scaled too.
  const tokens = new Set(
    sizing
      .flatMap((d) => [...d.value.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]!))
      .filter((v) => !/^--font-/.test(v)),
  );
  return declarations
    .filter((d) => d.prop === 'font-size' || d.prop === 'font' || tokens.has(d.prop))
    .filter((d) => BARE_PX.test(d.value))
    .map((d) => d.prop + ': ' + d.value);
}

test('the check catches a bare px font size, in a declaration, a shorthand or a token', () => {
  expect(barePxFontSizes('a { font-size: 12px; } b { font-size: calc(12px * var(--text-scale)); }')).toEqual([
    'font-size: 12px',
  ]);
  expect(barePxFontSizes('a { font: 600 14px var(--font-body); }')).toEqual(['font: 600 14px var(--font-body)']);
  expect(barePxFontSizes(':root { --big: 30px; } a { font-size: var(--big); }')).toEqual(['--big: 30px']);
  expect(barePxFontSizes('a { padding: 12px; font-size: 0.9em; }')).toEqual([]);
});

test('every font size in the style sheets scales with the text size', () => {
  expect(barePxFontSizes(css)).toEqual([]);
  expect(css).toMatch(/:root\[data-text-size='small'\] \{\s*--text-scale: 0\.9;/);
  expect(css).toMatch(/:root\[data-text-size='large'\] \{\s*--text-scale: 1\.15;/);
});

const sources = import.meta.glob(['./**/*.ts', './**/*.tsx', '!./**/*.test.ts', '!./**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

test('every value of a look setting has its rules in the styles', () => {
  // A new value needs its entry in settings/options.ts and its block here; the first value of each is the default,
  // which the mode provides. Prettier writes attribute selectors with single quotes.
  const values = (key: string) => SETTING_OPTIONS[key]?.slice(1) ?? [];
  const missing = [
    ...values('palette').flatMap((v) => ['light', 'dark'].map((mode) => `[data-palette='${v}'][data-mode='${mode}']`)),
    ...values('textSize').map((v) => `[data-text-size='${v}']`),
  ].filter((selector) => !css.includes(selector));
  expect(values('palette')).toHaveLength(3);
  expect(missing).toEqual([]);
});

test('every colour outside the token blocks is a token, and every token used is declared', () => {
  const start = css.indexOf('/* ---------------------------------------------------------------- base */');
  expect(start).toBeGreaterThan(0);
  expect(parts.length).toBeGreaterThan(1000);
  const rules = css.slice(start).replace(/\/\*[\s\S]*?\*\//g, '');
  // Black alone, see-through, may dim what is behind a dialog or under a bar: it is the same in every palette.
  expect(rules.match(/#[0-9a-f]{3,8}\b|\brgba?\((?!0, 0, 0, )|\bhsla?\(/gi) ?? []).toEqual([]);
  // Set on an element by the page's code.
  const inline = [
    '--n',
    '--at',
    '--cat',
    '--tag',
    '--swatch',
    '--share',
    '--room',
    '--columns',
    '--rows',
    '--letters',
    '--least',
    '--left',
    '--ms',
    '--x',
    '--y',
    '--turn',
  ].concat(['place', 'words', 'answer'].map((part) => `--${part}-top`));
  const declared = new Set([...inline, ...[...css.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]!)]);
  const code = Object.values(sources).join('\n');
  const used = [...css.matchAll(/var\((--[\w-]+)/g), ...code.matchAll(/var\((--[a-z0-9-]+)[),]/g)].map((m) => m[1]!);
  expect([...new Set(used)].filter((v) => !declared.has(v))).toEqual([]);
});

test('Inter is the only typeface, with figures that line up everywhere', () => {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  expect([...plain.matchAll(/@font-face \{[^}]*font-family: '([^']+)'/g)].map((m) => m[1])).toEqual(['Inter']);
  expect(plain.match(/font-family:/g)).toHaveLength(1); // the @font-face itself: nothing else picks a family
  // The font shorthand puts font-variant-numeric back to normal, so only the page itself may use it.
  expect([...plain.matchAll(/^\s*font: ([^;]+);/gm)].map((m) => m[1]).filter((v) => v !== 'inherit')).toHaveLength(1);
  expect(plain).toMatch(/body \{[^}]*font-variant-numeric: tabular-nums;/);
});

test('chart text and inline styles size their fonts with textPx, never a bare number', () => {
  expect(Object.keys(sources).length).toBeGreaterThan(30);
  const bare = Object.entries(sources).flatMap(([file, source]) =>
    [...source.matchAll(/fontSize\s*[=:]\s*\{?\s*["']?[0-9.]+/g)].map((m) => file + ': ' + m[0]),
  );
  expect(bare).toEqual([]);
});

/** The cards and the charts of Stats, the only ones with text of 11 px (design.md, "Type"). */
const SMALL_TEXT = ['stats-cards.css', 'chart-calendar.css', 'correlations-grid.css'];

/**
 * The font sizes of a style sheet under `least` px, and those that depend on what is around them, which can't be read. A
 * number fitted to its place, `min(…)`, is read by the most it can be: it only goes lower to be seen whole.
 */
function tooSmall(sheet: string, least: number): string[] {
  const sizes = [...sheet.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/font-size:\s*([^;]+);/g)].map((m) => m[1]!);
  return sizes.filter((size) => {
    const px = /^(?:min\()?calc\(([0-9.]+)px \*/.exec(size)?.[1];
    return px === undefined ? !/^(inherit|var\(--[\w-]+\))$/.test(size) : Number(px) < least;
  });
}

test('no text is under 12 px, but in the cards and charts of Stats, where 11 is the least', () => {
  expect(tooSmall('a { font-size: calc(11.5px * var(--text-scale)); } b { font-size: 0.9em; }', 12)).toHaveLength(2);
  const small = Object.entries({ ...styleFiles, 'parts.css': parts }).flatMap(([file, sheet]) =>
    tooSmall(sheet, SMALL_TEXT.includes(file) ? 11 : 12).map((size) => `${file}: ${size}`),
  );
  expect(small).toEqual([]);
  // What the charts write in their SVG, by the number they give textPx().
  const drawn = Object.entries(sources).flatMap(([file, code]) =>
    [...code.matchAll(/\b(?:textPx|size)\(([0-9.]+)\)/g)]
      .filter((m) => Number(m[1]) < (/^\.\/(charts|stats)\//.test(file) ? 11 : 12))
      .map((m) => `${file}: ${m[0]}`),
  );
  expect(drawn).toEqual([]);
});

/** The buttons and chips of before the Redesign (parts/ has the app's own since), and the old way of moving a page. */
const OLDER = /(?<![\w-])(primary|textbtn|iconbtn|chip|view-transition[\w-]*|startViewTransition)(?![\w-])/;

test('no older class is left, in the styles or on the page, and nothing moves as a picture that takes no press', () => {
  const styled = css.replace(/\/\*[\s\S]*?\*\//g, '');
  expect([...styled.matchAll(new RegExp('\\.' + OLDER.source, 'g'))].map((m) => m[1])).toEqual([]);
  expect(styled).not.toMatch(/view-transition/);
  const drawn = Object.entries(sources).flatMap(([file, code]) =>
    [...code.matchAll(/className=(?:"([^"]*)"|\{([^}]*)\})/g)]
      .filter((m) => OLDER.test(m[1] ?? m[2] ?? ''))
      .map(() => file),
  );
  expect(drawn).toEqual([]);
  expect(Object.entries(sources).filter(([, code]) => /startViewTransition/.test(code))).toEqual([]);
});
