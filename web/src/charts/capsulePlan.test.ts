// Where each capsule goes: from zero, exactly as tall as it is worth, and never thinner or lower than it can be seen.
import { expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { Capsule } from '../stats/amounts';
import { capsulePlan, capsulesIn, CAPSULE, growPlan } from './capsulePlan';

const capsule = (value: number | null, goal: number | null = null, lower = false): Capsule => ({
  first: '2026-12-01',
  last: '2026-12-01',
  value,
  counted: 1,
  line: goal === null ? null : { goal, high: null, ideal: null, lower },
  past: goal !== null && value !== null && (lower ? value > goal : value >= goal),
  tone: 0,
});
const ROOM = { width: 280, height: 100, widest: 22 };

test('a value is as tall as it is worth, a 0 is a dot on the floor, and nothing logged is nothing', () => {
  const { marks, base } = capsulePlan([capsule(4), capsule(2), capsule(0), capsule(null)], ROOM);
  expect(base).toBe(100);
  expect(marks[0]!.height).toBeCloseTo(2 * marks[1]!.height);
  expect(marks[2]).toMatchObject({ zero: true, width: 6, height: 6, y: 94 });
  expect(marks[3]).toBeNull();
});

test('a low value is as low as it is worth, never a whole circle, and never lower than it is seen', () => {
  const { marks, y, base } = capsulePlan([capsule(100), capsule(5), capsule(0.01), capsule(-0.01)], ROOM);
  expect(marks[1]!.height).toBeCloseTo(base - y(5));
  expect(marks[1]!.height).toBeLessThan(marks[1]!.width);
  expect(marks[2]!.height).toBe(CAPSULE.low);
  expect(marks[3]!.height).toBe(CAPSULE.low);
});

test('a total grows from zero where its metric began, and stops where today is', () => {
  const day = '2026-12-01';
  const points = [null, 0, 5, 10, null].map((total) => ({ first: day, last: day, total }));
  const plan = growPlan({ gran: 'day', points, line: null, crossed: null }, { width: 50, height: 104 });
  expect(plan.path).toBe('M10 102L20 102L30 52L40 2');
  expect(plan.area).toBe('M10 102L20 102L30 52L40 2V102H10Z');
});

test('below zero it hangs from the zero line', () => {
  const { marks, base } = capsulePlan([capsule(3), capsule(-1)], ROOM);
  expect(marks[0]!.y + marks[0]!.height).toBeCloseTo(base);
  expect(marks[1]!.y).toBeCloseTo(base);
  expect(base).toBeLessThan(ROOM.height);
});

test('the line is one stretch while the goal is the same, steps where it changes, and is not there without one', () => {
  expect(capsulePlan([capsule(1), capsule(2)], ROOM).line).toBe('');
  const same = capsulePlan([capsule(1, 2), capsule(4, 2)], ROOM).line;
  expect(same.match(/M/g)).toHaveLength(1);
  const stepped = capsulePlan([capsule(1, 2), capsule(4, 3), capsule(1)], ROOM).line;
  expect(stepped.match(/M/g)).toHaveLength(2);
});

test('“stay between” is a band from one value to the other, with a line at each', () => {
  const c = capsule(70);
  c.line = { goal: 60, high: 80, ideal: null, lower: false };
  const { band, line, y } = capsulePlan([c], ROOM);
  expect(band).toEqual([{ x: 0, y: y(80), width: 280, height: y(60) - y(80) }]);
  expect(line.match(/M/g)).toHaveLength(2);
});

test('however many there are, whatever they are worth: none too thin, each as tall as its value', () => {
  const { next } = seeded(8);
  for (let round = 0; round < 500; round++) {
    const width = 134 + next() * 200;
    const n = 1 + Math.floor(next() * capsulesIn(width));
    const lower = next() < 0.5;
    const goal = next() * 10;
    const list = Array.from({ length: n }, () => capsule(Math.round(next() * 12 * 10) / 10, goal, lower));
    const { marks, y, base } = capsulePlan(list, { width, height: 60, widest: 22 });
    marks.forEach((m, i) => {
      if (m!.zero) return;
      expect(m!.width).toBeGreaterThanOrEqual(CAPSULE.least);
      expect(m!.x).toBeGreaterThanOrEqual(i * (width / n));
      expect(m!.x + m!.width).toBeLessThanOrEqual((i + 1) * (width / n) + 1e-9);
      expect(m!.height).toBeCloseTo(Math.max(base - y(list[i]!.value!), CAPSULE.low), 9);
    });
  }
});
