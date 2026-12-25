// A metric's records, as the back of its card says them, from its readings and its goal as the store keeps them:
// defaults count, a rating is read on today's range, only days measured as today count, streaks run in the goal's own
// period, and "none at all" has its own streak. Then which of them a small card shows, what a first one still needs,
// the range a choice covers, and the days fully logged.
import { beforeEach, expect, test } from 'vitest';
import { dataStartDay, setSkipped } from '../data';
import type { MetricDef } from '../metrics/defs';
import type { MetricGoalRow } from '../model/types';
import { fakeToday } from '../testing/clock';
import { seedMetrics } from '../testing/fixtures';
import { TestMetric, loggedOn, taps, typed, picked } from '../testing/metric';
import { addDays, listDays } from '../util';
import {
  backRows,
  completeOn,
  fullDaysIn,
  loggingRow,
  loggingRows,
  metricRows,
  rangeOf,
  spanText,
  weekNeeds,
  yearsLogged,
  type RecordRow,
} from './rows';

const TODAY = '2026-12-07'; // a Monday, not logged yet
const START = '2026-11-02'; // a Monday, five weeks before
const day = (i: number) => addDays(START, i);
/** All time, from where the data starts. */
const allTime = () => rangeOf('all', dataStartDay(), TODAY);
/** A metric's rows by their label. */
const rowsOf = (def: MetricDef): Record<string, RecordRow> =>
  Object.fromEntries(metricRows(def, allTime()).map((r) => [r.label, r]));

/** "Done on `count` days of each week", ideal `ideal`. */
const daysAWeek = (count: number, ideal: number | null = null): Partial<MetricGoalRow> => ({
  measure: 'day',
  direction: 'at_least',
  target: 1,
  days_count: count,
  days_limit: 'at_least',
  ideal,
  period: 'week',
});
const ZERO: { when_blank: 'default'; empty_value: number } = { when_blank: 'default', empty_value: 0 };

beforeEach(() => fakeToday(TODAY));

test('a yes/no with "3 days a week" counts its streak in weeks, and the weeks at the ideal', () => {
  const gym = new TestMetric({ name: 'Gym', better: 'higher' });
  const v = gym.version(START, { type: 'bool', ...ZERO });
  gym.goal(START, daysAWeek(3, 5));
  // Week 1: 5 days (the ideal); week 2: 3; week 3: 1 (missed); weeks 4 and 5: 3 each; this week still open.
  const yes = [0, 1, 2, 4, 5, 7, 8, 9, 14, 21, 22, 23, 28, 29, 30];
  seedMetrics(
    [gym],
    yes.map((i) => loggedOn(day(i), [gym, typed(v, 1)])),
  );
  const by = rowsOf(gym.def);
  expect(by['Weeks in a row at the goal']).toEqual({
    label: 'Weeks in a row at the goal',
    value: 'now 2 · best 2',
    when: 'best: ' + spanText(day(21), day(34)) + ' · reached 2 times',
    first: 'streak',
  });
  expect(by['Weeks at the ideal']?.value).toBe('1 week');
  expect(by['Weeks at the ideal']?.when).toBe('out of 5 weeks');
  // Days not logged are a No (the default) once over: they end a run of days.
  expect(by['Days in a row']?.value).toBe('now 0 · best 3');
  expect(by['Most in a week']?.value).toBe('5 days');
  expect(by['Most in a week']?.when).toBe(spanText(day(0), day(6)));
});

test('a run of days leaves a paused day out, even with a No logged on it (step 5.11a)', () => {
  const gym = new TestMetric({ name: 'Gym', better: 'higher' });
  const v = gym.version(START, { type: 'bool', ...ZERO });
  gym.pause(day(3), day(3));
  // Yes on days 0 to 6 but day 3, paused, which has a No; the days after are a No (the default).
  seedMetrics(
    [gym],
    [0, 1, 2, 3, 4, 5, 6].map((i) => loggedOn(day(i), [gym, typed(v, i === 3 ? 0 : 1)])),
  );
  expect(rowsOf(gym.def)['Days in a row']?.value).toBe('now 0 · best 6');
});

