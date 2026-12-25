// The drawing of a pair: every day has its dot, none over another while there is room, all inside the picture; columns
// for answers, a line along numbers, and every mark within its axis.
import { describe, expect, test } from 'vitest';
import type { Group } from '../correlations/groups';
import { seeded } from '../demo/random';
import { pairPlan, type PairAxis, type PairInput, type PairPlan } from './pairPlan';

const axis = (more: Partial<PairAxis> = {}): PairAxis => ({
  min: null,
  max: null,
  zero: false,
  whole: false,
  tick: String,
  ...more,
});
const group = (at: number, value: number, more: Partial<Group> = {}): Group => ({
  at,
  lo: at,
  hi: at,
  n: 20,
  value,
  half: { lo: value - 1, hi: value + 1 },
  ...more,
});
const plan = (more: Partial<PairInput> = {}): PairPlan =>
  pairPlan({
    width: 700,
    text: 1,
    groups: [group(6, 5), group(7, 6), group(8, 8)],
    answers: null,
    over: (g) => String(g.value),
    share: false,
    x: axis(),
    y: axis({ min: 0, max: 10 }),
    days: null,
    ...more,
  });
const dotsOf = (p: PairPlan) => [...p.dots.matchAll(/M(-?[\d.]+) (-?[\d.]+)h/g)].map((m) => [Number(m[1]), Number(m[2])] as const); // prettier-ignore

test('along a number: a line through the groups with its band, and round numbers under it', () => {
  const p = plan();
  expect(p.places.map((q) => q.x)).toEqual([...p.places.map((q) => q.x)].sort((a, b) => a - b));
  expect(p.places[0]!.y!).toBeGreaterThan(p.places[2]!.y!); // more is higher
  expect(p.curve).toMatch(/^M/);
  expect(p.band).toMatch(/Z$/);
  expect(p.ticksX.map((q) => q.text)).toEqual(['6', '6.5', '7', '7.5', '8']);
  expect(plan({ x: axis({ whole: true }) }).ticksX.map((q) => q.text)).toEqual(['6', '7', '8']); // cups have no halves
  expect(p.places.every((q) => q.over === null && q.band === null)).toBe(true);
  expect(plan({ groups: [group(6, 5, { n: 6 }), group(7, 6)] }).places.map((q) => q.few)).toEqual([true, false]);
});

test('answers are columns, each with its value over it while it fits; a share is a bar from none to all', () => {
  const answers = [0, 1, 2];
  const p = plan({ answers, groups: [group(0, 5), group(2, 8)] });
  const slot = (p.x1 - p.x0) / 3;
  expect(p.places.map((q) => Math.round(q.x))).toEqual([p.x0 + slot / 2, p.x0 + 2.5 * slot].map(Math.round));
  expect(p.places.map((q) => q.over?.text)).toEqual(['5', '8']);
  expect([p.curve, p.band, p.ticksX]).toEqual(['', '', []]);
  const share = plan({
    answers: [0, 1],
    share: true,
    over: (g) => g.value * 100 + '%',
    groups: [group(0, 0, { half: null }), group(1, 1, { half: null })],
  });
  expect(share.ticksY.map((q) => q.text)).toEqual(['0%', '25%', '50%', '75%', '100%']);
  const [none, all] = share.places;
  expect(none!.band).toBeNull(); // none of its days: only the line on the floor
  expect(none!.y).toBe(share.base);
  expect(all!.band).toMatchObject({ y: share.top, h: share.base - share.top });
  // The number of a full bar goes under its line, not out of the picture.
  expect(all!.over!.y).toBeGreaterThan(share.top);
  const narrow = plan({ width: 300, answers: Array.from({ length: 10 }, (_, i) => i), over: () => '1,234.56' });
  expect(narrow.places.every((q) => q.over === null)).toBe(true);
});

describe('a dot for each day', () => {
  const { next } = seeded(4);
  const of = (n: number, make: () => number) => Array.from({ length: n }, make);
  const few = () => Math.floor(next() * 3);
  const half = () => 5 + Math.floor(next() * 12) / 2;
  const any = () => next() * 1000;
  const cases: [string, () => number, () => number, readonly number[] | null, readonly number[] | null][] = [
    ['two answers', few, few, [0, 1, 2], [0, 1, 2]],
    ['an answer and a number', few, half, [0, 1, 2], null],
    ['an answer and any number', few, any, [0, 1, 2], null],
    ['a number and an answer', half, few, null, [0, 1, 2]],
    ['any number and an answer', any, few, null, [0, 1, 2]],
    ['two numbers', half, half, null, null],
  ];
  test.each(cases)(
    '%s: none over another, all inside, on a laptop and at 300 px, for a week and for years',
    (_, x, y, answers, rows) => {
      for (const width of [300, 760])
        for (const n of [1, 7, 150, 365, 1800]) {
          const [xs, ys] = [of(n, x), of(n, y)];
          const p = plan({ width, answers, days: { xs, ys, rows } });
          const dots = dotsOf(p);
          expect(dots).toHaveLength(n);
          expect(p.dot).toBeGreaterThan(0.9);
          const r = p.dot / 2;
          for (const [dx, dy] of dots) {
            expect(dx - r).toBeGreaterThanOrEqual(p.x0 - 8);
            expect(dx + r).toBeLessThanOrEqual(width + 4);
            expect(dy - r).toBeGreaterThanOrEqual(-4);
            expect(dy + r).toBeLessThanOrEqual(p.height + 4);
          }
          // Sorted across, only near ones can touch.
          const sorted = [...dots].sort((a, b) => a[0] - b[0]);
          const touching = sorted.some((a, i) => {
            for (let k = i + 1; k < sorted.length && sorted[k]![0] - a[0] < p.dot * 0.8; k++)
              if (Math.hypot(sorted[k]![0] - a[0], sorted[k]![1] - a[1]) < p.dot * 0.8) return true;
            return false;
          });
          expect(touching, `${n} days at ${width} px`).toBe(false);
        }
    },
  );

  test('two crowded numbers: a small spiral where days share a place, and the rest where they are', () => {
    const [xs, ys] = [of(400, any), of(400, any)];
    const p = plan({ days: { xs: [...xs, 5, 5, 5], ys: [...ys, 5, 5, 5], rows: null } });
    const dots = dotsOf(p);
    expect(dots).toHaveLength(403);
    const same = dots.slice(-3);
    expect(new Set(same.map(String)).size).toBe(3);
    expect(Math.hypot(same[1]![0] - same[0]![0], same[1]![1] - same[0]![1])).toBeLessThan(12);
  });

  test('ten answers have room for their names, so the picture is taller', () => {
    const rows = Array.from({ length: 10 }, (_, i) => i);
    const p = plan({ days: { xs: [1, 2, 3], ys: [0, 5, 9], rows } });
    expect(p.height).toBeGreaterThan(550);
    expect(p.rows).toHaveLength(10);
    // The lowest answer is at the bottom, and a dot is under its row's name.
    expect(p.rows[0]!.y).toBeGreaterThan(p.rows[9]!.y);
    const lowest = dotsOf(p).find(([, y]) => y > p.rows[0]!.y)!;
    expect(lowest[1] - p.dot / 2).toBeGreaterThan(p.rows[0]!.name);
    expect(p.curve).toBe('');
  });
});
