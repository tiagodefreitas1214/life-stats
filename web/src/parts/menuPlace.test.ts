// Where a menu opens: whole inside the window, wherever its row is, and never over the name. The same in the real page, for
// every menu there is: e2e/menus-whole.spec.ts.
import { describe, expect, test } from 'vitest';
import { EDGE, GAP, heightIn, placeMenu, type Box, type MenuAsked } from './menuPlace';

const box = (left: number, top: number, width: number, height: number): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});
/** A row whose top is at `top` in a window of 1280 by 730, under a header of 70: a name of 120 px, its line, and a "⋯". */
const asked = (top: number, more: Partial<MenuAsked> = {}): MenuAsked => ({
  opener: box(100, top, 120, 20),
  from: 'name',
  row: box(100, top, 300, 40),
  name: box(100, top, 120, 20),
  words: box(100, top, 200, 40),
  menu: { width: 240, height: 400 },
  room: { width: 1280, height: 730, top: 70, bottom: 730 },
  ...more,
});

test.each([
  ['at the top: under the row', 100, { side: 'under', left: 100, top: 146 }],
  ['at the bottom: over it', 600, { side: 'over', left: 100, top: 194 }],
  [
    'in the middle, with room on neither side: beside its words, moved up to be whole',
    365,
    { side: 'beside', left: 306, top: 322 },
  ],
] as const)('%s', (_, top, place) => {
  expect(placeMenu(asked(top))).toEqual(place);
});

describe('beside', () => {
  test('from its “⋯”: after it, or before it where the window ends', () => {
    const dots = (left: number) => asked(365, { from: 'dots', opener: box(left, 365, 44, 44) });
    expect(placeMenu(dots(420)).left).toBe(420 + 44 + GAP);
    expect(placeMenu(dots(1200)).left).toBe(1200 - GAP - 240);
  });

  test('a long line gives way before the name does, and a row at the right has it at its left', () => {
    expect(placeMenu(asked(365, { words: box(100, 365, 1100, 40) })).left).toBe(100 + 120 + GAP);
    const right = { opener: box(900, 365, 300, 20), name: box(900, 365, 300, 20), words: box(900, 365, 300, 40) };
    expect(placeMenu(asked(365, right)).left).toBe(900 - GAP - 240);
  });

  test('a menu taller than what the bars leave goes over them, whole', () => {
    expect(placeMenu(asked(365, { menu: { width: 240, height: 700 } }))).toEqual({
      side: 'beside',
      left: 306,
      top: 22,
    });
  });
});

test('ten thousand rows anywhere, in windows of every size: whole inside, and over the name only where nothing else fits', () => {
  let seed = 7;
  const random = (from: number, to: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return from + Math.floor((seed / 2147483648) * (to - from + 1));
  };
  const seen = { under: 0, over: 0, beside: 0 };
  let covered = 0;
  for (let i = 0; i < 10_000; i++) {
    const [width, height] = [random(641, 1920), random(420, 1080)];
    const menu = { width: random(220, 340), height: random(150, height - 2 * EDGE) };
    const top = random(-40, height);
    const left = random(10, width - 200);
    const name = box(left, top, random(20, Math.min(500, width - left - 60)), 20);
    const words = box(left, top, random(name.right - left, width - left - 60), 40);
    const from = random(0, 1) ? 'name' : 'dots';
    const opener = from === 'name' ? name : box(random(name.right, width - 52), top, 44, 44);
    const at = placeMenu({
      opener,
      from,
      row: words,
      name,
      words,
      menu,
      room: { width, height, top: 70, bottom: height },
    });
    seen[at.side]++;
    const b = box(at.left, at.top, menu.width, menu.height);
    expect(b.left).toBeGreaterThanOrEqual(EDGE);
    expect(b.top).toBeGreaterThanOrEqual(EDGE);
    expect(b.right).toBeLessThanOrEqual(width - EDGE);
    expect(b.bottom).toBeLessThanOrEqual(height - EDGE);
    if (b.left < name.right && b.right > name.left && b.top < name.bottom && b.bottom > name.top) {
      covered++;
      expect(at.side).toBe('beside');
      // No room for it on either side of the name.
      expect(name.right + GAP + menu.width > width - EDGE && name.left - GAP - menu.width < EDGE).toBe(true);
    }
  }
  expect(Math.min(...Object.values(seen))).toBeGreaterThan(500);
  expect(covered).toBeGreaterThan(0);
});

test('as tall as all it holds, or cut in the middle of the last choice in view', () => {
  const choices = [80, 124, 168, 212].map((top) => ({ top, height: 44 }));
  expect(heightIn(300, 262, choices)).toBe(262);
  expect(heightIn(262, 262, choices)).toBe(262);
  for (const [room, tall] of [
    [261, 234],
    [230, 190],
    [189, 146],
    [101, 101], // not half a choice fits
  ])
    expect(heightIn(room!, 262, choices), String(room)).toBe(tall);
});