test('a goal whose unit changed: its streak counts the new unit only, and a past year counts in that year’s', () => {
  const gym = new TestMetric({ name: 'Gym', better: 'higher' });
  const v = gym.version('2025-12-01', { type: 'bool', ...ZERO });
  gym.goal('2025-12-01', { target: 1 }); // every day
  gym.goal('2026-11-23', daysAWeek(3)); // from a Monday
  // Every day in December 2025 and from 1 to 22 Nov 2026, then Monday, Wednesday and Friday for two weeks.
  const yes = [...listDays('2025-12-01', '2025-12-31'), ...listDays('2026-11-01', '2026-11-22')];
  yes.push('2026-11-23', '2026-11-25', '2026-11-27', '2026-11-30', '2026-12-02', '2026-12-04');
  seedMetrics(
    [gym],
    yes.map((d) => loggedOn(d, [gym, typed(v, 1)])),
  );
  expect(rowsOf(gym.def)['Weeks in a row at the goal']?.value).toBe('now 2 · best 2');
  const year = Object.fromEntries(metricRows(gym.def, rangeOf('2025', dataStartDay(), TODAY)).map((r) => [r.label, r]));
  expect(year['Days in a row at the goal']?.value).toBe('31 days');
  expect(year['Weeks in a row at the goal']).toBeUndefined();
});

test('a +1 total counts its default 0 on days with no taps, judged by its daily goal', () => {
  const coffee = new TestMetric({ name: 'Coffee', better: 'lower', summary: 'total' });
  const v = coffee.version('2026-11-30', { type: 'number', input: 'increment', increment: 1, step: 1, ...ZERO });
  coffee.goal('2026-11-30', { measure: 'day', direction: 'at_most', target: 2, period: 'day' });
  seedMetrics(
    [coffee],
    [
      loggedOn('2026-11-30', [coffee, taps(v, 1, 1, 1)]),
      loggedOn('2026-12-01', [coffee, taps(v, 1)]),
      loggedOn('2026-12-03', [coffee, taps(v, 1, 1)]),
    ],
  );
  const by = rowsOf(coffee.def);
  // 1 to 6 December: 1, 0, 2, 0, 0, 0 cups, every one within 2.
  expect(by['Days in a row at the goal']?.value).toBe('now 6 · best 6');
  expect(by['Days in a row at the goal']?.when).toBe('best: ' + spanText('2026-12-01', '2026-12-06'));
  expect(by['Worst day']?.value).toBe('3'); // less is better: the highest day is the worst
  expect(by['Most in a week']?.value).toBe('6');
});

test('a rating whose range changed is read on today’s range: 2.5 of 0–5 and 5 of 0–10 are the same day', () => {
  const energy = new TestMetric({ name: 'Energy', better: 'higher' });
  const v1 = energy.version(START, { type: 'scale', min: 0, max: 5, step: 0.5 });
  const v2 = energy.version(day(14), { type: 'scale', min: 0, max: 10, step: 1 });
  seedMetrics(
    [energy],
    [
      loggedOn(day(0), [energy, typed(v1, 2.5)]),
      loggedOn(day(1), [energy, typed(v1, 3)]),
      loggedOn(day(2), [energy, typed(v1, 4.5)]),
      loggedOn(day(14), [energy, typed(v2, 4)]),
      loggedOn(day(15), [energy, typed(v2, 6)]),
      loggedOn(day(16), [energy, typed(v2, 5)]),
    ],
  );
  const by = rowsOf(energy.def);
  expect(by['Best day']?.value).toBe('9'); // 4.5 of 5
  expect(by['Worst day']?.value).toBe('4');
  expect(by['Most frequent']).toMatchObject({ value: '5 and 6', when: 'on 2 days each' });
});

