// The columns of levels as they are drawn: each part as high as its days, one over another, its outline all round it and
// thinner than the part itself, whatever the size of the card.
import { describe, expect, test } from 'vitest';
import type { Amounts, Capsule } from '../stats/amounts';
import { partTone } from '../metrics/levels';
import { amountsPlan } from './columnPlan';

/** Columns of so many days at each level, from the first; `empty` where the first level is something that happened. */
function made(days: (number[] | null)[], empty = false): Pick<Amounts, 'capsules' | 'parts'> {
  const n = days.find((d) => d)!.length;
  return {
    capsules: days.map((d, i): Capsule => {
      const first = `2026-${String(i + 1).padStart(2, '0')}-01`;
      const value = d && d.reduce((a, b) => a + b, 0);
      return { first, last: first, value, counted: value ?? 0, line: null, past: false, tone: 0 };
    }),
    parts: {
      levels: Array.from({ length: n }, (_, i) => ({
        score: i,
        name: 'Level ' + i,
        tone: empty && !i ? null : partTone(empty ? i - 1 : i, empty ? n - 1 : n),
      })),
      nothing: empty ? null : 'None',
      slips: false,
      partOf: [],
      days: days.map((d) => d ?? Array<number>(n).fill(0)),
    },
  };
}
/** The boxes of a path: where each starts, and how wide and how high it is. */
const boxes = (path: string) =>
  path
    .split('Z')
    .filter(Boolean)
    .map((p) => {
      const [, x, y, w, r, h] = /^M([\d.-]+) ([\d.-]+)h([\d.-]+)a([\d.-]+) .*?v([\d.-]+)a/.exec(p)!.map(Number) as [number, number, number, number, number, number]; // prettier-ignore
      return { x: x - r, y, width: w + 2 * r, height: h + 2 * r };
    });

const WEEK = { width: 270, height: 92, widest: 22, scale: { lo: 0, hi: 7 } };

test('a column is as high as its days, each part as high as its own, from the first level up', () => {
  const plan = amountsPlan(made([[2, 0, 5], [1, 1, 1], null, [0, 0, 0]]), WEEK);
  const day = (plan.base - plan.y(7)) / 7;
  const parts = boxes(plan.columns!.whole);
  expect(parts).toHaveLength(5); // a level with no day has no part
  const [two, five, ...ones] = parts;
  // Between two parts there is a little room, taken from both.
  expect(two!.height).toBeCloseTo(2 * day - 1.2, 1);
  expect(five!.height).toBeCloseTo(5 * day - 1.2, 1);
  expect(five!.y + five!.height).toBeCloseTo(two!.y - 1.2, 1);
  expect(two!.y + two!.height).toBeCloseTo(plan.base - 0.6, 1);
  for (const one of ones) expect(one.height).toBeCloseTo(day - 1.2, 1);
  // Nothing logged is nothing at all; nothing but the first level, where that is nothing, a dot.
  expect(plan.marks.map((m) => m && m.zero)).toEqual([false, false, null, true]);
});

test('by month the tallest column fills the room there is', () => {
  const plan = amountsPlan(
    made([
      [3, 9],
      [1, 0],
    ]),
    { ...WEEK, scale: undefined },
  );
  expect(plan.y(12)).toBe(1);
  expect(Math.min(...boxes(plan.columns!.whole).map((b) => b.y))).toBeCloseTo(1.6, 1);
});

describe('the outline', () => {
  test('goes round every part but the ones in the whole colour, the empty one too', () => {
    const plan = amountsPlan(made([[1, 2, 3]], true), WEEK);
    expect(plan.columns!.inside.map((p) => p.tone)).toEqual([null, 0.42]);
    const [empty, pale] = boxes(plan.columns!.whole);
    const [insideEmpty, insidePale] = plan.columns!.inside.map((p) => boxes(p.path)[0]!);
    for (const [outer, inner] of [
      [empty!, insideEmpty!],
      [pale!, insidePale!],
    ] as const) {
      expect(inner.x - outer.x).toBeCloseTo(0.8, 1);
      expect(outer.height - inner.height).toBeCloseTo(1.6, 1);
    }
  });

  test('is never all there is of a part: a day in a full month on the smallest card keeps its tone', () => {
    const plan = amountsPlan(made([...Array(12).keys()].map(() => [1, 30])), { width: 134, height: 62, widest: 13 });
    const [day] = boxes(plan.columns!.whole);
    const [inside] = boxes(plan.columns!.inside[0]!.path);
    expect(day!.height).toBeGreaterThan(1);
    expect(inside!.height / day!.height).toBeGreaterThan(0.45);
  });
});

test('ten levels in fifty columns are ten paths, with no number that isn’t one', () => {
  const plan = amountsPlan(made(Array.from({ length: 50 }, () => Array<number>(10).fill(1))), WEEK);
  expect(plan.columns!.inside).toHaveLength(9);
  expect(plan.columns!.whole + plan.columns!.inside.map((p) => p.path).join('')).not.toMatch(/NaN|Infinity|e-/);
});

test('the dot of an empty column is small beside its neighbours, in any room', () => {
  for (const n of [6, 12, 27, 53]) {
    const plan = amountsPlan(made(Array.from({ length: n }, () => [0, 0])), WEEK);
    for (const m of plan.marks) expect(m!.width).toBeLessThanOrEqual(plan.step * 0.32 + 0.001);
  }
});
