// Made-up progress for a goal that is being made: a third of the way, going well, never reached, in numbers as round as the
// user's own, whatever the goal is.
import { expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { YearGoalRow } from '../model/types';
import { goalRows, randomYearGoal } from '../testing/yearGoals';
import type { YearGoalDef } from './defs';
import { averageOf } from './done';
import { readYearGoal } from './reading';
import { sampleOf } from './sample';
import { stateOf } from './state';
import { validateYearGoal } from './validate';

const TODAY = '2026-12-26';
const make = goalRows();
const rows = make();
const YEAR = { last_day: '2027-12-31' };
const made = (kind: YearGoalRow['kind'], set: Partial<YearGoalRow> = {}, items = 0): YearGoalDef => {
  const goal = rows.yearGoal(kind, 'A goal', '2027-01-01', { ...YEAR, ...set });
  return { goal, entries: [], items: Array.from({ length: items }, (_, i) => rows.goalItem(goal.id, `Item ${i}`)) };
};
const amounts = (def: YearGoalDef) => sampleOf(def, TODAY, rows).def.entries.map((e) => e.amount);

test('a sum has a third of its number: whole ones one by one, else to two figures', () => {
  expect(amounts(made('sum', { target: 12 }))).toEqual([4]);
  expect(amounts(made('sum', { target: 5 }))).toEqual([2]);
  expect(amounts(made('sum', { target: 1 }))).toEqual([]);
  expect(amounts(made('sum', { target: 5000 }))).toEqual([1700]);
  expect(amounts(made('sum', { target: 2500, decimals: 2 }))).toEqual([840]);
  expect(amounts(made('sum', { target: 0.5, decimals: 1 }))).toEqual([0.2]);
});

test('a value is a third of the way, up or down, in the decimals that were typed', () => {
  const value = { counts: 'end', direction: 'down', decimals: 3 } as const;
  expect(amounts(made('value', { ...value, start_value: 82, target: 75 }))).toEqual([79]);
  expect(amounts(made('value', { ...value, start_value: 82.4, target: 75 }))).toEqual([79.9]);
  expect(amounts(made('value', { ...value, start_value: 2, target: 1 }))).toEqual([1.6]);
  expect(amounts(made('value', { ...value, direction: 'up', start_value: -20, target: 0 }))).toEqual([-13]);
  expect(amounts(made('value', { ...value, decimals: 0, start_value: 1530, target: 1470, time_format: 'ms' }))).toEqual(
    [1510],
  );
  // Nothing between them, and no start to come from.
  expect(amounts(made('value', { ...value, decimals: 0, start_value: 2, target: 1 }))).toEqual([]);
  expect(amounts(made('value', { counts: 'any', direction: 'down', target: 75 }))).toEqual([]);
});

test('an average has three results around its number, none past the end of a scale', () => {
  const average = { decimals: 2, direction: 'up' } as const;
  expect(amounts(made('average', { ...average, target: 8 }))).toEqual([7, 9, 8]);
  expect(amounts(made('average', { ...average, target: 8.5 }))).toEqual([8.1, 8.9, 8.5]);
  expect(amounts(made('average', { ...average, target: 9.8 }))).toEqual([9.6, 10, 9.8]);
  expect(amounts(made('average', { ...average, target: 10 }))).toEqual([10, 10, 10]);
  expect(amounts(made('average', { ...average, direction: 'down', target: 1.3 }))).toEqual([1.2, 1.4, 1.3]);
  expect(amounts(made('average', { ...average, direction: 'down', target: 1 }))).toEqual([1, 1, 1]);
});

test('a checklist has a third of what it asks for ticked, and done or not nothing', () => {
  const ticked = (def: YearGoalDef) => sampleOf(def, TODAY, rows).def.items.filter((i) => i.done_on).length;
  expect(ticked(made('checklist', {}, 5))).toBe(2);
  expect(ticked(made('checklist', { target: 3 }, 8))).toBe(1);
  expect(ticked(made('checklist', {}, 1))).toBe(0);
  const once = made('once');
  expect(sampleOf(once, TODAY, rows).def).toBe(once);
});

test('the made-up day is a third into the term, or today with no last day', () => {
  const day = (set: Partial<YearGoalRow>) => sampleOf(made('sum', { target: 12, ...set }), TODAY, rows).day;
  expect(day({})).toBe('2027-05-01');
  expect(day({ last_day: '2027-03-31' })).toBe('2027-01-29');
  expect(day({ last_day: '2027-01-01' })).toBe('2027-01-01');
  expect(day({ last_day: null })).toBe('2027-01-01');
  expect(day({ last_day: null, first_day: '2026-01-01' })).toBe(TODAY);
});

test('any goal, made up as it is, is valid, goes well and is not reached', () => {
  const { next } = seeded(26);
  for (let i = 0; i < 1500; i++) {
    const { goal, items } = randomYearGoal(next, make);
    const fresh: YearGoalDef = {
      goal: { ...goal, abandoned_on: null, done_on: null, done_words: null },
      entries: [],
      items: items.map((x) => ({ ...x, done_on: null, note: '', deleted_at: null })),
    };
    const { def, day } = sampleOf(fresh, goal.first_day, rows);
    const said = JSON.stringify([def.goal, def.entries.map((e) => e.amount), day]);
    expect(validateYearGoal(def), said).toEqual([]);
    const reading = readYearGoal(def, day);
    // An average is judged only once its term is over; the made-up day is never past it.
    expect(reading.group, said).toBe('active');
    expect(['behind', 'far_behind', 'off_target'], said).not.toContain(stateOf(def, reading, day).is);
    if (goal.kind === 'average') expect(averageOf(def), said).toBeCloseTo(goal.target!, 6);
  }
});