test('after a unit of another size, only the days measured as today count', () => {
  const sleep = new TestMetric({ name: 'Sleep' });
  const hours = sleep.version(START, { type: 'number', unit: 'h' });
  const minutes = sleep.version(day(18), { type: 'number', unit: 'min' });
  seedMetrics([sleep], [loggedOn(day(1), [sleep, typed(hours, 8)]), loggedOn(day(19), [sleep, typed(minutes, 420)])]);
  const by = rowsOf(sleep.def);
  expect(by['Highest day']?.value).toBe('420 min');
  expect(by['Lowest day']?.value).toBe('420 min');
});

test('levels without a goal: days in a row without, the last time, and the days at each level in use', () => {
  const anger = new TestMetric({ name: 'Anger', better: 'lower' });
  const v = anger.version(START, { type: 'level', when_blank: 'default' });
  const [, low, , high] = ['None', 'Low', 'Moderate', 'High'].map((n) => anger.level(n));
  seedMetrics(
    [anger],
    [
      loggedOn(day(1), [anger, picked(v, low!)]),
      loggedOn(day(2), [anger, picked(v, high!)]),
      loggedOn(day(8), [anger, picked(v, low!)]),
    ],
  );
  const by = rowsOf(anger.def);
  expect(by['Days in a row without']?.value).toBe('now 26 · best 26');
  expect(by['Most in a week']?.value).toBe('2 days');
  expect(by['Last time']).toEqual({ label: 'Last time', value: 'Tue, 10 Nov 2026', when: 'Low', named: true });
  expect(by['Days by level']).toMatchObject({ value: '32 none · 2 low · 0 moderate · 1 high', when: 'of 35 days' });
});

test('"none at all": its own streak, the last slip, and the slips that broke it', () => {
  const sugar = new TestMetric({ name: 'Sugary drinks', better: 'lower' });
  const v = sugar.version(START, { type: 'bool', ...ZERO });
  sugar.goal(START, { direction: 'none', strict: 0 });
  // The second slip within 7 days breaks the streak; one more, 29 days later, doesn't.
  seedMetrics(
    [sugar],
    ['2026-11-03', '2026-11-06', '2026-12-05'].map((d) => loggedOn(d, [sugar, typed(v, 1)])),
  );
  const by = rowsOf(sugar.def);
  expect(by['Streak']).toEqual({
    label: 'Streak',
    value: 'now 30 · best 30',
    when: 'best: ' + spanText('2026-11-07', '2026-12-06'),
    first: 'streak',
  });
  expect(by['Last slip']).toMatchObject({ value: 'Sat, 5 Dec 2026', when: '2 days ago' });
  expect(by['Slips']).toMatchObject({ value: '3', when: '1 broke the streak' });
});

test('best and worst follow which way is better; without one, highest and lowest', () => {
  const values = [6, 7, 7, 8, 5, 7, 6.5];
  const happy = new TestMetric({ name: 'Happy', better: 'neither' });
  const hv = happy.version(START, { type: 'scale', min: 1, max: 10, step: 0.25 });
  const screen = new TestMetric({ name: 'Screen', better: 'lower', summary: 'average' });
  const sv = screen.version(START, { type: 'number', unit: 'h', time_format: 'hm' });
  screen.goal(START, { measure: 'average', direction: 'at_most', target: 4, period: 'week' });
  seedMetrics(
    [happy, screen],
    values.map((n, i) => loggedOn(day(i), [happy, typed(hv, n)], [screen, typed(sv, n / 2)])),
  );
  const labels = metricRows(happy.def, allTime()).map((r) => r.label);
  expect(labels).toEqual(expect.arrayContaining(['Highest day', 'Lowest day']));
  expect(labels.some((l) => /best|worst/i.test(l))).toBe(false);
  const by = rowsOf(screen.def);
  expect(by['Best day']?.value).toBe('2 h 30 min'); // the lowest
  expect(by['Weeks in a row at the goal']).toBeDefined();
});

