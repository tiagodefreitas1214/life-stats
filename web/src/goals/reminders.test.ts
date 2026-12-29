// When a goal asks to be checked and which ones wait (docs/specs/year-goals.md, "Reminders"): the days worked out apart
// from the app, one reminder at most after months away, and the last word when a term ends.
import { describe, expect, test } from 'vitest';
import type { YearGoalKind, YearGoalReminders, YearGoalRow } from '../model/types';
import { yearGoal } from '../testing/yearGoals';
import { reminderDays, waitingFor, waitingGoals } from './reminders';

const days = (
  first_day: string,
  last_day: string | null,
  reminders: YearGoalReminders,
  reminders_from: string | null = null,
) => reminderDays(yearGoal('sum', { target: 5, first_day, last_day, reminders, reminders_from }));

describe('the days', () => {
  test('worked out apart from the app', () => {
    expect(days('2027-01-01', '2027-07-31', 'thirds')).toEqual(['2027-03-13', '2027-05-22']);
    expect(days('2027-01-01', '2027-12-31', 'thirds')).toEqual(['2027-05-03', '2027-09-01']);
  });
  test('halfway and quarters, and a leap year is a day longer', () => {
    expect(days('2027-01-01', '2027-12-31', 'half')).toEqual(['2027-07-03']);
    expect(days('2028-01-01', '2028-12-31', 'half')).toEqual(['2028-07-02']);
    expect(days('2028-01-01', '2028-12-31', 'quarters')).toEqual(['2028-04-02', '2028-07-02', '2028-10-02']);
  });
  test('none, and none with no last day', () => {
    expect(days('2027-01-01', '2027-12-31', 'none')).toEqual([]);
    expect(days('2027-01-01', null, 'quarters')).toEqual([]);
  });
  test('terms of one to four days: never the first nor the last day, and two on one day are one', () => {
    for (const reminders of ['half', 'thirds', 'quarters'] as const) {
      expect(days('2027-01-01', '2027-01-01', reminders)).toEqual([]);
      expect(days('2027-01-01', '2027-01-02', reminders)).toEqual([]);
    }
    expect(days('2027-01-01', '2027-01-03', 'half')).toEqual([]);
    expect(days('2027-01-01', '2027-01-03', 'thirds')).toEqual(['2027-01-02']);
    expect(days('2027-01-01', '2027-01-03', 'quarters')).toEqual(['2027-01-02']);
    expect(days('2027-01-01', '2027-01-04', 'quarters')).toEqual(['2027-01-02', '2027-01-03']);
  });
  test('after the last day changes, spread over the time left from that day on', () => {
    expect(days('2027-01-01', '2028-03-31', 'half', '2028-01-02')).toEqual(['2028-02-16']);
    expect(days('2027-06-01', '2027-06-30', 'half', '2027-01-01'), 'changed before it started').toEqual(['2027-06-16']);
  });
});

describe('waiting', () => {
  const goal = (over: Partial<YearGoalRow>, written: [string, number][] = []) =>
    yearGoal('sum', { target: 5, reminders: 'quarters', checked_on: '2027-01-01', ...over }, written);
  const why = (over: Partial<YearGoalRow>, today: string, written: [string, number][] = []) => {
    const w = waitingFor(goal(over, written), today);
    return w && `${w.why} ${w.day}`;
  };

  test('from the reminder’s day until it is opened', () => {
    // The quarters of 2027: 2 April, 3 July and 2 October.
    expect(why({}, '2027-04-01')).toBeNull();
    expect(why({}, '2027-04-02')).toBe('reminder 2027-04-02');
    expect(why({}, '2027-05-20')).toBe('reminder 2027-04-02');
    expect(why({ checked_on: '2027-04-02' }, '2027-05-20')).toBeNull();
    expect(why({ checked_on: '2027-04-02' }, '2027-07-03')).toBe('reminder 2027-07-03');
  });

  test('after months away only the latest waits', () => {
    expect(why({}, '2027-11-01')).toBe('reminder 2027-10-02');
  });

  test('days before the goal was made don’t count', () => {
    expect(why({ checked_on: '2027-08-15' }, '2027-08-20')).toBeNull();
    expect(why({ checked_on: '2027-08-15' }, '2027-10-02')).toBe('reminder 2027-10-02');
  });

  test('only an active goal waits for a reminder', () => {
    expect(why({}, '2027-05-01', [['2027-03-01', 5]])).toBeNull();
    expect(why({ abandoned_on: '2027-02-01' }, '2027-05-01')).toBeNull();
    expect(why({ first_day: '2027-02-01', last_day: '2028-01-31' }, '2027-01-20')).toBeNull();
  });

  test('when the last day is over it waits once more, unless it was reached before or given up', () => {
    expect(why({ checked_on: '2027-10-10' }, '2027-12-31')).toBeNull();
    expect(why({ checked_on: '2027-10-10' }, '2028-01-01')).toBe('ended 2028-01-01');
    expect(why({ checked_on: '2027-12-31' }, '2028-02-01'), 'opened on its last day: it hadn’t ended').toBe(
      'ended 2028-01-01',
    );
    expect(why({ checked_on: '2028-01-01' }, '2028-02-01')).toBeNull();
    expect(why({}, '2028-02-01', [['2027-12-31', 5]]), 'reached before').toBeNull();
    expect(why({ abandoned_on: '2027-02-01' }, '2028-02-01')).toBeNull();
  });

  const ALL: [string, YearGoalKind, Partial<YearGoalRow>][] = [
    ['a sum with no reminders', 'sum', { target: 5 }],
    ['a value at some point', 'value', { counts: 'any', direction: 'up', target: 5 }],
    ['a value at the end', 'value', { counts: 'end', direction: 'up', target: 5, start_value: 0 }],
    ['an average', 'average', { direction: 'up', target: 5 }],
    ['done or not', 'once', {}],
  ];
  test.each(ALL)('%s says how it ended, reminders or not', (_, kind, over) => {
    const def = yearGoal(kind, { reminders: 'none', ...over });
    expect(waitingFor(def, '2027-12-31')).toBeNull();
    expect(waitingFor(def, '2028-01-01')).toMatchObject({ why: 'ended', day: '2028-01-01' });
  });

  test('one judged at the end waits when it was reached then, too', () => {
    const marks = yearGoal('average', { direction: 'up', target: 5 }, [['2027-02-01', 6]]);
    expect(waitingFor(marks, '2028-01-01')).toMatchObject({ why: 'ended' });
  });

  test('every goal that waits, once each, in the order they are shown', () => {
    const june = goal({ last_day: '2027-06-30' });
    const year = goal({});
    const ended = goal({ last_day: '2027-02-28' });
    const quiet = goal({ checked_on: '2027-05-10' });
    expect(waitingGoals([ended, quiet, year, june], '2027-05-10')).toEqual([
      { goalId: june.goal.id, why: 'reminder', day: '2027-04-02' },
      { goalId: year.goal.id, why: 'reminder', day: '2027-04-02' },
      { goalId: ended.goal.id, why: 'ended', day: '2027-03-01' },
    ]);
  });
});
