// The group of a year goal and the day it was reached, for each kind; which comes first, reached or abandoned; and the
// order of each group (docs/specs/year-goals.md, "The four groups").
import { describe, expect, test } from 'vitest';
import type { YearGoalKind, YearGoalRow } from '../model/types';
import { goalRows, yearGoal } from '../testing/yearGoals';
import type { YearGoalDef } from './defs';
import { goalsByGroup, standingOf } from './groups';

const LATER = '2028-03-01';
const at = (def: YearGoalDef, today = LATER) => {
  const { group, day } = standingOf(def, today);
  return day === null ? group : `${group} ${day}`;
};

describe('a sum', () => {
  const money = (written: [string, number][], over: Partial<YearGoalRow> = {}) =>
    yearGoal('sum', { target: 500, ...over }, written);

  test('is reached on the first day at whose end there is enough, whenever it was written', () => {
    expect(
      at(
        money([
          ['2027-03-01', 300],
          ['2027-02-01', 200],
        ]),
        '2027-04-01',
      ),
    ).toBe('reached 2027-03-01');
    expect(
      at(
        money([
          ['2027-03-01', 300],
          ['2027-02-01', 199],
        ]),
        '2027-04-01',
      ),
    ).toBe('active');
  });

  test('taking money out weeks later doesn’t undo it', () => {
    expect(
      at(
        money([
          ['2027-02-01', 500],
          ['2027-02-20', -400],
        ]),
      ),
    ).toBe('reached 2027-02-01');
  });

  test('a mistake corrected on the same day never counts, in whichever order it was written', () => {
    expect(
      at(
        money([
          ['2027-02-01', 5000],
          ['2027-02-01', -4900],
        ]),
        '2027-04-01',
      ),
    ).toBe('active');
    expect(
      at(
        money([
          ['2027-02-01', -4900],
          ['2027-02-01', 5000],
        ]),
        '2027-04-01',
      ),
    ).toBe('active');
  });

  test('what was done on the last day and written after it counts on its day; the day after, it can’t', () => {
    const run = money([['2027-06-01', 400]]);
    expect(at(run, '2027-12-31')).toBe('active');
    expect(at(run, '2028-01-01')).toBe('out_of_time 2027-12-31');
    expect(
      at(
        money([
          ['2027-06-01', 400],
          ['2027-12-30', 100],
        ]),
        '2028-01-02',
      ),
    ).toBe('reached 2027-12-30');
    expect(
      at(
        money([
          ['2027-06-01', 400],
          ['2028-01-01', 100],
        ]),
        '2028-01-02',
      ),
      'outside the term',
    ).toBe('out_of_time 2027-12-31');
  });

  test('0.1 ten times is 1, with no rounding in between', () => {
    const tenths = Array.from({ length: 10 }, (_, i) => [`2027-02-${10 + i}`, 0.1] as [string, number]);
    expect(at(money(tenths, { target: 1, decimals: 1 }), '2027-04-01')).toBe('reached 2027-02-19');
    expect(at(money(tenths.slice(1), { target: 1, decimals: 1 }), '2027-04-01')).toBe('active');
  });

  test('a deleted entry is not there', () => {
    const def = money([['2027-02-01', 500]]);
    const gone = def.entries.map((e) => ({ ...e, deleted_at: '2027-02-02T09:00:00.000Z' }));
    expect(at({ ...def, entries: gone }, '2027-04-01')).toBe('active');
  });
});

