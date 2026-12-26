// A yes or no whose days with nothing logged stay blank (ADR 0023), followed through every part that reads it: such a
// day is no "no" anywhere. It leaves the averages, the weekdays and the links, neither adds to a streak nor breaks it,
// is no day without a slip, and isn't one to fill in. The same days on one that counts them as "no" stand beside it.
import { beforeEach, expect, test } from 'vitest';
import { DEFS, judgedOf, readingsIn } from '../data';
import { daysCsv } from '../backup/csv';
import { columnsOf } from '../correlations/pairs';
import { countOf } from '../log/folds';
import { cardOf, howAnswered } from '../log/model';
import { missingDays } from '../missing/days';
import { streaksOf, yesDays } from '../metrics/streaks';
import type { MetricGoalRow, WhenBlank } from '../model/types';
import { metricRows, rangeOf } from '../records/rows';
import { goalSummary, shownOf, statOf } from '../stats';
import { fakeToday } from '../testing/clock';
import { seedMetrics } from '../testing/fixtures';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { addDays, listDays } from '../util';
import { calendarOf } from './calendar';
import { monthRow, monthsOf } from './months';
import { weekdays } from './weekdays';

const TODAY = '2026-12-22'; // a Tuesday
const START = '2026-12-07'; // a Monday, two weeks before
/** Mon yes, Tue yes, Wed nothing, Thu yes, Fri no, Sat and Sun nothing; then Mon yes and nothing until today. */
const DAYS: readonly (number | null)[] = [1, 1, null, 1, 0, null, null, 1];

/** The same days on a yes or no with this rule, and another metric logged every day, so none has nothing at all. */
function given(when_blank: WhenBlank, goal: Partial<MetricGoalRow> | null = null, name = 'Walk') {
  const m = new TestMetric({ name, better: goal?.direction === 'none' ? 'lower' : 'higher' });
  const v = m.version(START, { type: 'bool', when_blank });
  if (goal) m.goal(START, goal);
  const other = new TestMetric({ name: 'Sleep' });
  const o = other.version(START, { type: 'number' });
  const log = listDays(START, addDays(TODAY, -1)).map((day, i) => {
    const n = DAYS[i] ?? null;
    return loggedOn(
      day,
      [other, typed(o, 7 + (i % 3))],
      ...(n === null ? [] : [[m, typed(v, n)] as [TestMetric, ReturnType<typeof typed>]]),
    );
  });
  seedMetrics([m, other], log);
  return m.def;
}
const YES = { direction: 'at_least', target: 1 } as const;
const records = (def: Parameters<typeof metricRows>[0]) =>
  Object.fromEntries(metricRows(def, rangeOf('all', START, TODAY)).map((r) => [r.label, r.value]));

beforeEach(() => fakeToday(TODAY));

test('the days: blank, with no value; a "no" is only the one that was logged', () => {
  const kinds = (rule: WhenBlank) => readingsIn(given(rule), START, addDays(START, 7)).map((r) => [r.kind, r.value]);
  expect(kinds('blank').map(([k]) => k)).toEqual([
    'logged',
    'logged',
    'blank',
    'logged',
    'logged',
    'blank',
    'blank',
    'logged', // prettier-ignore
  ]);
  expect(kinds('blank')[2]).toEqual(['blank', null]);
  expect(kinds('default')[2]).toEqual(['default', 0]);
});

test('a streak goes over them, with a goal a day and without one; it counts only the days with an answer', () => {
  for (const goal of [null, YES]) {
    const streaks = (rule: WhenBlank) => {
      const def = given(rule, goal);
      return streaksOf(goal ? judgedOf(def).results : yesDays(def, readingsIn(def, START, TODAY), TODAY));
    };
    expect(streaks('blank').best?.count).toBe(3); // Monday, Tuesday and Thursday
    expect(streaks('blank').current?.count).toBe(1); // the second Monday, the days after it blank
    expect(streaks('default').best?.count).toBe(2);
    expect(streaks('default').current).toBeNull();
  }
});

