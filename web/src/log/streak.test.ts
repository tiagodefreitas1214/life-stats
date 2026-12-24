// The streak of days with something logged that same day: what adds to it, what breaks it and what does neither.
import { expect, test } from 'vitest';
import type { Day } from '../model/types';
import { addDays } from '../util';
import { loggingStreak } from './streak';

const TODAY = '2026-12-24'; // a Thursday
const never = () => false;
/** `count` days in a row, the last one `to`. */
const run = (to: Day, count: number): Day[] => Array.from({ length: count }, (_, i) => addDays(to, -i));
const streak = (days: Day[], away: (day: Day) => boolean = never, today = TODAY) =>
  loggingStreak(new Set(days), today, away);
const week = (days: Day[], away?: (day: Day) => boolean) => streak(days, away).week.map((d) => d.is);

test('nothing logged yet: no days, no best, and a week with none', () => {
  expect(streak([])).toMatchObject({ now: 0, best: 0 });
  expect(week([])).toEqual(['none', 'none', 'none', 'none', 'ahead', 'ahead', 'ahead']);
});

test('one thing logged today is a day; the days before it count while none is missing', () => {
  expect(streak([TODAY])).toMatchObject({ now: 1, best: 1 });
  expect(streak(run(TODAY, 38))).toMatchObject({ now: 38, best: 38 });
});

test('today with nothing logged yet breaks nothing: the days up to yesterday still count', () => {
  expect(streak(run(addDays(TODAY, -1), 12))).toMatchObject({ now: 12, best: 12 });
});

test('a day with nothing logged starts it again, and the best one stays', () => {
  const before = run(addDays(TODAY, -2), 9); // nothing yesterday
  expect(streak(before)).toMatchObject({ now: 0, best: 9 });
  expect(streak([...before, TODAY])).toMatchObject({ now: 1, best: 9 });
});

test('a day with everything paused neither adds nor breaks, however many there are', () => {
  const trip = new Set(run(addDays(TODAY, -1), 10));
  const before = run(addDays(TODAY, -11), 5);
  expect(streak(before, (d) => trip.has(d))).toMatchObject({ now: 5, best: 5 });
  expect(streak([...before, TODAY], (d) => trip.has(d))).toMatchObject({ now: 6, best: 6 });
  // Something logged on a day away counts as on any other.
  expect(streak([...before, addDays(TODAY, -3), TODAY], (d) => trip.has(d))).toMatchObject({ now: 7, best: 7 });
});

test('the week is Monday to Sunday, across a month and a year, and says what each day was', () => {
  const monday = '2026-12-21';
  expect(streak([]).week.map((d) => d.day)).toEqual(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
  expect(week([monday, TODAY], (d) => d === '2026-12-22')).toEqual([
    'logged',
    'away',
    'none',
    'logged',
    'ahead',
    'ahead',
    'ahead',
  ]);
  expect(streak([], never, '2027-01-01').week[0]!.day).toBe('2026-12-28');
});
