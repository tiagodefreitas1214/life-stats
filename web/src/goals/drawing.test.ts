// What a card draws of how far a goal is, and an average as it is written.
import { describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { YearGoalRow } from '../model/types';
import { addDays } from '../metrics/calendar';
import { randomYearGoal, yearGoal } from '../testing/yearGoals';
import type { YearGoalDef } from './defs';
import { averageMeets } from './done';
import { averageShown, drawingOf, isPlusOne } from './drawing';
import { percentOf } from './progress';
import { readYearGoal } from './reading';

const at = (def: YearGoalDef, today = '2027-07-17') => drawingOf(def, readYearGoal(def, today));
const sum = (target: number, done: number, over: Partial<YearGoalRow> = {}) =>
  yearGoal('sum', { target, ...over }, done ? [['2027-01-02', done]] : []);

test('"+1" is for a whole number up to 100, with no decimals and no time', () => {
  const plus = (over: Partial<YearGoalRow>) => isPlusOne(yearGoal('sum', { target: 12, ...over }).goal);
  expect([plus({}), plus({ target: 100 }), plus({ target: 101 })]).toEqual([true, true, false]);
  expect([plus({ decimals: 1 }), plus({ time_format: 'hm' })]).toEqual([false, false]);
  expect(isPlusOne(yearGoal('value', { target: 12, direction: 'up', counts: 'any' }).goal)).toBe(false);
});

describe('what is drawn', () => {
  test('a piece for each up to 16, the ones past the number apart; past that, or with decimals or a time, a bar', () => {
    expect(at(sum(12, 7))).toEqual({ kind: 'pieces', done: 7, extra: 0, all: 12 });
    expect(at(sum(12, 14))).toEqual({ kind: 'pieces', done: 14, extra: 2, all: 14 });
    expect(at(sum(12, 0))).toEqual({ kind: 'pieces', done: 0, extra: 0, all: 12 });
    expect(at(sum(12, -3))).toMatchObject({ done: 0 });
    expect(at(sum(16, 16))).toMatchObject({ kind: 'pieces', all: 16 });
    expect(at(sum(16, 17))).toEqual({ kind: 'bar', share: 1, mark: null });
    expect(at(sum(17, 3))).toMatchObject({ kind: 'bar' });
    expect(at(sum(12, 7, { decimals: 1 }))).toMatchObject({ kind: 'bar' });
    expect(at(sum(12, 7, { time_format: 'hm' }))).toMatchObject({ kind: 'bar' });
  });

  test('a checklist the same way, on how many are asked for', () => {
    const list = (all: number, done: number, target: number | null = null) =>
      yearGoal(
        'checklist',
        { target },
        Array.from({ length: all }, (_, i) => [`${i}`, i < done ? '2027-02-01' : null]),
      );
    expect(at(list(5, 3))).toEqual({ kind: 'pieces', done: 3, extra: 0, all: 5 });
    expect(at(list(8, 6, 5))).toEqual({ kind: 'pieces', done: 6, extra: 1, all: 6 });
    expect(at(list(40, 30))).toMatchObject({ kind: 'bar', share: 0.75 });
  });

  test('a bar has a mark where it would be by now, once a part of it is judged', () => {
    expect(at(sum(5000, 2150))).toEqual({ kind: 'bar', share: 0.43, mark: 2500 / 5000 });
    expect(at(sum(5000, 0), '2027-02-07')).toEqual({ kind: 'bar', share: 0, mark: null });
    expect(at(sum(5000, 2150, { last_day: null }))).toEqual({ kind: 'bar', share: 0.43, mark: null });
    expect(at(sum(5000, 5000))).toEqual({ kind: 'bar', share: 1, mark: null });
  });

  test('a value on its way from its start; with no start, nothing', () => {
    const weight = { target: 75, start_value: 85, direction: 'down', counts: 'any' } as const;
    expect(at(yearGoal('value', weight, [['2027-02-01', 80]]))).toEqual({ kind: 'way', share: 0.5 });
    expect(at(yearGoal('value', { ...weight, start_value: null }, [['2027-02-01', 80]]))).toBeNull();
    expect(at(yearGoal('once'))).toBeNull();
  });

  test('an average’s line fits its results and the number, whatever they are, and draws a place once', () => {
    const marks = (target: number, results: number[]) =>
      at(yearGoal('average', { target, direction: 'up', decimals: 1 }, results.map((n) => ['2027-02-01', n]))); // prettier-ignore
    expect(marks(8, [])).toBeNull();
    expect(marks(8, [8])).toEqual({ kind: 'dots', dots: [0.5], mark: 0.5 });
    const line = marks(0, [-50, 50, 50.01, 1e9]);
    if (line?.kind !== 'dots') throw new Error('no line');
    expect(line.dots[0]).toBeCloseTo(0.06);
    expect(line.dots.at(-1)).toBeCloseTo(0.94, 2);
    expect(line.dots).toHaveLength(2);
    expect(
      marks(
        5,
        Array.from({ length: 1000 }, (_, i) => i / 10),
      ),
    ).toMatchObject({ kind: 'dots' });
  });
});

describe('a number never looks better than it is', () => {
  const average = (target: number, results: number[], over: Partial<YearGoalRow> = {}) =>
    averageShown(yearGoal('average', { target, direction: 'up', decimals: 2, ...over }, results.map((n) => ['2027-02-01', n]))); // prettier-ignore

  test('an average is rounded, but not onto a number it doesn’t meet', () => {
    expect(average(8, [8.5, 7.4, 8.2, 8.6])).toEqual({ n: 8.18, digits: 2 });
    expect(average(8, [8, 8, 7.99])).toEqual({ n: 7.99, digits: 2 }); // 7.9966…
    expect(average(5, [5, 5, 5.01], { direction: 'down' })).toEqual({ n: 5.01, digits: 2 }); // 5.0033…
    expect(average(8, [8, 7.999], { decimals: 3 })).toEqual({ n: 7.999, digits: 3 }); // 7.9995
    expect(average(8, [])).toBeNull();
  });

  test('a percentage is rounded down, so only all of it is 100%', () => {
    expect(percentOf(sum(1000, 999))).toBe(99);
    expect(percentOf(sum(100, 29))).toBe(29); // 0.29 × 100 is 28.999999999999996
    expect(percentOf(sum(6, 8))).toBe(133);
    expect(percentOf(sum(6, -8))).toBe(0);
    expect(percentOf(yearGoal('average', { target: 8, direction: 'up' }, [['2027-02-01', 8]]))).toBeNull();
    expect(percentOf(yearGoal('once'))).toBeNull();
  });

  test('for every goal made up', () => {
    const { next: random } = seeded(2743);
    let averages = 0;
    for (let n = 0; n < 4000; n++) {
      const def = randomYearGoal(random);
      const { share } = readYearGoal(def, addDays(def.goal.first_day, 100));
      const percent = percentOf(def);
      expect(percent === null).toBe(share === null);
      if (percent !== null) expect(percent >= 100).toBe(share! >= 1);
      const drawn = at(def, addDays(def.goal.first_day, 100));
      if (drawn?.kind === 'bar') expect(drawn.share >= 0 && drawn.share <= 1 && (drawn.mark ?? 0) <= 1).toBe(true);
      if (drawn?.kind === 'pieces') expect(drawn.all >= drawn.done && drawn.done >= drawn.extra).toBe(true);
      const shown = averageShown(def);
      if (!shown || def.goal.kind !== 'average') continue;
      averages++;
      const meets = def.goal.direction === 'down' ? shown.n <= def.goal.target! : shown.n >= def.goal.target!;
      expect(meets, JSON.stringify([shown, def.goal.target])).toBe(averageMeets(def));
    }
    expect(averages).toBeGreaterThan(200);
  });
});