test('a metric has rows only from its first day, and none in a range with nothing logged', () => {
  const sleep = new TestMetric({ name: 'Sleep' });
  const v = sleep.version('2025-06-01', { type: 'number', unit: 'h', required: 1 });
  const gym = new TestMetric({ name: 'Gym' });
  gym.version('2026-01-01', { type: 'bool', ...ZERO });
  seedMetrics([sleep, gym], [loggedOn('2025-08-10', [sleep, typed(v, 7)])]);
  expect(metricRows(sleep.def, rangeOf('2025', dataStartDay(), TODAY)).length).toBeGreaterThan(0);
  expect(metricRows(gym.def, rangeOf('2025', dataStartDay(), TODAY))).toEqual([]); // before its first day
  expect(metricRows(gym.def, allTime())).toEqual([]); // only defaults: nothing logged
  expect(metricRows(sleep.def, rangeOf('all', null, TODAY))).toEqual([]);
});

// ------------------------------------------------------------ the tab's own pieces

/** Sleep required from 1 June 2025; the gym, optional, from 2026; two days in 2025 and three this month. */
function seedTab() {
  const sleep = new TestMetric({ name: 'Sleep' });
  const sv = sleep.version('2025-06-01', { type: 'number', unit: 'h', required: 1 });
  const gym = new TestMetric({ name: 'Gym' });
  const gv = gym.version('2026-01-01', { type: 'bool', required: 1 });
  const full = (d: string) => loggedOn(d, [sleep, typed(sv, 7)], [gym, typed(gv, 1)]);
  seedMetrics(
    [sleep, gym],
    [
      loggedOn('2025-08-10', [sleep, typed(sv, 7)]),
      loggedOn('2025-08-11', [sleep, typed(sv, 6)]),
      loggedOn('2026-12-01', [sleep, typed(sv, 7)]),
      full('2026-12-04'),
      full('2026-12-05'),
      full('2026-12-06'),
    ],
  );
  return { sleep, gym };
}

test('the years with anything logged, oldest first', () => {
  seedTab();
  expect(yearsLogged()).toEqual(['2025', '2026']);
});

test('a day is fully logged when saved with no required value unanswered; a skip is an answer', () => {
  const { gym } = seedTab();
  expect(completeOn('2026-12-03')).toBeUndefined(); // not saved
  expect(completeOn('2025-08-10')).toBe(true); // the gym not tracked yet
  expect(completeOn('2026-12-01')).toBe(false); // the gym unanswered
  setSkipped([{ day: '2026-12-01', metric: gym.metric.id }]);
  expect(completeOn('2026-12-01')).toBe(true);
});

test('all time runs from where the data starts to today; a past year is the whole year; this year ends today', () => {
  seedTab();
  expect(dataStartDay()).toBe('2025-06-01'); // the first version's day: there is no start date setting
  expect(allTime()).toEqual({ from: '2025-06-01', to: TODAY, now: true });
  expect(rangeOf('2025', dataStartDay(), TODAY)).toEqual({ from: '2025-01-01', to: '2025-12-31', now: false });
  expect(rangeOf('2026', dataStartDay(), TODAY)).toEqual({ from: '2026-01-01', to: TODAY, now: true });
  expect(rangeOf('all', null, TODAY).from).toBeUndefined();
});

test('the logging streak: now and best up to today, the best alone in a past year', () => {
  seedTab();
  expect(loggingRow(allTime())).toEqual({
    label: 'Fully logged days in a row',
    value: 'now 3 · best 3',
    when: 'best: ' + spanText('2026-12-04', '2026-12-06'),
  });
  expect(loggingRow(rangeOf('2025', dataStartDay(), TODAY))).toEqual({
    label: 'Fully logged days in a row',
    value: '2 days',
    when: spanText('2025-08-10', '2025-08-11'),
  });
});

test('no logging row without data, nor without a full day', () => {
  seedMetrics([]);
  expect(dataStartDay()).toBeNull();
  expect(loggingRow(allTime())).toBeNull();
  seedTab();
  expect(loggingRow(rangeOf('2024', dataStartDay(), TODAY))).toBeNull();
});

