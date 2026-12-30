// How far a year goal is, for each kind, and what was added month by month (docs/specs/year-goals.md, "Progress").
import { describe, expect, test } from 'vitest';
import type { YearGoalRow } from '../model/types';
import { yearGoal } from '../testing/yearGoals';
import { addedByMonth, pastAsked, progressOf } from './progress';
import { effectOf } from './reading';

describe('the share of the way', () => {
  test('a sum: over its number, past 100% too, and never below 0', () => {
    const books = (n: number) => progressOf(yearGoal('sum', { target: 6 }, [['2027-02-01', n]]));
    expect(books(3)).toEqual({ now: 3, asked: 6, share: 0.5 });
    expect(Math.round(books(8).share! * 100)).toBe(133);
    expect(books(-2)).toEqual({ now: -2, asked: 6, share: 0 });
  });

  const weight = (over: Partial<YearGoalRow>, values: [string, number][]) =>
    progressOf(yearGoal('value', { counts: 'end', direction: 'down', start_value: 85, target: 75, ...over }, values));

  test('a value: from its start and in its direction, not from zero', () => {
    expect(weight({}, [['2027-02-01', 80]])).toEqual({ now: 80, asked: 75, share: 0.5 });
    expect(weight({ direction: 'up', start_value: 75, target: 85 }, [['2027-02-01', 80]]).share).toBe(0.5);
    expect(weight({ direction: 'up', start_value: -2000, target: 0 }, [['2027-02-01', -500]]).share).toBe(0.75);
  });

  test('a value goes from 0 to 100%, whichever way it went', () => {
    expect(weight({}, [['2027-02-01', 90]]).share).toBe(0);
    expect(weight({}, [['2027-02-01', 60]]).share).toBe(1);
    expect(weight({}, [])).toEqual({ now: null, asked: 75, share: 0 });
  });

  test('at the end goes by the last value, at some point by the best', () => {
    const values: [string, number][] = [
      ['2027-02-01', 77],
      ['2027-05-01', 84],
    ];
    expect(weight({}, values)).toMatchObject({ now: 84, share: 0.1 });
    expect(weight({ counts: 'any' }, values)).toMatchObject({ now: 77, share: 0.8 });
  });

  test('a value at some point with no start has no percentage', () => {
    expect(weight({ counts: 'any', start_value: null }, [['2027-02-01', 80]])).toEqual({
      now: 80,
      asked: 75,
      share: null,
    });
  });

  test('an average has the average beside its number, as it is; done or not has nothing', () => {
    const marks = yearGoal('average', { target: 8, direction: 'up', decimals: 1 }, [['2027-02-01', 7.5], ['2027-03-01', 8], ['2027-03-02', 8.5]]); // prettier-ignore
    expect(progressOf(marks)).toEqual({ now: 8, asked: 8, share: null });
    expect(progressOf(yearGoal('average', { target: 8, direction: 'up' })).now).toBeNull();
    expect(progressOf(yearGoal('once'))).toEqual({ now: null, asked: null, share: null });
  });

  test('a checklist: ticked over asked for', () => {
    const items: [string, string | null][] = [
      ['A', '2027-02-01'],
      ['B', '2027-02-01'],
      ['C', null],
      ['D', null],
    ];
    expect(progressOf(yearGoal('checklist', {}, items))).toEqual({ now: 2, asked: 4, share: 0.5 });
    expect(progressOf(yearGoal('checklist', { target: 1 }, items))).toEqual({ now: 2, asked: 1, share: 2 });
  });
});

describe('month by month', () => {
  test('a sum: each calendar month of the term so far, the ones with nothing too', () => {
    const def = yearGoal('sum', { target: 9, first_day: '2026-11-20', last_day: '2027-03-10', decimals: 1 }, [
      ['2026-11-20', 0.1],
      ['2026-11-30', 0.2],
      ['2027-01-31', 3],
      ['2027-02-01', -1], // prettier-ignore
    ]);
    const all = [['2026-11', 0.3], ['2026-12', 0], ['2027-01', 3], ['2027-02', -1], ['2027-03', 0]]; // prettier-ignore
    const months = (today: string) => addedByMonth(def, today).map((m) => [m.month, m.added]);
    expect(months('2027-02-01')).toEqual(all.slice(0, 4));
    expect(months('2028-01-01'), 'no further than its last day').toEqual(all);
    expect(months('2026-11-01'), 'not started').toEqual([]);
  });

  test('a checklist: what was ticked; the other kinds add up to nothing', () => {
    const list = yearGoal('checklist', {}, [
      ['A', '2027-02-01'],
      ['B', '2027-02-28'],
      ['C', null],
    ]);
    expect(addedByMonth(list, '2027-03-05').map((m) => m.added)).toEqual([0, 2, 0]);
    expect(
      addedByMonth(yearGoal('average', { target: 8, direction: 'up' }, [['2027-02-01', 7]]), '2027-03-05'),
    ).toEqual([]);
  });
});

test('what a change would do, before saving: it is reached, it stops being, the average goes from 8.2 to 8.06', () => {
  const sum = (...n: number[]) =>
    yearGoal(
      'sum',
      { target: 5 },
      n.map((x) => ['2027-02-01', x] as const),
    );
  expect(effectOf(sum(4), sum(4, 1), '2027-03-01').reached).toBe('starts');
  expect(effectOf(sum(4, 1), sum(4), '2027-03-01').reached).toBe('stops');
  expect(effectOf(sum(4), sum(4, -1), '2027-03-01').reached).toBeNull();
  const marks = (...n: number[]) =>
    yearGoal(
      'average',
      { target: 8, direction: 'up', decimals: 1 },
      n.map((x) => ['2027-02-01', x] as const),
    );
  const { before, after } = effectOf(marks(8, 8.4, 8, 8.4), marks(8, 8.4, 8, 8.4, 7.5), '2027-03-01');
  expect([before.now, after.now]).toEqual([8.2, 8.06]);
});

test('what it has past the number asked for, and nothing when it is just that', () => {
  const run = (n: number) => pastAsked(yearGoal('sum', { target: 300, unit: 'km' }, [['2027-02-01', n]]));
  expect([run(299), run(300), run(340)]).toEqual([null, null, 340]);
  const weight = { target: 75, start_value: 82, direction: 'down', counts: 'end', decimals: 1 } as const;
  const weighs = (n: number) => pastAsked(yearGoal('value', weight, [['2027-02-01', n]]));
  expect([weighs(75.1), weighs(75), weighs(74.5)]).toEqual([null, null, 74.5]);
  // An average says its number unless it is the one asked for, and so does a list with more done than it asked.
  const marks = (n: number) => pastAsked(yearGoal('average', { target: 8, direction: 'up' }, [['2027-02-01', n]]));
  expect([marks(8), marks(9)]).toEqual([null, 9]);
  const items = ['A', 'B', 'C'].map((name) => [name, '2027-02-01'] as const);
  expect(pastAsked(yearGoal('checklist', { target: 2 }, items))).toBe(3);
  expect(pastAsked(yearGoal('checklist', {}, items))).toBeNull();
  expect(pastAsked(yearGoal('once', { done_on: '2027-02-01' }))).toBeNull();
});