test('a week still asks for its days: blank ones are not done', () => {
  const week = { ...YES, days_count: 3, days_limit: 'at_least', period: 'week' } as const;
  const verdicts = (rule: WhenBlank) => judgedOf(given(rule, week)).results.map((r) => r.verdict);
  expect(verdicts('blank').slice(0, 2)).toEqual(['met', 'missed']);
  expect(verdicts('blank')).toEqual(verdicts('default'));
});

test('"none at all": a forgotten day is no day without it, and no slip', () => {
  const none = { direction: 'none', target: null } as const;
  const blank = judgedOf(given('blank', none)).slips!;
  expect(blank.slips).toEqual(judgedOf(given('default', none)).slips!.slips);
  expect(blank.streaks.reduce((n, s) => n + s.count, 0)).toBeLessThan(
    judgedOf(given('default', none)).slips!.streaks.reduce((n, s) => n + s.count, 0),
  );
  expect(blank.current).toBeNull(); // the last answer was a slip that broke it, and nothing since says "without"
});

test('Stats counts them neither for nor against: the days done, the goal, the weekdays, the month and the links', () => {
  const s = (rule: WhenBlank) => shownOf(given(rule, YES), TODAY)!;
  const to = addDays(TODAY, -1);
  expect(statOf(s('blank'), START, to)).toMatchObject({ value: 4, counted: 5 });
  expect(statOf(s('default'), START, to)).toMatchObject({ value: 4, counted: 15 });
  expect(goalSummary(s('blank'), START, to)!.text).toMatch(/4 of 5/);

  given('blank');
  const [walk] = weekdays(START, to).rows;
  expect(walk!.days.map((d) => [d.hits, d.n])).toEqual([[2, 2], [1, 1], [0, 0], [1, 1], [0, 1], [0, 0], [0, 0]]); // prettier-ignore
  const month = monthRow(DEFS!.metrics[0]!, 2026, monthsOf(2026))!.cells[11]!;
  expect(month.n).toBe(4 / 5);
  expect(columnsOf(listDays(START, addDays(START, 6))).of(shownOf(DEFS!.metrics[0]!, TODAY)!)).toEqual([
    1,
    1,
    null,
    1,
    0,
    null,
    null, // prettier-ignore
  ]);
});

test('the calendar: a "no" is the small dot, a day with nothing logged is empty', () => {
  const dots = (rule: WhenBlank) =>
    calendarOf(shownOf(given(rule), TODAY)!, START, addDays(START, 6), addDays(START, 6)).weeks![0]!.days.map(
      (d) => d?.dot,
    );
  expect(dots('blank')).toEqual(['full', 'full', 'none', 'full', 'tiny', 'none', 'none']);
  expect(dots('default')).toEqual(['full', 'full', 'tiny', 'full', 'tiny', 'tiny', 'tiny']);
});

test('the records: the most days in a row go over them', () => {
  const [blank, counted] = [records(given('blank')), records(given('default'))];
  const most = Object.keys(blank).find((label) => /in a row/i.test(label))!;
  expect([blank[most], counted[most]]).toEqual(['now 1 · best 3', 'now 0 · best 2']);
});

test('on the Log it asks for a yes or a no, and holds its category open; it is never one to fill in', () => {
  const on = (rule: WhenBlank) => cardOf(given(rule), addDays(TODAY, -1))!;
  expect(howAnswered(on('blank'))).toBe('words');
  expect(howAnswered(on('default'))).toBe('tick');
  expect(countOf([on('blank')], {})).toEqual({ done: 0, total: 1 });
  given('blank');
  expect(missingDays()).toEqual([]);
});

test('the spreadsheet leaves the cell empty', () => {
  const def = given('blank');
  const m = loggedOn(START);
  expect(daysCsv({ ...DEFS!, metrics: [def], deleted: [] }, [m]).split('\r\n')[1]).toMatch(/^2026-12-07,,/);
});
