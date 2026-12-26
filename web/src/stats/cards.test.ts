// The Stats cards' pieces and By weekday, on the Stats test log.
import { beforeEach, expect, test } from 'vitest';
import { bucketsOf, shownOf, statOf, type Shown } from '../stats';
import { fakeToday } from '../testing/clock';
import { ANGER_FACES, defOf, seedMetrics, seedStore, wordlessLevels } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { listDays } from '../util';
import { daysChange, deltaOf, sparkOf, splitMain } from './cards';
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
  for (const range of ['week', 'month', '3m', '6m', 'year', '12m', 'all'] as const) {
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
