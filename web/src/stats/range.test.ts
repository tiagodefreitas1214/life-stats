// The Stats range: what each name covers, the arrows, two dates kept within the log, its words, and the period it is
// compared with.
import { afterEach, describe, expect, test } from 'vitest';
import { setLanguage } from '../i18n';
import { periodOf } from '../metrics/calendar';
import { goalOn } from '../metrics/defs';
import { judgedOver } from '../metrics/goals';
import type { Day } from '../model/types';
import { everyGoal } from '../testing/goals';
import { seedStore } from '../testing/fixtures';
import { addDays, listDays } from '../util';
import {
  isYear,
  monthRange,
  monthsBack,
  previousRange,
  rangeAround,
  rangeLabel,
  RANGES,
  shownRange,
  stepRange,
  yearOfTwelve,
  type NamedRange,
  type RangeAt,
  type RangeShown,
} from './range';

const TODAY = '2026-12-08'; // a Tuesday
const START = '2025-03-14';

const named = (range: NamedRange, at: Day | '' = ''): RangeAt => ({ range, at, from: '', to: '' });
const dates = (from: Day | '', to: Day | ''): RangeAt => ({ range: 'custom', at: '', from, to });
const shown = (at: RangeAt, today = TODAY, start = START): RangeShown => shownRange(at, today, start)!;
const days = (r: RangeShown) => [r.from, r.to];

afterEach(() => setLanguage('en'));

test('each name covers its whole weeks, months or year, up to today', () => {
  expect(shown(named('week'))).toMatchObject({
    from: '2026-12-07',
    to: TODAY,
    first: '2026-12-07',
    last: '2026-12-13',
  });
  // On a Sunday this week is the whole of it, from its Monday.
  expect(days(shown(named('week'), '2026-12-13'))).toEqual(['2026-12-07', '2026-12-13']);
  expect(shown(named('month'))).toMatchObject({ from: '2026-12-01', to: TODAY, last: '2026-12-31' });
  expect(days(shown(named('3m')))).toEqual(['2026-10-01', TODAY]);
  expect(days(shown(named('6m')))).toEqual(['2026-07-01', TODAY]);
  expect(days(shown(named('year')))).toEqual(['2026-01-01', TODAY]);
  expect(days(shown(named('all')))).toEqual([START, TODAY]);
});

test('all of a log in one year has that year’s frame, past its first weeks, and only its own days and dates', () => {
  const all = (start: Day, today = TODAY) => shown(named('all'), today, start);
  // 45 days, and the 46th.
  expect(all('2026-10-25')).toEqual({ range: 'all', from: '2026-10-25', to: TODAY, first: '2026-10-25', last: TODAY });
  expect(all('2026-10-24')).toEqual({ range: 'all', from: '2026-10-24', to: TODAY, first: '2026-01-01', last: '2026-12-31' }); // prettier-ignore
  expect([all('2026-10-25'), all('2026-10-24')].map(isYear)).toEqual([false, true]);
  expect(rangeLabel(all('2026-10-24'), TODAY)).toBe('24 Oct – 8 Dec 2026');
  expect(isYear(all('2026-01-01', '2026-12-31'))).toBe(true);
  // From another year on, it is never one.
  for (const start of ['2025-12-31', '2024-01-01']) expect(isYear(all(start))).toBe(false);
  expect(isYear(all('2026-12-31', '2027-03-31'))).toBe(false);
  expect(isYear(shown(named('year', '2025-01-01')))).toBe(true);
});

test('two dates that are a month, or the days another range shows, are that range; any others are only dates', () => {
  const is = (from: Day, to: Day, today: Day = TODAY, start: Day = START) => {
    const r = shown(dates(from, to), today, start);
    return [r.range, r.from, r.to, r.first, r.last].join(' ');
  };
  const as = (range: NamedRange, at: Day | '' = '', today: Day = TODAY, start: Day = START) => {
    const r = shown(named(range, at), today, start);
    return [r.range, r.from, r.to, r.first, r.last].join(' ');
  };
  expect(is('2026-10-01', '2026-10-31')).toBe(as('month', '2026-10-01'));
  expect(is('2026-12-31', '2026-12-01')).toBe(as('month'));
  expect(is('2026-08-01', '2026-10-31')).toBe(as('3m', '2026-08-01'));
  expect(is('2025-06-01', '2025-11-30')).toBe(as('6m', '2025-06-01'));
  expect(is('2026-01-01', '2026-12-31')).toBe(as('year'));
  // By the days they show: a month and a year so far, one cut where the log starts, and all of the log.
  expect(is('2026-12-01', TODAY)).toBe(as('month'));
  expect(is('2026-10-01', TODAY)).toBe(as('3m'));
  expect(is('2026-01-01', TODAY)).toBe(as('year'));
  expect(is(START, '2025-03-31')).toBe(as('month', '2025-03-01'));
  expect(is(START, TODAY)).toBe(as('all'));
  expect(is('2020-01-01', TODAY)).toBe(as('all'));
  // One day more or less, or up to a week, is only two dates.
  for (const [from, to] of [
    ['2026-10-01', '2026-10-30'],
    ['2026-10-02', '2026-10-31'],
    ['2026-08-01', '2026-09-30'],
    ['2026-01-02', TODAY],
    ['2026-11-30', '2026-12-06'],
  ] as const)
    expect(is(from, to)).toBe(['custom', from, to, from, to].join(' '));
  expect(shown(dates('2026-12-01', '2026-12-06'), '2026-12-06').range).toBe('custom');
});

