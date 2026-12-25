// What the main chart draws: how its days are grouped, what its line goes through, which weeks are on it, the months
// of a goal by month, a value kept from another day, and two metrics.
import { beforeEach, describe, expect, test } from 'vitest';
import { shownOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { defOf, seedMetrics, seedStore } from '../testing/fixtures';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { addDays, listDays } from '../util';
import { statsLog } from './fixtures';
import { chartGran, granOffered, hasValues, mainSeries, seriesOf } from './series';

const TODAY = '2026-12-08'; // a Tuesday
const shown = (key: string): Shown => shownOf(defOf(key), TODAY)!;
const of = (m: TestMetric): Shown => shownOf(m.def, TODAY)!;

beforeEach(() => {
  fakeToday(TODAY);
  seedStore(statsLog());
});

describe('by day, week or month', () => {
  test('a range starts with its days up to three months, its weeks up to a year, its months beyond', () => {
    expect(chartGran(null, '2026-12-07', TODAY)).toBe('day');
    expect(chartGran(null, '2026-10-01', '2026-12-31')).toBe('day'); // the longest three months
    expect(chartGran(null, '2026-07-01', TODAY)).toBe('week');
    expect(chartGran(null, '2024-01-01', '2024-12-31')).toBe('week'); // a leap year
    expect(chartGran(null, '2025-01-01', TODAY)).toBe('month');
  });

  test('a grouping picked stays while the range can show it', () => {
    expect(chartGran('month', '2026-11-20', TODAY)).toBe('month');
    expect(chartGran('month', '2026-12-01', TODAY)).toBe('day'); // one month alone
    expect(chartGran('week', '2026-12-07', TODAY)).toBe('day'); // one week alone
    expect(chartGran('week', '2026-12-05', TODAY)).toBe('week');
    expect(granOffered('day', '2020-01-01', TODAY, false)).toBe(true);
  });

  test('on a phone single days go up to six months, never a year', () => {
    expect(granOffered('day', '2026-07-01', '2026-12-31', true)).toBe(true);
    expect(granOffered('day', '2026-01-01', TODAY, true)).toBe(false);
    expect(chartGran('day', '2026-01-01', TODAY, true)).toBe('week');
  });
});

/** A metric with a goal and a value a day, from a Monday. */
function daily(
  from: string,
  values: (number | null)[],
  goal: Parameters<TestMetric['goal']>[1] = {},
  m = new TestMetric(),
) {
  const v = m.version(from, { unit: 'h' });
  if (Object.keys(goal ?? {}).length) m.goal(from, goal);
  const log = values.flatMap((x, i) => (x === null ? [] : [loggedOn(addDays(from, i), [m, typed(v, x)])]));
  return { m, log };
}

describe('the line of an average', () => {
  test('under ten days it is the days themselves; from ten on, their 7-day average, with the days behind it', () => {
    const { m, log } = daily(
      '2026-11-02',
      listDays('2026-11-02', TODAY).map((_, i) => 6 + (i % 3)),
    );
    seedMetrics([m], log);
    const week = seriesOf(of(m), '2026-11-30', '2026-12-06', 'day', '2026-11-02');
    expect(week.average).toBeNull();
    expect(week.line).toEqual(week.values.map((v) => v.v));
    const month = seriesOf(of(m), '2026-12-01', TODAY, 'day', '2026-11-02');
    expect(month.average).toBeNull(); // 8 days
    const long = seriesOf(of(m), '2026-11-15', TODAY, 'day', '2026-11-02');
    expect(long.line).toEqual(long.average);
    // The first day's average already has the six days before the range in it.
    const seven = listDays('2026-11-09', '2026-11-15').map((d) => 6 + ((listDays('2026-11-02', d).length - 1) % 3));
    expect(long.line[0]).toBeCloseTo(seven.reduce((a, b) => a + b) / 7);
  });

  test('by week, each week that is over has its own point; the one still running, and a first one cut short, none', () => {
    const from = '2026-11-11'; // a Wednesday
    const { m, log } = daily(
      from,
      listDays(from, TODAY).map(() => 7),
    );
    seedMetrics([m], log);
    const x = seriesOf(of(m), '2026-11-01', TODAY, 'week', from);
    expect(x.buckets.map((b) => b.key)).toEqual(['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07']);
    expect(x.whole).toEqual([false, true, true, true, false]);
    expect(x.line).toEqual([null, 7, 7, 7, null]);
    expect(x.values.every((v) => v.v === 7)).toBe(true); // still read, and in the table
  });

  test('a week the range cuts is still a whole week', () => {
    const { m, log } = daily(
      '2026-11-02',
      listDays('2026-11-02', TODAY).map((_, i) => (i % 7 < 2 ? 10 : 5)),
    );
    seedMetrics([m], log);
    // From a Thursday: its Monday and Tuesday count in that week as in any other.
    const x = seriesOf(of(m), '2026-11-19', '2026-12-04', 'week', '2026-11-02');
    expect(x.buckets.map((b) => b.days.length)).toEqual([7, 7, 7]);
    expect(new Set(x.line).size).toBe(1);
  });

  test('a value kept from another day goes on as dots to where the range ends, and is on no line', () => {
    const m = new TestMetric({ name: 'Weight', summary: 'average' });
    const v = m.version('2026-11-02', { unit: 'kg', when_blank: 'last' });
    seedMetrics([m], [loggedOn('2026-11-30', [m, typed(v, 72)]), loggedOn('2026-12-04', [m, typed(v, 73)])]);
    const x = seriesOf(of(m), '2026-11-30', TODAY, 'day', '2026-11-02');
    expect(x.kept).toEqual({ from: 4, to: 8, v: 73 });
    expect(x.line).toEqual([72, null, null, null, 73, null, null, null, null]);
  });
});

test('the goal is a line to read against only where the line is what it judges', () => {
  const values = listDays('2026-10-01', TODAY).map(() => 7);
  const cases: [Parameters<TestMetric['goal']>[1], string, boolean][] = [
    [{ target: 8 }, 'day', true],
    [{ measure: 'average', period: 'week', target: 8 }, 'week', true],
    [{ measure: 'average', period: 'month', target: 8 }, 'day', false],
    [{ measure: 'average', period: 'month', target: 8 }, 'month', true],
    [{ measure: 'average', period: 'year', target: 8 }, 'month', false],
  ];
  for (const [goal, gran, zoned] of cases) {
    const { m, log } = daily('2026-10-01', values, goal);
    seedMetrics([m], log);
    expect(seriesOf(of(m), '2026-10-01', TODAY, gran as 'day', '2026-10-01').zoned).toBe(zoned);
  }
  seedStore(statsLog());
  expect(seriesOf(shown('happy'), '2026-11-02', TODAY, 'day', '2026-11-01').zoned).toBe(false); // no goal
});

test('a goal by month: each month has its own average and result over the chart, the running one so far', () => {
  const values = listDays('2026-10-01', TODAY).map((d) => (d < '2026-11-01' ? 4 : 9));
  const { m, log } = daily('2026-10-01', values, { measure: 'average', period: 'month', target: 6 });
  seedMetrics([m], log);
  const x = seriesOf(of(m), '2026-10-01', TODAY, 'day', '2026-10-01');
  expect(x.months.map((b) => [b.month, b.v, b.status, b.open])).toEqual([
    ['2026-10', 4, 'low', false],
    ['2026-11', 9, 'ok', false],
    ['2026-12', 9, 'neutral', true],
  ]);
  expect(x.months.map((b) => [b.start, b.end])).toEqual([
    [0, 31],
    [31, 61],
    [61, 69],
  ]);
  // By week the months end inside a week.
  const byWeek = seriesOf(of(m), '2026-10-01', TODAY, 'week', '2026-10-01');
  expect(byWeek.months[0]!.end).toBeCloseTo(listDays('2026-09-28', '2026-10-31').length / 7);
  expect(byWeek.months[0]!.end).toBe(byWeek.months[1]!.start);
  seedStore(statsLog());
  expect(seriesOf(shown('sleep'), '2026-11-02', TODAY, 'day', '2026-11-01').months).toEqual([]);
});

describe('the chart', () => {
  test('starts on the metric’s first day, and there is none before it', () => {
    const chart = mainSeries('2026-10-01', TODAY, [shown('sleep')], null)!;
    expect(chart.start).toBe('2026-11-01');
    expect(chart.gran).toBe('day'); // by its own 38 days, not by the range's
    expect(mainSeries('2026-10-01', TODAY, [shown('screen')], null)?.list.some(hasValues)).toBeFalsy();
    expect(mainSeries('2026-10-01', '2026-10-31', [shown('sleep')], null)).toBeNull();
  });

  test('things done on days are a calendar by day, a line by week, and averages always a line', () => {
    const calendar = (key: string, gran: 'day' | 'week') =>
      mainSeries('2026-11-02', TODAY, [shown(key)], gran)!.calendar;
    expect(['gym', 'coffee', 'anger', 'sleep', 'happy'].map((k) => calendar(k, 'day'))).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(calendar('gym', 'week')).toBe(false);
  });

  test('beside another metric, a yes or no by day is its last 7 days, never single days as a line', () => {
    const chart = mainSeries('2026-11-09', TODAY, [shown('sleep'), shown('gym')], null)!;
    expect(chart.calendar).toBe(false);
    const [sleep, gym] = chart.list;
    expect(sleep!.buckets.map((b) => b.key)).toEqual(gym!.buckets.map((b) => b.key));
    // Mondays and Thursdays: two days in any seven, from the first day on.
    expect(gym!.line.slice(0, 20)).toEqual(Array(20).fill(2));
  });
});