describe('a value', () => {
  const value = (counts: 'end' | 'any', written: [string, number][], over: Partial<YearGoalRow> = {}) =>
    yearGoal('value', { counts, direction: 'down', start_value: 82, target: 75, ...over }, written);

  test('at some point: the first day one got there, and a worse one later changes nothing', () => {
    const def = value('any', [['2027-04-01', 74], ['2027-03-01', 75], ['2027-09-01', 90]]); // prettier-ignore
    expect(at(def, '2027-10-01')).toBe('reached 2027-03-01');
  });

  test('at the end: only once the term is over, by the last value, on the last day', () => {
    const def = value('end', [
      ['2027-03-01', 70],
      ['2027-11-01', 75],
    ]);
    expect(at(def, '2027-12-31')).toBe('active');
    expect(at(def, '2028-01-01')).toBe('reached 2027-12-31');
    expect(
      at(
        value('end', [
          ['2027-03-01', 70],
          ['2027-11-01', 76],
        ]),
      ),
    ).toBe('out_of_time 2027-12-31');
    expect(at(value('end', []))).toBe('out_of_time 2027-12-31');
  });

  test('of two on the last day written in, the one written last', () => {
    expect(
      at(
        value('end', [
          ['2027-11-01', 80],
          ['2027-11-01', 75],
        ]),
      ),
    ).toBe('reached 2027-12-31');
    expect(
      at(
        value('end', [
          ['2027-11-01', 75],
          ['2027-11-01', 80],
        ]),
      ),
    ).toBe('out_of_time 2027-12-31');
  });

  test('upwards, and exactly the number', () => {
    const up = { direction: 'up', start_value: 10, target: 20 } as const;
    expect(at(value('any', [['2027-03-01', 20]], up))).toBe('reached 2027-03-01');
    expect(at(value('any', [['2027-03-01', 19]], up))).toBe('out_of_time 2027-12-31');
  });
});

test('an average is judged once the last day is over, on that day', () => {
  const marks = (list: [string, number][], direction: 'up' | 'down' = 'up') =>
    yearGoal('average', { target: 8, direction }, list);
  expect(
    at(
      marks([
        ['2027-03-01', 7],
        ['2027-04-01', 9],
      ]),
      '2027-12-31',
    ),
  ).toBe('active');
  expect(
    at(
      marks([
        ['2027-03-01', 7],
        ['2027-04-01', 9],
      ]),
      '2028-01-01',
    ),
  ).toBe('reached 2027-12-31');
  expect(
    at(
      marks([
        ['2027-03-01', 7],
        ['2027-04-01', 8],
      ]),
    ),
  ).toBe('out_of_time 2027-12-31');
  expect(at(marks([['2027-03-01', 7]], 'down'))).toBe('reached 2027-12-31');
  expect(at(marks([]))).toBe('out_of_time 2027-12-31');
});

test('a checklist is reached by the tick that made enough: all of them, or as many as the user asked for', () => {
  const items: [string, string | null][] = [['A', '2027-05-01'], ['B', '2027-03-01'], ['C', '2027-04-01'], ['D', null]]; // prettier-ignore
  expect(at(yearGoal('checklist', { target: 2 }, items), '2027-06-01')).toBe('reached 2027-04-01');
  expect(at(yearGoal('checklist', {}, items), '2027-06-01')).toBe('active');
  expect(at(yearGoal('checklist', {}, items.slice(0, 3)), '2027-06-01')).toBe('reached 2027-05-01');
});

test('done or not is reached on the day the user gave', () => {
  expect(at(yearGoal('once'), '2027-06-01')).toBe('active');
  expect(at(yearGoal('once', { done_on: '2027-04-25' }), '2027-06-01')).toBe('reached 2027-04-25');
});

test('a goal that hasn’t started, and one with no last day, are active', () => {
  expect(at(yearGoal('sum', { target: 5, first_day: '2027-06-01' }), '2027-01-01')).toBe('active');
  expect(at(yearGoal('sum', { target: 5, last_day: null }), '2040-01-01')).toBe('active');
});

