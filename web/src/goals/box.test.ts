// What a goal is written with, the days its box takes, what − and + move by, and the usual amounts it offers.
import { describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { YearGoalKind, YearGoalRow } from '../model/types';
import { randomYearGoal, yearGoal } from '../testing/yearGoals';
import { daysToWrite, stepOf, stepped, usualAmounts, writtenWith } from './box';
import type { YearGoalDef } from './defs';
import { validateYearGoal } from './validate';

const NOW = '2027-07-17';
const valued = { target: 75, start_value: 82, direction: 'down', counts: 'end' } as const;

describe('what it is written with', () => {
  test.each<[string, YearGoalDef, string | null]>([
    ['up to 100, with no decimals', yearGoal('sum', { target: 100 }), 'plus'],
    ['more than that', yearGoal('sum', { target: 101 }), 'add'],
    ['with decimals', yearGoal('sum', { target: 12, decimals: 1 }), 'add'],
    ['a time', yearGoal('sum', { target: 60, time_format: 'hm' }), 'add'],
    ['a value', yearGoal('value', valued), 'value'],
    ['an average', yearGoal('average', { target: 8, direction: 'up' }), 'result'],
    ['a checklist', yearGoal('checklist', {}, [['A', null]]), 'items'],
    ['done or not', yearGoal('once'), 'once'],
    ['done already', yearGoal('once', { done_on: '2027-03-01' }), null],
    ['before its first day', yearGoal('sum', { target: 12, first_day: '2027-08-01' }), null],
    ['abandoned', yearGoal('sum', { target: 12, abandoned_on: '2027-03-01' }), null],
    [
      'out of time, where today is not a day of its own',
      yearGoal('sum', { target: 12, last_day: '2027-06-30' }),
      'add',
    ],
    ['reached, which goes on', yearGoal('sum', { target: 1 }, [['2027-02-01', 1]]), 'plus'],
  ])('%s', (_, def, how) => {
    expect(writtenWith(def, NOW)).toBe(how);
  });

  test('the days are those of the term, up to today, and out of time up to its last one', () => {
    expect(daysToWrite({ first_day: '2027-01-01', last_day: '2027-12-31' }, NOW)).toEqual({ min: '2027-01-01', max: NOW }); // prettier-ignore
    expect(daysToWrite({ first_day: '2027-01-01', last_day: null }, NOW).max).toBe(NOW);
    expect(daysToWrite({ first_day: '2027-01-01', last_day: '2027-06-30' }, NOW).max).toBe('2027-06-30');
  });
});

describe('− and +', () => {
  test.each<[string, YearGoalKind, Partial<YearGoalRow>, number]>([
    ['a sum', 'sum', { target: 12 }, 1],
    ['a sum with cents', 'sum', { target: 5000, decimals: 2 }, 1],
    ['a sum of less than one', 'sum', { target: 0.5, decimals: 2 }, 0.01],
    ['a value', 'value', valued, 1],
    ['a value in whole numbers that admits decimals', 'value', { ...valued, decimals: 3 }, 1],
    ['a value that starts from a decimal', 'value', { ...valued, start_value: 82.5, decimals: 3 }, 0.1],
    ['a value that wants one', 'value', { ...valued, target: 74.75, decimals: 3 }, 0.1],
    ['an average in whole numbers', 'average', { target: 8, direction: 'up', decimals: 2 }, 1],
    ['an average that wants a decimal', 'average', { target: 8.25, direction: 'up', decimals: 2 }, 0.1],
    ['a time', 'value', { target: 1500, direction: 'down', counts: 'any', time_format: 'ms' }, 1],
  ])('%s', (_, kind, over, step) => {
    expect(stepOf(yearGoal(kind, over))).toBe(step);
  });

  test('a value and an average go by 0.1 from the first decimal written in them, and by 1 again without it', () => {
    const over = { ...valued, decimals: 3 };
    const [whole, half] = [['2027-02-01', 80] as const, ['2027-03-01', 77.6] as const];
    expect(stepOf(yearGoal('value', over, [whole]))).toBe(1);
    const both = yearGoal('value', over, [whole, half]);
    expect(stepOf(both)).toBe(0.1);
    const [first, second] = both.entries;
    expect(stepOf({ ...both, entries: [first!, { ...second!, deleted_at: '2027-03-02T00:00:00.000Z' }] })).toBe(1);
    const marks = { target: 8, direction: 'up', decimals: 2 } as const;
    expect(stepOf(yearGoal('average', marks, [['2027-02-01', 7]]))).toBe(1);
    expect(stepOf(yearGoal('average', marks, [['2027-02-01', 7.25]]))).toBe(0.1);
  });

  test('they start where the goal is, and are never off by a rounding', () => {
    const weight = yearGoal('value', { ...valued, decimals: 1 }, [['2027-02-01', 77.6]]);
    expect(stepped(weight, null, -1)).toBe(77.5);
    expect(stepped(yearGoal('value', valued), null, -1)).toBe(81);
    const marks = yearGoal('average', { target: 8.5, direction: 'up', decimals: 1 });
    expect(stepped(marks, null, 1)).toBe(8.6);
    expect(stepped(marks, 0.1, 1)).toBe(0.2);
    expect(stepped(marks, 0.2, 1)).toBe(0.3);
    expect(stepped(marks, 0, -1)).toBe(-0.1);
  });

  test('an amount and a time never go below nothing', () => {
    expect(stepped(yearGoal('sum', { target: 12 }), null, -1)).toBe(0);
    expect(stepped(yearGoal('sum', { target: 12 }), 3, -1)).toBe(2);
    const race = yearGoal('value', { target: 1500, direction: 'down', counts: 'any', time_format: 'ms' });
    expect(stepped(race, 0, -1)).toBe(0);
  });

  test('from whatever a goal holds, a step is a number it can hold', () => {
    const random = seeded(44);
    for (let i = 0; i < 1500; i++) {
      const def = randomYearGoal(() => random.next());
      if (def.goal.kind === 'once' || def.goal.kind === 'checklist') continue;
      const amount = stepped(def, null, random.next() < 0.5 ? 1 : -1);
      const { first_day: day } = def.goal;
      if (amount === 0) continue; // nothing to write in a sum
      const entry = { ...yearGoal('sum', {}, [[day, amount]]).entries[0]!, goal_id: def.goal.id };
      expect(validateYearGoal({ ...def, entries: [...def.entries, entry] }), JSON.stringify(def.goal)).toEqual([]);
    }
  });
});

test('the usual amounts are the four written most often, added or taken away, once three differ', () => {
  const saved = (...amounts: number[]) =>
    yearGoal('sum', { target: 5000 }, amounts.map((n) => ['2027-02-01', n] as const)); // prettier-ignore
  expect(usualAmounts(saved(100, 100, 50))).toEqual([]);
  expect(usualAmounts(saved(100, -100, 50, 200))).toEqual([50, 100, 200]);
  expect(usualAmounts(saved(10, 20, 20, 30, 30, 40, 40, 50, 50))).toEqual([20, 30, 40, 50]);
  // None for a value or a result: the last one is nearer than any of them.
  expect(usualAmounts(yearGoal('value', valued, [['2027-02-01', 1], ['2027-02-01', 2], ['2027-02-01', 3]]))).toEqual([]); // prettier-ignore
});