test('the Logging card: all time, then each year once there are two, the newest first', () => {
  seedTab();
  expect(loggingRows(dataStartDay(), TODAY).map((r) => [r.label, r.value])).toEqual([
    ['Fully logged days in a row', 'now 3 · best 3'],
    ['Best in 2026', 'now 3 · best 3'],
    ['Best in 2025', '2 days'],
  ]);
  const m = new TestMetric({ name: 'Sleep' });
  const v = m.version(START, { type: 'number' });
  seedMetrics([m], [loggedOn(day(0), [m, typed(v, 7)])]);
  expect(loggingRows(dataStartDay(), TODAY)).toHaveLength(1); // one year alone would say the same twice
  seedMetrics([]);
  expect(loggingRows(dataStartDay(), TODAY)).toEqual([]);
});

test('the days of a range fully logged: today is one of them only once it is', () => {
  seedTab();
  expect(fullDaysIn('2026-12-01', TODAY)).toEqual({
    full: 3,
    of: 6,
    days: [false, undefined, undefined, true, true, true, undefined],
  });
  expect(fullDaysIn('2026-12-01', '2026-12-06')).toMatchObject({ full: 3, of: 6 });
});

test('a small card has its best day, its worst and its streak first, then the others in their order', () => {
  const row = (label: string, value: string, first?: RecordRow['first']): RecordRow => ({
    label,
    value,
    when: '',
    ...(first && { first }),
  });
  const rows = [
    row('Weeks in a row', 'now 2', 'streak'),
    row('Weeks at the ideal', '1 week'),
    row('Best day', '9 h', 'high'),
    row('Worst day', '5 h', 'low'),
    row('Best week', '8 h'),
  ];
  const labels = (list: readonly RecordRow[], n: number) => backRows(list, n).map((r) => r.label);
  expect(labels(rows, 3)).toEqual(['Best day', 'Worst day', 'Weeks in a row']);
  expect(labels(rows, 2)).toEqual(['Best day', 'Worst day']);
  expect(labels(rows, 5)).toEqual(['Best day', 'Worst day', 'Weeks in a row', 'Weeks at the ideal', 'Best week']);
  // With one day logged, the worst is as good as the best: it gives its place to the next.
  const same = rows.map((r) => (r.first === 'low' ? { ...r, value: '9 h' } : r));
  expect(labels(same, 3)).toEqual(['Best day', 'Weeks in a row', 'Weeks at the ideal']);
  expect(backRows([], 3)).toEqual([]);
});

test('every record there is can be reached: the small card is a part of the open one', () => {
  const { sleep, gym } = seedTab();
  for (const def of [sleep.def, gym.def]) {
    const all = metricRows(def, allTime());
    expect(all.length).toBeGreaterThan(0);
    for (const r of backRows(all, 3)) expect(all).toContain(r);
  }
});

test('what a best week still needs, until there is one: only for what has an average, and never more than a week', () => {
  const needs = (days: number[], over: Partial<ConstructorParameters<typeof TestMetric>[0]> = {}, today = TODAY) => {
    fakeToday(today);
    const m = new TestMetric({ name: 'Sleep', ...over });
    const v = m.version(START, { type: 'number' });
    seedMetrics(
      [m],
      days.map((i) => loggedOn(day(i), [m, typed(v, 7)])),
    );
    return weekNeeds(m.def);
  };
  expect(needs([])).toBeNull(); // the day it needs first is said on its own
  expect(needs([35])).toBe(4); // Monday logged, and today is Monday: 4 more of this week's
  expect(needs([28, 29])).toBe(5); // nothing yet this week, which has room for all five
  expect(needs([35], {}, '2026-12-12')).toBe(5); // on Saturday this week can't get there: a whole next one
  expect(needs([28, 29, 30, 31, 32])).toBeNull(); // there is a best week
  expect(needs([35], { summary: 'total' })).toBeNull(); // it adds up: its weeks count from the first day
});

test('dates read naturally', () => {
  expect(spanText('2026-11-03', '2026-11-03')).toBe('3 Nov 2026');
  expect(spanText('2026-11-03', '2026-11-09')).toBe('3–9 Nov 2026');
  expect(spanText('2026-10-28', '2026-11-03')).toBe('28 Oct – 3 Nov 2026');
  expect(spanText('2026-12-28', '2027-01-03')).toBe('28 Dec 2026 – 3 Jan 2027');
});