test('an old address with 12 months opens the year of the last of them', () => {
  expect(yearOfTwelve('', TODAY)).toEqual(named('year'));
  expect(yearOfTwelve('2026-01-01', TODAY)).toEqual(named('year')); // to December, still running
  expect(yearOfTwelve('2025-02-01', TODAY)).toEqual(named('year')); // to January
  expect(yearOfTwelve('2025-01-01', TODAY)).toEqual(named('year', '2025-01-01'));
  expect(yearOfTwelve('2024-06-01', TODAY)).toEqual(named('year', '2025-01-01'));
});

test('one that is over is named by its first day; an address from the future is the one running', () => {
  expect(days(shown(named('week', '2026-11-30')))).toEqual(['2026-11-30', '2026-12-06']);
  expect(days(shown(named('month', '2026-02-01')))).toEqual(['2026-02-01', '2026-02-28']);
  expect(days(shown(named('3m', '2025-12-01')))).toEqual(['2025-12-01', '2026-02-28']);
  expect(days(shown(named('year', '2025-01-01')))).toEqual([START, '2025-12-31']);
  expect(days(shown(named('month', '2027-02-01')))).toEqual(['2026-12-01', TODAY]);
});

test('months back cross the year', () => {
  expect(monthsBack('2026-02-15', 2)).toBe('2025-12-01');
});

test('the days shown never start before the log or end after today, and two dates work in either order', () => {
  const start = '2026-11-01';
  expect(days(shown(named('year'), TODAY, start))).toEqual([start, TODAY]);
  expect(days(shown(dates('2026-12-31', '2026-11-20'), TODAY, start))).toEqual(['2026-11-20', TODAY]);
  expect(shownRange(dates('2026-11-20', ''), TODAY, start)).toBeNull();
  // Both dates before the log: never a range that ends before it starts.
  expect(days(shown(dates('2026-01-01', '2026-02-01'), TODAY, start))).toEqual(['2026-02-01', '2026-02-01']);
});

describe('the arrows', () => {
  const step = (at: RangeAt, by: -1 | 1, today = TODAY, start = START) =>
    stepRange(shown(at, today, start), by, today, start);

  test('from one still running, to the whole one before it, and back', () => {
    expect(step(named('week'), -1)).toEqual(named('week', '2026-11-30'));
    expect(step(named('month'), -1)).toEqual(named('month', '2026-11-01'));
    expect(step(named('3m'), -1)).toEqual(named('3m', '2026-07-01'));
    expect(step(named('6m'), -1)).toEqual(named('6m', '2026-01-01'));
    expect(step(named('year'), -1)).toEqual(named('year', '2025-01-01'));
    // The one today is in has no first day of its own: it moves on with today.
    expect(step(named('month', '2026-11-01'), 1)).toEqual(named('month'));
    expect(step(named('3m', '2026-07-01'), 1)).toEqual(named('3m'));
  });

  test('off for all time, after today, and where the log hasn’t started', () => {
    for (const by of [-1, 1] as const) expect(step(named('all'), by)).toBeNull();
    for (const range of RANGES) expect(step(named(range), 1)).toBeNull();
    expect(step(named('month'), -1, TODAY, '2026-12-01')).toBeNull();
    expect(step(named('month'), -1, TODAY, '2026-11-30')).toEqual(named('month', '2026-11-01'));
  });

  test('two dates move by their own length, up to where there are days', () => {
    expect(step(dates('2026-11-10', '2026-11-19'), -1)).toEqual(dates('2026-10-31', '2026-11-09'));
    expect(step(dates('2026-11-10', '2026-11-19'), 1)).toEqual(dates('2026-11-20', '2026-11-29'));
    // Ten days from 4 December would end after today: the last ten days there are.
    expect(step(dates('2026-11-24', '2026-12-03'), 1)).toEqual(dates('2026-11-29', TODAY));
    expect(step(dates('2025-03-18', '2025-03-27'), -1)).toEqual(dates(START, '2025-03-23'));
    expect(step(dates('2026-11-10', TODAY), 1)).toBeNull();
  });

  test('walked back and forth from any day, no day is ever left out or shown twice', () => {
    for (const today of ['2026-03-31', '2026-02-28', '2024-02-29', '2026-01-01', TODAY]) {
      for (const range of RANGES) {
        if (range === 'all') continue;
        let r = shown(named(range), today);
        const walked = [r];
        for (let next; (next = stepRange(r, -1, today, START)); walked.push(r)) r = shown(next, today);
        for (const [i, later] of walked.slice(0, -1).entries()) expect(addDays(walked[i + 1]!.to, 1)).toBe(later.from);
        expect(walked.at(-1)!.from <= START || today < START).toBe(true);
        const [first] = walked;
        for (let next; (next = stepRange(r, 1, today, START));) r = shown(next, today);
        expect(r).toEqual(first);
      }
    }
  });
});

