// Every file of the page is UTF-8 as written: none was read in one encoding and saved in another. UTF-8 read as
// Windows-1252 and saved again turns a dash, an arrow, a curly quote or an accent into two or three other letters,
// as three comments in data.ts had until #145. The patterns are written as escapes, so this file never matches itself.
import { expect, test } from 'vitest';

const files = import.meta.glob(['./**/*.{ts,tsx,css,json,html}', '../e2e/**/*.ts', '../index.html'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** A-circumflex and the euro or dagger sign (dashes, quotes, arrows); A-tilde or A-circumflex before a second byte. */
const DOUBLE_ENCODED = /\u00e2\u20ac|\u00e2\u2020|\u00c3[\u0080-\u00bf\u0152-\u2122]|\u00c2[\u00a0-\u00bf]/;

test('there are files to read', () => {
  expect(Object.keys(files).length).toBeGreaterThan(100);
});

test('no file holds text that was decoded in the wrong encoding', () => {
  const broken = Object.entries(files).flatMap(([path, text]) =>
    text
      .split('\n')
      .map((line, i) => [i + 1, line] as const)
      .filter(([, line]) => DOUBLE_ENCODED.test(line))
      .map(([n, line]) => `${path}:${n}: ${line.trim().slice(0, 80)}`),
  );
  expect(broken).toEqual([]);
});
