// One metric over a range, as the Stats cards say it: defaults count and a kept last value doesn't, a rating by
// percentage on today's range, an average kept apart on each side of a unit of another size, and a goal judged in its
// own periods close up, and by its total over a month or longer (ADR 0022; the rule itself: metrics/total.test.ts).
import { beforeEach, expect, test } from 'vitest';
import {
  bucketsOf,
  changesIn,
  goalSummary,
  measuredBefore,
  shownOf,
  statOf,
  statusIcon,
  statusWord,
  type Shown,
} from './stats';
import { readDay } from './stats/read';
import { seriesOf } from './stats/series';
import { monthLabel, monthRow, monthsOf } from './stats/months';
import { fakeToday } from './testing/clock';
import { seedMetrics } from './testing/fixtures';
import { TestMetric, loggedOn, typed } from './testing/metric';
import { addDays, listDays } from './util';

const START = '2026-11-01';
const shown = (m: TestMetric, day: string): Shown => shownOf(m.def, day)!;

/** A yes/no logged every day from `from` to `to`: yes on the days listed, no on the others. */
function yesOn(m: TestMetric, from: string, to: string, yes: string[]) {
  const v = m.versions[0]!;
  return listDays(from, to).map((d) => loggedOn(d, [m, typed(v, yes.includes(d) ? 1 : 0)]));
}

/** A yes/no with "on at most 1 day a week": a takeaway, say. */
function atMostOneDay() {
  const m = new TestMetric({ name: 'Takeaway', better: 'lower' });
  m.version(START, { type: 'bool' });
  m.goal(START, {
    measure: 'day',
    direction: 'at_least',
    target: 1,
    days_count: 1,
    days_limit: 'at_most',
    period: 'week',
  });
  return m;
}

beforeEach(() => fakeToday('2026-12-20')); // a Sunday

// ------------------------------------------------------------ how the goal did (correction A)

test('"at most 1 day a week" over 3 days with that one allowed day: the week is met, not scaled to 3 days', () => {
  const m = atMostOneDay();
  seedMetrics([m], yesOn(m, '2026-11-30', '2026-12-06', ['2026-12-02']));
  const goal = goalSummary(shown(m, '2026-12-03'), '2026-12-01', '2026-12-03')!;
  expect(goal.text).toBe('Goal met in 1 of 1 week');
  expect(goal.status).toBe('ok');
  expect(goal.open).toBe(false);
  expect(goal.period).toMatchObject({ start: '2026-11-30', end: '2026-12-06', verdict: 'met' });
});

test('a 10-day range over two weeks, each with its 1 allowed day: both weeks met', () => {
  const m = atMostOneDay();
  seedMetrics([m], yesOn(m, '2026-11-30', '2026-12-13', ['2026-12-02', '2026-12-09']));
  const goal = goalSummary(shown(m, '2026-12-10'), '2026-12-01', '2026-12-10')!;
  expect(goal.text).toBe('Goal met in 2 of 2 weeks');
  expect(goal.status).toBe('ok');
  expect(goal.period).toBeNull();
  // Two weeks met, of the one of them that the word "met" takes.
  expect(goal.reached).toMatchObject({ value: 2, asked: 1, limit: false, from: 0 });
});

test('a week still open shows its progress against the whole goal, and "missed" only once it is certain', () => {
  fakeToday('2026-12-09'); // a Wednesday
  const gym = new TestMetric({ name: 'Gym' });
  gym.version(START, { type: 'bool' });
  gym.goal(START, {
    measure: 'day',
    direction: 'at_least',
    target: 1,
    days_count: 3,
    days_limit: 'at_least',
    ideal: 5,
    period: 'week',
  });
  const takeaway = atMostOneDay();
  seedMetrics(
    [gym, takeaway],
    [
      loggedOn('2026-12-07', [gym, typed(gym.versions[0]!, 1)], [takeaway, typed(takeaway.versions[0]!, 1)]),
      loggedOn('2026-12-08', [gym, typed(gym.versions[0]!, 0)], [takeaway, typed(takeaway.versions[0]!, 1)]),
    ],
  );
  const open = goalSummary(shown(gym, '2026-12-09'), '2026-12-07', '2026-12-09')!;
  expect(open.text).toBe('1 of 3 days so far');
  expect([open.status, open.open]).toEqual(['neutral', true]);
  expect(open.period).toMatchObject({ start: '2026-12-07', end: '2026-12-13', value: 1 });
  // Two takeaways by Tuesday: this week can no longer meet "at most 1 day".
  const missed = goalSummary(shown(takeaway, '2026-12-09'), '2026-12-07', '2026-12-09')!;
  expect(missed.text).toBe('2 days so far, at most 1 day');
  expect([missed.status, missed.open]).toEqual(['missed', false]);
});

