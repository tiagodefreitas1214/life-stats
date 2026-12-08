// Every font size follows the text size setting (Small 90 %, Normal, Large 115 %): in style.css and in the charts'
// SVG text, a size is calc(Npx * var(--text-scale)) (textPx in util.ts), never a bare px size that would stay put.
import { expect, test } from 'vitest';
import css from './style.css?raw';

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

test('every font size in style.css scales with the text size', () => {
  expect(barePxFontSizes(css)).toEqual([]);
  expect(css).toMatch(/:root\[data-text-size='small'\] \{\s*--text-scale: 0\.9;/);
  expect(css).toMatch(/:root\[data-text-size='large'\] \{\s*--text-scale: 1\.15;/);
});

const sources = import.meta.glob(['./**/*.ts', './**/*.tsx', '!./**/*.test.ts', '!./**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

test('chart text and inline styles size their fonts with textPx, never a bare number', () => {
  expect(Object.keys(sources).length).toBeGreaterThan(30);
  const bare = Object.entries(sources).flatMap(([file, source]) =>
    [...source.matchAll(/fontSize\s*[=:]\s*\{?\s*["']?[0-9.]+/g)].map((m) => file + ': ' + m[0]),
  );
  expect(bare).toEqual([]);
});
