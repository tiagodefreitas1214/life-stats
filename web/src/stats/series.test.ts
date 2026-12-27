// What the main chart draws: how its days are grouped, what its line goes through, which weeks are on it, the months
// of a goal by month, a value kept from another day, and two metrics.
import { beforeEach, describe, expect, test } from 'vitest';
import { shownOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { defOf, seedMetrics, seedStore } from '../testing/fixtures';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import type { Day } from '../model/types';
import { addDays, listDays } from '../util';
import type { CardRoom } from './cards';
import { between, statsLog } from './fixtures';
import { shownRange, type NamedRange } from './range';
import { acrossOf, chartGran, granOffered, hasValues, mainSeries, seriesOf, type LineSeries } from './series';

const TODAY = '2026-12-08'; // a Tuesday
const shown = (key: string): Shown => shownOf(defOf(key), TODAY)!;
const of = (m: TestMetric): Shown => shownOf(m.def, TODAY)!;

beforeEach(() => {
  fakeToday(TODAY);
  seedStore(statsLog());
});

describe('by day, week or month', () => {
  const over = (from: Day, to: Day, room: CardRoom = 'wide', alone: Shown | null = null) => ({
    range: between(from, to),
    alone,
    room,
  });

  test('a range starts with its days up to three months, its weeks up to a year, its months beyond', () => {
    expect(chartGran(null, over('2026-12-07', TODAY))).toBe('day');
    expect(chartGran(null, over('2026-10-01', '2026-12-31'))).toBe('day'); // the longest three months
    expect(chartGran(null, over('2026-07-01', TODAY))).toBe('week');
    expect(chartGran(null, over('2024-01-01', '2024-12-31'))).toBe('week'); // a leap year
    expect(chartGran(null, over('2025-01-01', TODAY))).toBe('month');
  });

  test('a grouping picked stays while the range can show it', () => {
    expect(chartGran('month', over('2026-11-20', TODAY))).toBe('month');
    expect(chartGran('month', over('2026-12-01', TODAY))).toBe('day'); // one month alone
    expect(chartGran('week', over('2026-12-07', TODAY))).toBe('day'); // one week alone
    expect(chartGran('week', over('2026-12-05', TODAY))).toBe('week');
    expect(granOffered('day', over('2020-01-01', TODAY))).toBe(true);
  });

  test('on a phone single days go up to six months, never a year', () => {
    expect(granOffered('day', over('2026-07-01', '2026-12-31', 'phone'))).toBe(true);
    expect(granOffered('day', over('2026-01-01', TODAY, 'phone'))).toBe(false);
    expect(chartGran('day', over('2026-01-01', TODAY, 'phone'))).toBe('week');
  });

  test('an amount starts by the design’s table; a year is by month from its first day on', () => {
    const start = (range: NamedRange, from = '2025-01-01', room: CardRoom = 'wide') =>
      chartGran(null, {
        range: shownRange({ range, at: '', from: '', to: '' }, TODAY, from)!,
        alone: shown('coffee'),
        room,
      });
    const ranges: NamedRange[] = ['week', 'month', '3m', '6m', 'year', 'all'];
    expect(ranges.map((r) => start(r))).toEqual(['day', 'day', 'week', 'week', 'month', 'month']);
    expect(start('year', '2026-12-01')).toBe('month'); // eight days of it
    expect(start('all', '2026-11-20')).toBe('day'); // a log's first weeks
  });

  test('a year of a yes or no and of levels is its days, on a phone too, and of an average its weeks', () => {
    const start = (key: string, range: NamedRange, log: Day, first: Day, room: CardRoom = 'wide') => {
      const chart = { range: shownRange({ range, at: '', from: '', to: '' }, TODAY, log)!, alone: shown(key), room };
      return [chartGran(null, chart, first), granOffered('day', chart)];
    };
    for (const range of ['year', 'all'] as const) {
      expect(start('gym', range, '2026-01-10', '2026-01-10')).toEqual(['day', true]);
      expect(start('anger', range, '2026-01-10', '2026-12-01', 'phone')).toEqual(['day', true]);
      expect(start('sleep', range, '2026-01-10', '2026-01-10')).toEqual(['week', true]);
      expect(start('sleep', range, '2026-01-10', '2026-10-24', 'phone')).toEqual(['week', false]); // 46 days
      expect(start('sleep', range, '2026-01-10', '2026-10-25')).toEqual(['day', true]); // 45: its first weeks
    }
    // Over several years, and over dates picked by hand, it follows their length.
    expect(start('gym', 'all', '2025-01-10', '2025-01-10')).toEqual(['month', true]);
    expect(chartGran(null, over('2026-01-01', TODAY, 'phone', shown('gym')))).toBe('week');
    expect(granOffered('day', over('2026-01-01', TODAY, 'phone', shown('gym')))).toBe(true);
    expect(granOffered('day', over('2025-01-01', TODAY, 'phone', shown('gym')))).toBe(false);
  });

  test('no grouping is offered that would make a capsule narrower than 3 px, and the next one takes its place', () => {
    const chart = (from: Day, room: CardRoom, key = 'coffee') => over(from, TODAY, room, shown(key));
    const offered = (from: Day, room: CardRoom, key?: string) =>
      (['day', 'week', 'month'] as const).filter((g) => granOffered(g, chart(from, room, key)));
    expect(offered('2026-10-01', 'wide')).toEqual(['day', 'week', 'month']);
    expect(offered('2026-10-01', 'phone')).toEqual(['week', 'month']); // 69 days
    expect(offered('2026-01-01', 'wide')).toEqual(['week', 'month']);
    expect(offered('2020-01-01', 'phone')).toEqual([]);
    expect(chartGran(null, chart('2020-01-01', 'phone'))).toBe('year');
    expect(chartGran('month', chart('2020-01-01', 'phone'))).toBe('year');
    // A yes or no has its calendar by day whatever the width, and capsules by week and by month.
    expect(offered('2026-08-01', 'phone', 'gym')).toEqual(['day', 'week', 'month']);
    expect(offered('2020-01-01', 'wide', 'gym')).toEqual(['day', 'month']);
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
    const chart = mainSeries(between('2026-10-01', TODAY), [shown('sleep')], null)!;
    expect(chart.start).toBe('2026-11-01');
    expect(chart.gran).toBe('day'); // by its own 38 days, not by the range's
    const none = mainSeries(between('2026-10-01', TODAY), [shown('screen')], null);
    expect(none && hasValues(none)).toBeFalsy();
    expect(mainSeries(between('2026-10-01', '2026-10-31'), [shown('sleep')], null)).toBeNull();
  });

  test('an amount is in capsules, a yes or no and levels a calendar by day, and an average always a line', () => {
    const kinds = (gran: 'day' | 'week') =>
      ['gym', 'coffee', 'anger', 'sleep', 'happy'].map(
        (key) => mainSeries(between('2026-11-02', TODAY), [shown(key)], gran)!.kind,
      );
    expect(kinds('day')).toEqual(['calendar', 'amounts', 'calendar', 'line', 'line']);
    expect(kinds('week')).toEqual(['amounts', 'amounts', 'amounts', 'line', 'line']);
  });

  test('six months and all time start with the metric; a year keeps its whole frame, and a log all in one with it', () => {
    const first = (range: NamedRange, log = '2025-01-01') => {
      const main = mainSeries(shownRange({ range, at: '', from: '', to: '' }, TODAY, log)!, [shown('coffee')], null);
      return main?.kind === 'amounts' ? main.amounts!.capsules[0]!.first : null;
    };
    expect(first('all')).toBe('2026-11-01'); // its first day, in a log that is older
    expect(first('6m')).toBe('2026-10-26'); // the week of that day
    expect(first('year')).toBe('2026-01-01');
    expect(first('all', '2026-03-01')).toBe('2026-01-01');
  });

  describe('the places across a line', () => {
    const across = (name: NamedRange, first: Day, gran: 'day' | 'week' | 'month' | null, log = '2025-01-01') => {
      const { m, log: days } = daily(
        first,
        listDays(first, TODAY).map(() => 7),
      );
      seedMetrics([m], days);
      const range = shownRange({ range: name, at: '', from: '', to: '' }, TODAY, log)!;
      const main = mainSeries(range, [of(m)], gran) as LineSeries;
      return { ...acrossOf(main, range), gran: main.gran, places: main.list[0]!.buckets };
    };

    test('a year is January to December by any grouping, each month in its own part of it', () => {
      const [day, week, month] = (['day', 'week', 'month'] as const).map((g) => across('year', '2026-04-20', g));
      expect([day!.lead, day!.slots]).toEqual([109, 365]);
      // 1 January 2026 is a Thursday, so its week is the first, and 31 December the 53rd.
      expect([week!.lead, week!.slots]).toEqual([16, 53]);
      expect([month!.lead, month!.slots]).toEqual([3, 12]);
      expect(month!.months!.slice(2, 4)).toEqual([
        { month: '2026-03', start: -1, end: 0 },
        { month: '2026-04', start: 0, end: 1 },
      ]);
      for (const a of [day!, week!, month!]) {
        expect(a.months).toHaveLength(12);
        a.months!.slice(1).forEach((m, i) => expect(m.start).toBeCloseTo(a.months![i]!.end));
        expect(a.months![0]!.start + a.lead).toBeCloseTo(a === week ? 3 / 7 : 0);
        expect(a.months![11]!.end + a.lead).toBeLessThanOrEqual(a.slots);
        expect(a.lead + a.places.length).toBeLessThanOrEqual(a.slots);
      }
      expect(across('all', '2026-04-20', 'week', '2026-04-20')).toEqual(
        across('year', '2026-04-20', 'week', '2026-04-20'),
      );
    });

    test('a metric’s first weeks fill the chart, and so does any other range', () => {
      const young = across('year', '2026-11-20', null);
      expect(young).toMatchObject({ gran: 'day', lead: 0, slots: 19, months: null });
      expect(across('6m', '2026-08-01', null)).toMatchObject({ gran: 'week', lead: 0, months: null });
      expect(across('month', '2026-11-01', null).slots).toBe(31); // with its days to come
    });
  });

  test('beside another metric, a yes or no by day is its last 7 days, never single days as a line', () => {
    const chart = mainSeries(between('2026-11-09', TODAY), [shown('sleep'), shown('gym')], null) as LineSeries;
    expect(chart.kind).toBe('line');
    const [sleep, gym] = chart.list;
    expect(sleep!.buckets.map((b) => b.key)).toEqual(gym!.buckets.map((b) => b.key));
    // Mondays and Thursdays: two days in any seven, from the first day on.
    expect(gym!.line.slice(0, 20)).toEqual(Array(20).fill(2));
  });
});