test('"3 days a week": met and missed weeks, and the streak counted in weeks', () => {
  fakeToday('2026-12-14'); // a Monday: its week is still open
  const gym = new TestMetric({ name: 'Gym' });
  gym.version(START, { type: 'bool' });
  gym.goal(START, {
    measure: 'day',
    direction: 'at_least',
    target: 1,
    days_count: 3,
    days_limit: 'at_least',
    period: 'week',
  });
  const mwf = (monday: string) => [monday, addDays(monday, 2), addDays(monday, 4)];
  const yes = [
    ...['2026-11-02', '2026-11-09', '2026-11-16'].flatMap(mwf),
    '2026-11-23', // only once that week
    ...['2026-11-30', '2026-12-07'].flatMap(mwf),
  ];
  seedMetrics([gym], yesOn(gym, '2026-11-02', '2026-12-13', yes));
  const stat = statOf(shown(gym, '2026-12-13'), '2026-11-02', '2026-12-13');
  expect(stat.main).toBe('16 of 42 days');
  expect(stat.sub).toBe('Best streak 3 weeks · current 2');
  // Six weeks: 16 days of the 18 asked for, so it is just below, though most of its weeks were met.
  expect(stat.goal?.text).toBe('16 of 18 days · goal met in 5 of 6 weeks');
  expect([stat.status, stat.goal?.side]).toEqual(['low', 'below']);
});

// ------------------------------------------------------------ a goal whose unit changed

/** "At least 1 a day" from 1 Oct, then "at least 20 a week" from 1 Dec (Tuesday): 2 pages a day, then 4. */
function pagesThenWeekly() {
  const m = new TestMetric({ name: 'Pages', summary: 'total' });
  const v = m.version('2026-10-01', { unit: 'pages' });
  m.goal('2026-10-01', { target: 1 });
  m.goal('2026-12-01', { measure: 'total', period: 'week', target: 20 });
  seedMetrics(
    [m],
    listDays('2026-10-01', '2026-12-21').map((d) => loggedOn(d, [m, typed(v, d < '2026-12-01' ? 2 : 4)])),
  );
  return m;
}

test('a goal whose unit changed counts in its new unit only: on 22 Dec, 3 weeks since 1 Dec, not 64 weeks', () => {
  fakeToday('2026-12-22');
  const m = pagesThenWeekly();
  expect(goalSummary(shown(m, '2026-12-22'), '2026-10-01', '2026-12-22')?.text).toBe(
    '86 of 60 pages so far · goal met in 3 of 3 weeks',
  );
  // A range that ends before the change counts in days, and leaves out the week that ends under the new goal.
  expect(goalSummary(shown(m, '2026-11-30'), '2026-10-01', '2026-11-30')?.text).toBe(
    'Average 2 pages over 61 days · goal met on 61 of 61 days',
  );
});

test('Months at a glance and the month in numbers count each month in the unit of its own goal', () => {
  fakeToday('2026-12-22');
  const m = pagesThenWeekly();
  const [november, december] = monthRow(m.def, 2026, monthsOf(2026))!.cells.slice(10);
  expect(november!.status).toBe('ok');
  expect(november!.says).toContain('Average 2 pages over 30 days · goal met on 30 of 30 days');
  expect(monthLabel(december!).goal!.how).toBe('84 of 60 pages so far in 3 whole weeks');
  // The Timeline's month numbers are statOf over the month.
  expect(statOf(shown(m, '2026-11-30'), '2026-11-01', '2026-11-30').goal?.text).toBe(
    'Average 2 pages over 30 days · goal met on 30 of 30 days',
  );
});