describe('reached or abandoned', () => {
  const MARCH = { abandoned_on: '2027-03-15' };
  const AFTER = { abandoned_on: '2028-01-05' };

  // What is reached on a day comes before "abandoned", whenever each was written.
  const ON_A_DAY: [string, YearGoalKind, Partial<YearGoalRow>, [string, number | string | null][]][] = [
    ['a sum', 'sum', { target: 5 }, [['2027-02-01', 5]]],
    ['a checklist', 'checklist', {}, [['A', '2027-02-01']]],
    ['a value at some point', 'value', { counts: 'any', direction: 'up', target: 5 }, [['2027-02-01', 5]]],
    ['an “I did it”', 'once', { done_on: '2027-02-01' }, []],
  ];
  test.each(ON_A_DAY)('%s reached on a day is reached, and stays so', (_, kind, over, written) => {
    for (const today of ['2027-03-20', LATER])
      expect(at(yearGoal(kind, { ...over, ...MARCH }, written), today)).toBe('reached 2027-02-01');
  });

  const AT_THE_END: [string, YearGoalKind, Partial<YearGoalRow>][] = [
    ['an average', 'average', { target: 5, direction: 'up' }],
    ['a value at the end', 'value', { target: 5, direction: 'up', counts: 'end', start_value: 0 }],
  ];
  test.each(AT_THE_END)('%s given up within its term is not judged when it ends', (_, kind, over) => {
    const def = (more: Partial<YearGoalRow>) => yearGoal(kind, { ...over, ...more }, [['2027-02-01', 6]]);
    expect(at(def(MARCH), '2027-03-20')).toBe('abandoned 2027-03-15');
    expect(at(def(MARCH))).toBe('abandoned 2027-03-15');
    expect(at(def({ abandoned_on: '2027-12-31' })), 'on its last day').toBe('abandoned 2027-12-31');
    expect(at(def(AFTER)), 'after it, from another device: it had been judged').toBe('reached 2027-12-31');
    expect(at(def({}))).toBe('reached 2027-12-31');
  });

  test.each(AT_THE_END)('%s that doesn’t meet its number stays abandoned', (_, kind, over) => {
    expect(at(yearGoal(kind, { ...over, ...AFTER }, [['2027-02-01', 1]]))).toBe('abandoned 2028-01-05');
  });

  test('abandoned comes before out of time', () => {
    expect(at(yearGoal('sum', { target: 5, ...MARCH }))).toBe('abandoned 2027-03-15');
  });
});

test('each group in its order, and a tie by which was made first', () => {
  const next = goalRows();
  const make = (name: string, over: Partial<YearGoalRow>) => yearGoal('once', { name, ...over }, [], next);
  const goals = [
    make('no last day', { last_day: null }),
    make('ends in June', { last_day: '2027-06-30' }),
    make('ends in May, made first', { last_day: '2027-05-31' }),
    make('ends in May, made after', { last_day: '2027-05-31' }),
    make('ended in January', { last_day: '2027-01-31' }),
    make('ended in February', { last_day: '2027-02-28' }),
    make('done in February', { done_on: '2027-02-10' }),
    make('done in March', { done_on: '2027-03-10' }),
    make('left in January', { abandoned_on: '2027-01-10' }),
    make('left in April', { abandoned_on: '2027-04-01' }),
  ];
  const groups = goalsByGroup([...goals].reverse(), '2027-04-15');
  const names = Object.fromEntries(Object.entries(groups).map(([g, defs]) => [g, defs.map((d) => d.goal.name)]));
  expect(names).toEqual({
    active: ['ends in May, made first', 'ends in May, made after', 'ends in June', 'no last day'],
    out_of_time: ['ended in February', 'ended in January'],
    reached: ['done in March', 'done in February'],
    abandoned: ['left in April', 'left in January'],
  });
});

test('a goal that was just reached can stay among the active ones, in its place, and not with the reached ones', () => {
  const next = goalRows();
  const make = (name: string, over: Partial<YearGoalRow>) => yearGoal('once', { name, ...over }, [], next);
  const goals = [
    make('ends in June', { last_day: '2027-06-30' }),
    make('just done', { last_day: '2027-05-31', done_on: '2027-04-15' }),
    make('done before', { last_day: '2027-05-31', done_on: '2027-04-15' }),
  ];
  const stays = new Set([goals[1]!.goal.id]);
  const { active, reached } = goalsByGroup(goals, '2027-04-15', stays);
  expect(active.map((d) => d.goal.name)).toEqual(['just done', 'ends in June']);
  expect(reached.map((d) => d.goal.name)).toEqual(['done before']);
  // One that stops being reached, or runs out of time meanwhile, is where any other is.
  expect(goalsByGroup(goals, '2027-07-01', new Set(goals.map((d) => d.goal.id))).out_of_time).toHaveLength(1);
});