test('its days in a few words, in both languages', () => {
  const label = (at: RangeAt) => rangeLabel(shown(at), TODAY);
  expect(label(named('week'))).toBe('This week');
  expect(label(named('week', '2026-11-30'))).toBe('Last week');
  expect(label(named('week', '2026-11-23'))).toBe('23 – 29 Nov 2026');
  expect(label(named('month'))).toBe('December 2026');
  expect(label(named('3m'))).toBe('Oct – Dec 2026');
  expect(label(named('3m', '2025-12-01'))).toBe('Dec 2025 – Feb 2026');
  expect(label(named('year'))).toBe('2026');
  expect(label(named('all'))).toBe('14 Mar 2025 – 8 Dec 2026');
  expect(label(dates('2026-11-05', '2026-11-05'))).toBe('5 Nov 2026');
  setLanguage('es');
  expect(label(named('month'))).toBe('Diciembre de 2026');
  expect(label(named('3m'))).toMatch(/^Oct.*dic.*2026$/);
});

test('each one is compared with the one before it: as many days while it runs, all of it once it is over', () => {
  const prev = (at: RangeAt, today = TODAY) => previousRange(shown(at, today), today);
  expect(prev(named('week'))).toEqual({ from: '2026-11-30', to: '2026-12-01', label: 'the same days last week' });
  expect(prev(named('week', '2026-11-30'))).toEqual({
    from: '2026-11-23',
    to: '2026-11-29',
    label: 'the week before',
  });
  // This month on its 31st: last month is shorter, so all of it.
  expect(prev(named('month'), '2026-03-31')).toEqual({
    from: '2026-02-01',
    to: '2026-02-28',
    label: 'the same days last month',
  });
  expect(prev(named('month', '2026-11-01'))).toEqual({
    from: '2026-10-01',
    to: '2026-10-31',
    label: 'the month before',
  });
  expect(prev(named('3m'))).toEqual({
    from: '2026-07-01',
    to: '2026-09-07',
    label: 'the same days of the 3 months before',
  });
  expect(prev(named('year'))).toMatchObject({ from: '2025-01-01', label: 'the same days last year' });
  expect(prev(dates('2026-12-01', '2026-12-05'))).toEqual({
    from: '2026-11-26',
    to: '2026-11-30',
    label: 'the 5 days before',
  });
});

test('there is nothing to compare with for all time, or before the log started', () => {
  expect(previousRange(shown(named('all')), TODAY)).toBeNull();
  expect(previousRange(shown(named('week')), TODAY, '2026-12-01')).toBeNull();
  // The year before began before the log did: some of its days would only read as nothing.
  expect(previousRange(shown(named('year')), TODAY, START)).toBeNull();
});

test('from a ring: the days around the open one that each goal the creator makes is read in', () => {
  seedStore();
  const goals = everyGoal('2026-01-01').map((g) => goalOn(g.def, TODAY)!);
  const found = new Map<string, Set<string>>();
  for (const goal of goals) {
    const by = goal.direction === 'none' ? 'none' : goal.every_days !== null ? 'every N days' : judgedOver(goal);
    const now = rangeAround(goal, TODAY, TODAY);
    const past = shown(rangeAround(goal, '2025-02-12', TODAY), TODAY, '2024-01-01'); // a Wednesday
    // Never less than what the goal is judged over, on the day that was open.
    if (goal.direction !== 'none') {
      const { start, end } = periodOf('2025-02-12', judgedOver(goal));
      expect([past.from <= start, past.to >= end]).toEqual([true, true]);
    }
    expect(now.at).toBe(''); // the one still running
    found.set(by, (found.get(by) ?? new Set()).add([now.range, past.from, past.to].join(' ')));
  }
  expect(Object.fromEntries([...found].map(([by, said]) => [by, [...said]]))).toEqual({
    day: ['week 2025-02-10 2025-02-16'],
    week: ['week 2025-02-10 2025-02-16'],
    month: ['month 2025-02-01 2025-02-28'],
    year: ['year 2025-01-01 2025-12-31'],
    'every N days': ['month 2025-02-01 2025-02-28'],
    none: ['month 2025-02-01 2025-02-28'],
  });
});

test('from a small drawing, with no goal: the month; and a month of Months at a glance, by any of its days', () => {
  expect(rangeAround(null, '2026-12-01', TODAY)).toEqual(named('month'));
  expect(rangeAround(null, '2026-11-30', TODAY)).toEqual(named('month', '2026-11-01'));
  for (const day of listDays('2026-02-01', '2026-02-28'))
    expect(monthRange(day, TODAY)).toEqual(named('month', '2026-02-01'));
  expect(monthRange('2026-12-01', TODAY)).toEqual(named('month'));
});
