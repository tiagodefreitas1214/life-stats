// The Stats cards' pieces and By weekday, on the Stats test log.
import { beforeEach, describe, expect, test } from 'vitest';
import { bucketsOf, shownOf, statOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { ANGER_FACES, defOf, seedMetrics, seedStore, wordlessLevels } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { fmt1, listDays } from '../util';
import { daysChange, deltaOf, sparkOf, splitMain, type CardRoom } from './cards';
import { statsLog } from './fixtures';
import { previousRange, shownRange, type RangeChoice } from './range';
import { barsOf, gridCells, weekdays } from './weekdays';

const TODAY = '2026-12-08'; // a Tuesday
const shown = (key: string): Shown => shownOf(defOf(key), TODAY)!;

const rangeOf = (range: RangeChoice, from = '', to = '') =>
  shownRange({ range, at: '', from, to }, TODAY, '2026-10-01')!;
const THIS_WEEK = rangeOf('week');

beforeEach(() => {
  fakeToday(TODAY);
  seedStore(statsLog());
});

test('a card’s figure, its change against the period before, and its small trend', () => {
  expect(splitMain(shown('gym'), '12 of 31 days')).toEqual(['12', 'of 31 days']);
  expect(splitMain(shown('screen'), '3 h 45 min')).toEqual(['3 h 45 min', '']);
  const sleep = shown('sleep');
  const s = statOf(sleep, '2026-12-07', TODAY);
  expect(deltaOf(sleep, s, previousRange(THIS_WEEK, TODAY))).toEqual({
    text: '+0.5 h',
    icon: 'trending-up',
    against: ' vs the same days last week',
  });
  expect(deltaOf(sleep, s, null)).toBeNull();
  // A yes or no is dots in every range (dots.test.ts); levels are circles, and columns from 6 months on (columns.test.ts).
  for (const range of ['week', 'month', '3m', '6m', 'year', 'all'] as const) {
    expect(sparkOf(shown('gym'), rangeOf(range))?.kind).toBe('dots');
    const byDay = ['week', 'month', '3m'].includes(range);
    expect(sparkOf(shown('anger'), rangeOf(range))?.kind).toBe(byDay ? 'dots' : 'columns');
  }
  expect(sparkOf(shown('happy'), rangeOf('3m'))?.kind).toBe('line');
  expect(sparkOf(shown('coffee'), rangeOf('3m'))?.kind).toBe('amounts');
  expect(sparkOf(shown('screen'), rangeOf('custom', '2026-11-02', '2026-12-07'))).toBeNull();
});

test('a line breaks where nothing was logged, unless the metric keeps its last value', () => {
  const spark = (when_blank: 'blank' | 'last') => {
    const m = new TestMetric({ name: 'Weight', summary: 'average' });
    const v = m.version('2026-12-01', { type: 'number', when_blank });
    seedMetrics([m], [loggedOn('2026-12-01', [m, typed(v, 70)]), loggedOn('2026-12-05', [m, typed(v, 72)])]);
    return sparkOf(shownOf(m.def, TODAY)!, rangeOf('custom', '2026-12-01', '2026-12-05'));
  };
  expect(spark('blank')).toMatchObject({ kind: 'line', values: [70, null, null, null, 72], joined: false });
  expect(spark('last')).toMatchObject({ kind: 'line', values: [70, null, null, null, 72], joined: true });
});

describe('a year of an average', () => {
  const made = (value: (i: number) => number, version: Parameters<TestMetric['version']>[1] = {}) => {
    const m = new TestMetric({ name: 'Mood', summary: 'average' });
    const v = m.version('2025-01-01', { type: 'number', ...version });
    const days = listDays('2025-01-01', TODAY).filter((d) => !d.startsWith('2025-07'));
    seedMetrics([m], days.map((d, i) => loggedOn(d, [m, typed(v, value(i))]))); // prettier-ignore
    return shownOf(m.def, TODAY)!;
  };
  const range = (at = '', name: RangeChoice = 'year', start = '2025-01-01') =>
    shownRange({ range: name, at, from: '', to: '' }, TODAY, start)!;
  const line = (s: Shown, r = range('2025-01-01'), room: CardRoom = 'wide') => {
    const spark = sparkOf(s, r, room);
    return spark?.kind === 'line' ? spark : null;
  };

  test('a line a week, whatever the length, with its lowest and highest day, and each month in a twelfth', () => {
    const s = made((i) => (i % 7) + 1);
    const spark = line(s)!;
    const { at, spread, letters } = spark.year!;
    expect(spark.gran).toBe('week');
    expect(at).toHaveLength(spark.values.length);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect([at[0]! > 0, at.at(-1)! < 1]).toEqual([true, true]);
    spark.places.forEach(({ days }, i) => {
      const month = Number(days[Math.floor(days.length / 2)]!.slice(5, 7)) - 1;
      expect(Math.abs(at[i]! - (month + 0.5) / 12)).toBeLessThan(0.75 / 12); // in its month, or on its edge
      const v = spark.values[i]!;
      if (v !== null) expect([spread[i]!.lo <= v, spread[i]!.hi >= v]).toEqual([true, true]);
    });
    // A week with nothing in July has no band either.
    expect(spark.values.map((v) => v === null)).toEqual(spread.map((r) => r === null));
    expect(spread).toContain(null);
    expect(letters.join('')).toBe('JFMAMJJASOND');
    // Another range has none of it, and all of a log in one year has.
    expect(line(s, range('', '3m'))!.year).toBeNull();
    expect(line(s, range('', 'all', '2026-01-01'))).toEqual(line(s, range('', 'year', '2026-01-01')));
  });

  test('under each month, that month’s average as its own card says it; none for one to come or empty', () => {
    const s = made((i) => 5 + (i % 4));
    const { averages } = line(s)!.year!;
    expect(averages!.long).toBe(false);
    const own = (month: string) => statOf(s, month + '-01', month + '-31').value!;
    expect(averages!.texts[0]).toBe(fmt1(own('2025-01')));
    expect(averages!.texts[11]).toBe(fmt1(own('2025-12')));
    expect(averages!.texts[6]).toBe(''); // July
    fakeToday('2026-10-05');
    const running = line(s, shownRange({ range: 'year', at: '', from: '', to: '' }, '2026-10-05', '2025-01-01')!)!;
    expect(running.year!.averages!.texts.map(Boolean)).toEqual([...Array<boolean>(10).fill(true), false, false]);
  });

  test('they are left out where they have no room: on a phone, and when a number is a long one', () => {
    expect(line(made(() => 7.5), undefined, 'phone')!.year!.averages).toBeNull(); // prettier-ignore
    expect(line(made((i) => 72 + (i % 2)))!.year!.averages!.long).toBe(true); // "72.5"
    expect(line(made(() => 3.75, { time_format: 'hm' }))!.year!.averages).toMatchObject({ long: true });
    expect(line(made(() => 5300))!.year!.averages).toBeNull();
  });
});

test('the change waits for a period the metric was there for, and a figure written whole has a whole change', () => {
  /** A metric that starts on this day, with this value each day. */
  const change = (start: string, value: (i: number) => number) => {
    const m = new TestMetric({ name: 'Steps', summary: 'average' });
    const v = m.version(start, { type: 'number' });
    seedMetrics(
      [m],
      listDays(start, TODAY).map((d, i) => loggedOn(d, [m, typed(v, value(i))])),
    );
    const s = shownOf(m.def, TODAY)!;
    return deltaOf(s, statOf(s, THIS_WEEK.from, TODAY), previousRange(THIS_WEEK, TODAY));
  };
  // Last Monday and Tuesday against this one's: a metric from last Tuesday would be compared with half of them.
  expect(change('2026-12-01', () => 5)).toBeNull();
  expect(change('2026-11-30', () => 5)).toMatchObject({ text: '= no change', icon: null });
  expect(change('2026-11-30', (i) => 6000 + i * 100.37)?.text).toBe('+703');
});

test('the Logging card: its change in days', () => {
  const prev = previousRange(THIS_WEEK, TODAY)!;
  expect([daysChange(1, prev).text, daysChange(-3, prev).text]).toEqual(['+1 day', '−3 days']);
});

test('by weekday: the share of days done, shaded within the row, and the weekday that stands out', () => {
  const gym = weekdays('2026-11-02', '2026-12-07').rows.find((r) => r.s.key === metricId('gym'))!;
  const cells = gridCells(gym, 'average');
  expect(cells.map((c) => c.text)).toEqual(['100%', '0%', '0%', '100%', '0%', '0%', '0%']);
  expect(cells[0]).toMatchObject({ shade: 1, title: 'Gym · Mondays: 100% on average over 6 days' });
  expect(cells[1]?.shade).toBe(0);
  expect(gym.habit).toMatchObject({ i: 0, more: true, sure: 'probable' });
  expect(weekdays(TODAY, TODAY).weeks).toBeLessThan(2);
});

test('the chart’s weeks run Monday to Sunday, and By weekday counts each day under its own', () => {
  const keys = (from: string, to: string) => bucketsOf(from, to, 'week').map((b) => b.key);
  expect(keys('2026-12-05', TODAY)).toEqual(['2026-11-30', '2026-12-07']); // Sat, Sun | Mon, Tue
  const gym = weekdays('2026-11-02', '2026-12-07').rows.find((r) => r.s.key === metricId('gym'))!;
  expect(barsOf(gym, 'chance')[0]?.says).toBe('Mondays: 6 of 6 days, 100%');
});

test('a level named only with an emoji: the card’s count says it as it is', () => {
  seedStore({ ...statsLog(), define: (rows) => wordlessLevels(rows, 'anger', ANGER_FACES) });
  // "2 🙂 · 1 😠 · 0 🤬".
  expect(statOf(shown('anger'), '2026-11-02', '2026-12-07').sub).toMatch(/^\d+ 🙂 · \d+ 😠 · \d+ 🤬$/);
});