test('a streak starts again when the unit changes: "every day", then "3 days a week"', () => {
  fakeToday('2026-12-22');
  const gym = new TestMetric({ name: 'Gym' });
  gym.version('2026-10-01', { type: 'bool' });
  gym.goal('2026-10-01', { target: 1 });
  gym.goal('2026-12-01', { target: 1, days_count: 3, days_limit: 'at_least', period: 'week' });
  const mwf = (monday: string) => [monday, addDays(monday, 2), addDays(monday, 4)];
  const yes = [
    ...listDays('2026-10-01', '2026-11-30'),
    ...['2026-12-02', '2026-12-04'], // with Monday 30 Nov, 3 days that week
    ...['2026-12-07', '2026-12-14'].flatMap(mwf),
    '2026-12-21', // this week, still open
  ];
  seedMetrics([gym], yesOn(gym, '2026-10-01', '2026-12-21', yes));
  // 61 days in a row, then the weeks of 30 Nov, 7 Dec and 14 Dec: the weeks alone make the streak.
  const stat = statOf(shown(gym, '2026-12-22'), '2026-10-01', '2026-12-22');
  expect(stat.sub).toBe('Best streak 3 weeks · current 3');
  expect(stat.goal?.text).toBe('10 of 9 days so far · goal met in 3 of 3 weeks');
});

// ------------------------------------------------------------ what counts

test('a default counts once its day is over; a kept last value is only shown', () => {
  const coffee = new TestMetric({ name: 'Coffee', summary: 'total' });
  const v = coffee.version(START, { type: 'number', unit: 'cups', when_blank: 'default', empty_value: 0 });
  seedMetrics([coffee], [loggedOn('2026-12-01', [coffee, typed(v, 3)])]);
  const stat = statOf(shown(coffee, '2026-12-07'), '2026-12-01', '2026-12-07');
  expect([stat.value, stat.counted]).toEqual([3, 7]);
  expect(stat.sub).toBe('0.43 cups per day on average');
});

test('a rating across a new range is averaged by percentage and shown on the range in force', () => {
  const energy = new TestMetric({ name: 'Energy' });
  const v1 = energy.version(START, { type: 'scale', min: 0, max: 5, step: 0.5 });
  const v2 = energy.version('2026-12-01', { type: 'scale', min: 0, max: 10 });
  seedMetrics(
    [energy],
    [
      loggedOn('2026-11-29', [energy, typed(v1, 2.5)]), // 50%
      loggedOn('2026-11-30', [energy, typed(v1, 5)]), // 100%
      loggedOn('2026-12-01', [energy, typed(v2, 5)]),
      loggedOn('2026-12-02', [energy, typed(v2, 10)]),
    ],
  );
  const s = shown(energy, '2026-12-02');
  expect(statOf(s, '2026-11-29', '2026-12-02')).toMatchObject({ main: '7.5 / 10', counted: 4 });
  expect(changesIn(s, '2026-11-29', '2026-12-02')).toEqual([
    { day: '2026-12-01', otherWay: false, label: '0–10 from here' },
  ]);
  expect(measuredBefore(s, '2026-11-29', '2026-12-02')).toBeNull(); // a new range still compares
  const series = seriesOf(s, '2026-11-29', '2026-12-02', 'day', '2026-11-29');
  expect(series.line).toEqual([5, 10, 5, 10]);
  expect(series.changes.map((c) => c.i)).toEqual([2]);
});

