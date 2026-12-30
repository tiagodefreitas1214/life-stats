// Each state a goal can be in, as its card says it (docs/specs/design/goals.md, "How it is going").
import { describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import { addDays } from '../metrics/calendar';
import { randomYearGoal, yearGoal } from '../testing/yearGoals';
import type { YearGoalDef } from './defs';
import { readYearGoal } from './reading';
import { stateOf } from './state';

const at = (def: YearGoalDef, today: string) => stateOf(def, readYearGoal(def, today), today);
const books = (done: number, over = {}) => yearGoal('sum', { target: 12, ...over }, [['2027-01-02', done]]);

describe('a goal says one thing', () => {
  test('a sum, from before it begins to after it ends', () => {
    expect(at(yearGoal('sum', { target: 12 }), '2026-12-30')).toEqual({ is: 'not_started', day: '2027-01-01' });
    expect(at(yearGoal('sum', { target: 12 }), '2027-02-07')).toEqual({ is: 'just_started' });
    expect(at(books(7), '2027-07-17')).toEqual({ is: 'well' });
    expect(at(books(5), '2027-07-17')).toEqual({ is: 'behind' });
    expect(at(books(5), '2027-10-10')).toEqual({ is: 'far_behind' });
    expect(at(books(12), '2027-10-10')).toEqual({ is: 'reached', day: '2027-01-02' });
    expect(at(books(5), '2028-01-01')).toEqual({ is: 'out_of_time', day: '2027-12-31' });
    expect(at(books(5, { abandoned_on: '2027-03-04' }), '2027-07-17')).toEqual({ is: 'abandoned', day: '2027-03-04' });
  });

  test('with no last day, or a value at some point, its percentage alone', () => {
    expect(at(yearGoal('sum', { target: 5000, last_day: null }, [['2027-02-01', 2150]]), '2027-07-17')).toEqual({
      is: 'own_pace',
      percent: 43,
    });
    const race = { target: 1500, direction: 'down', counts: 'any', time_format: 'ms' } as const;
    expect(at(yearGoal('value', race, [['2027-02-01', 1600]]), '2027-07-17')).toEqual({
      is: 'own_pace',
      percent: null,
    });
    expect(at(yearGoal('value', { ...race, start_value: 1700 }, [['2027-02-01', 1600]]), '2027-07-17')).toEqual({
      is: 'own_pace',
      percent: 50,
    });
  });

  test('a value at the end is judged on the day it was written, and stays fine if that was at the start', () => {
    const weight = { target: 75, start_value: 82, direction: 'down', counts: 'end', decimals: 1 } as const;
    expect(at(yearGoal('value', weight), '2027-07-17')).toEqual({ is: 'nothing_written' });
    expect(at(yearGoal('value', weight, [['2027-01-05', 82]]), '2027-01-20')).toEqual({ is: 'just_started' });
    expect(at(yearGoal('value', weight, [['2027-01-05', 82]]), '2027-07-17')).toEqual({ is: 'well' });
    expect(at(yearGoal('value', weight, [['2027-07-10', 82]]), '2027-07-17')).toEqual({ is: 'far_behind' });
  });

  test('an average is on or off target for now, and done or not isn’t judged', () => {
    const course = { target: 8, direction: 'up' } as const;
    expect(at(yearGoal('average', course), '2027-07-17')).toEqual({ is: 'nothing_written' });
    expect(at(yearGoal('average', course, [['2027-01-02', 8]]), '2027-01-03')).toEqual({ is: 'on_target' });
    expect(at(yearGoal('average', course, [['2027-01-02', 7]]), '2027-07-17')).toEqual({ is: 'off_target' });
    expect(at(yearGoal('once'), '2027-07-17')).toEqual({ is: 'not_yet' });
    expect(at(yearGoal('once', { last_day: null }), '2026-07-17')).toEqual({ is: 'not_started', day: '2027-01-01' });
    expect(at(yearGoal('once', { done_on: '2027-02-03' }), '2027-07-17')).toEqual({ is: 'reached', day: '2027-02-03' });
  });
});

test('every goal made up has a state, and it never says more than its reading does', () => {
  const { next: random } = seeded(2742);
  const seen = new Set<string>();
  for (let n = 0; n < 3000; n++) {
    const def = randomYearGoal(random);
    // No earlier than what is written in it: no day is still to come.
    const today = [
      addDays(def.goal.first_day, Math.floor(random() * 500) - 30),
      ...def.entries.map((e) => e.day),
    ].reduce((a, b) => (a > b ? a : b));
    const reading = readYearGoal(def, today);
    const state = stateOf(def, reading, today);
    seen.add(state.is);
    if (['well', 'behind', 'far_behind'].includes(state.is)) expect(reading.pace?.pace).toBe(state.is);
    if (reading.pace && reading.pace.pace !== 'well' && def.goal.kind !== 'average')
      expect(state.is).toBe(reading.pace.pace);
    if (reading.group !== 'active') expect(state).toEqual({ is: reading.group, day: reading.day });
  }
  expect([...seen].sort()).toEqual(
    ['abandoned', 'behind', 'far_behind', 'just_started', 'not_started', 'not_yet', 'nothing_written', 'off_target']
      .concat('on_target', 'out_of_time', 'own_pace', 'reached', 'well')
      .sort(),
  );
});
