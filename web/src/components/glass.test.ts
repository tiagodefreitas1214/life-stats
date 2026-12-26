import { expect, test } from 'vitest';
import { glassPath } from './glass';

/** Where the surface is and how wide, read from the path of a circle partly filled. */
const surface = (path: string) => {
  const [, x1, y1, large, x2, y2] = path.match(/^M(\S+) (\S+)A\S+ \S+ 0 ([01]) 0 (\S+) (\S+)Z$/)!.map(Number);
  return { level: y1 === y2 && y1, x: [x1, x2], large };
};

test('a circle fills from its floor by its height, like a glass', () => {
  expect(glassPath(10, 10, 8, 0)).toBe('');
  expect(glassPath(10, 10, 8, 0.25)).toBe('M3.07 14A8 8 0 0 0 16.93 14Z');
  expect(surface(glassPath(10, 10, 8, 0.5))).toEqual({ level: 10, x: [2, 18], large: 0 });
  expect(surface(glassPath(10, 10, 8, 0.75))).toEqual({ level: 6, x: [3.07, 16.93], large: 1 });
  expect(glassPath(10, 10, 8, 1)).toBe('M2 10a8 8 0 1 0 16 0a8 8 0 1 0 -16 0Z');
});

test('a fill out of its range is the nearest one, and none ever writes what an SVG can’t read', () => {
  expect(glassPath(10, 10, 8, -0.2)).toBe('');
  expect(glassPath(10, 10, 8, 1.4)).toBe(glassPath(10, 10, 8, 1));
  for (let i = 0; i <= 100; i++) expect(glassPath(5.3, 5.3, 4.7, i / 100)).not.toMatch(/NaN|Infinity|e-/);
});