test('an average is kept apart on each side of a unit of another size; the chart leaves the other side out', () => {
  const water = new TestMetric({ name: 'Water', summary: 'average' });
  const litres = water.version(START, { type: 'number', unit: 'L' });
  const ml = water.version('2026-12-01', { type: 'number', unit: 'ml' });
  seedMetrics(
    [water],
    [
      loggedOn('2026-11-29', [water, typed(litres, 2)]),
      loggedOn('2026-11-30', [water, typed(litres, 3)]),
      loggedOn('2026-12-01', [water, typed(ml, 2500)]),
      loggedOn('2026-12-02', [water, typed(ml, 1500)]),
    ],
  );
  const now = shown(water, '2026-12-02');
  expect(statOf(now, '2026-11-29', '2026-12-02')).toMatchObject({ main: '2,000 ml', counted: 2 });
  expect(statOf(shown(water, '2026-11-30'), '2026-11-29', '2026-11-30')).toMatchObject({ main: '2.5 L', counted: 2 });
  expect(changesIn(now, '2026-11-29', '2026-12-02')).toEqual([
    { day: '2026-12-01', otherWay: true, label: 'measured another way before' },
  ]);
  expect(measuredBefore(now, '2026-11-29', '2026-12-02')).toEqual({ from: '2026-11-29', to: '2026-11-30' });
  const series = seriesOf(now, '2026-11-29', '2026-12-02', 'day', '2026-11-29');
  expect(series.line).toEqual([null, null, 2500, 1500]);
  expect(readDay(now, '2026-11-29').value.text).toBe('Measured another way');
});

test('a goal that is missed says which way: a limit passed was never "not reached"', () => {
  expect(
    (['below', 'over', 'slip', 'outside', 'off'] as const).map((side) => statusWord('missed', false, side)),
  ).toEqual(['Not reached', 'Past the limit', 'Goal not met', 'Goal not met', 'Goal not met']);
  expect(statusIcon('missed', false, 'below')).toBe('minus');
  // Going on, or met: the side says nothing.
  expect(statusWord('missed', true, 'over')).toBe(statusWord('missed', true, 'below'));
  expect(statusWord('ok', false, 'over')).toBe('Goal met');
  expect(statusIcon('ok', false, 'over')).toBe('circle-check');
});

test('a limit that was passed has its own sign, never an arrow down, however far past it', () => {
  for (const status of ['low', 'far', 'missed'] as const) {
    expect(statusIcon(status, false, 'over'), status).toBe('circle-exclamation-point');
    expect(statusIcon(status, false, 'below'), status).not.toBe('circle-exclamation-point');
    expect(statusWord(status, false, 'over').toLowerCase(), status).toContain('past the limit');
    // While its period is still running it is in progress, whichever way it goes.
    expect(statusIcon(status, true, 'over'), status).toBe('hourglass');
  }
});

test('a slip has the sign of a limit passed, "stay between" a dash, and an arrow down is only for what is missing', () => {
  const signs = (['low', 'missed'] as const).map((status) =>
    (['below', 'over', 'slip', 'outside', 'off'] as const).map((side) => statusIcon(status, false, side)),
  );
  const past = 'circle-exclamation-point';
  expect(signs).toEqual([
    ['arrow-down', past, past, 'minus', 'arrow-down'],
    ['minus', past, past, 'minus', 'minus'],
  ]);
  // Met is met, whatever was asked.
  for (const side of ['slip', 'outside'] as const) expect(statusIcon('ok', false, side)).toBe('circle-check');
});

test('a range is split into its weeks or months once, whichever card asks, and each of its days is in one of them', () => {
  const weeks = bucketsOf('2026-01-01', '2026-12-31', 'week');
  expect(bucketsOf('2026-01-01', '2026-12-31', 'week')).toBe(weeks);
  expect(weeks.map((b) => b.key).slice(0, 2)).toEqual(['2025-12-29', '2026-01-05']);
  expect(weeks[0]!.days).toEqual(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04']);
  const months = bucketsOf('2026-01-01', '2026-12-31', 'month');
  expect(months.map((b) => b.days.length)).toEqual([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
  for (const list of [weeks, months]) expect(list.flatMap((b) => b.days)).toEqual(listDays('2026-01-01', '2026-12-31'));
});
