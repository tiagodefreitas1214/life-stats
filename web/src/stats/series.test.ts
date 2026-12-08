// The Over time chart's data, the Stats cards' pieces, By weekday and the two tables, on the Stats test log.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { setEntries, setSkipped, setWeekStart } from '../data';
import { LOG_CONFIG } from '../log/fixtures';
import { bucketsOf } from '../stats';
import { deltaOf, sparkOf, splitMain } from './cards';
import { loadStatsLog, statsEntries } from './fixtures';
import { previousRange } from './range';
import { blankReason, chartGran, chartSeries, legendItems, overTime, seriesSummary } from './series';
import { loggedCell, monthCell } from './tables';
import { weekdays } from './weekdays';
import { computeStat } from '../stats';
import { valueOf } from '../data';

const metric = (key: string) => LOG_CONFIG.metrics.find((m) => m.key === key)!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 8, 12)); // Tuesday 8 December 2026, noon
  loadStatsLog();
});

afterEach(() => {
  vi.useRealTimers();
  setWeekStart('monday');
});

test('a day without a value says why', () => {
  setEntries([...statsEntries(), { day: '2026-12-08', values: { sleep: null } }]);
  setSkipped([{ day: '2026-11-03', metric: 'happy' }]);
  expect(blankReason(metric('screen'), '2026-11-10')).toBe('Not tracked yet');
  expect(blankReason(metric('happy'), '2026-11-03')).toBe('Skipped on purpose');
  expect(blankReason(metric('sleep'), '2026-12-08')).toBe('Left blank');
  setEntries(statsEntries());
  expect(blankReason(metric('sleep'), '2026-12-08')).toBe('Day not logged');
});

test('the chart groups by the range’s length, or as picked, but never shows yes/no habits day by day', () => {
  expect(chartGran(null, '2026-12-07', '2026-12-08', [metric('sleep')])).toBe('day');
  expect(chartGran(null, '2026-10-01', '2026-12-08', [metric('sleep')])).toBe('week');
  expect(chartGran(null, '2026-01-01', '2026-12-08', [metric('sleep')])).toBe('month');
  expect(chartGran('month', '2026-12-07', '2026-12-08', [metric('sleep')])).toBe('month');
  expect(chartGran('day', '2026-12-07', '2026-12-08', [metric('sleep'), metric('gym')])).toBe('week');
});

test('one week of sleep: the summary, the goal colours and the legend', () => {
  const series = chartSeries(metric('sleep'), bucketsOf('2026-11-30', '2026-12-06', 'day'), 'day');
  expect(series.pts.map((p) => p.v)).toEqual([7, 8, 6, 7, 8, 8, 8]);
  expect(series.pts.map((p) => p.status)).toEqual(['low', 'good', 'low', 'low', 'good', 'good', 'good']);
  expect(series.trend).toBeNull(); // too few days for a 7-day average
  expect(seriesSummary(series, 'day')).toBe(
    'Average 7.43 h over 7 days · highest: Tuesday, 1 December 2026 (8 h) · 4 of 7 days at target 8 or above',
  );
  expect(legendItems([series], 'day')).toEqual([
    { sw: 'f-good', text: '★ Target' },
    { sw: 'f-low', text: '! Below target 8' },
    { sw: 'weekend', text: 'weekend' },
  ]);
});

test('a mood metric over five weeks gets a trend line and marks the timeline’s events', () => {
  const buckets = bucketsOf('2026-11-02', '2026-12-07', 'day');
  const happy = chartSeries(metric('happy'), buckets, 'day');
  expect(happy.trend?.some((v) => v !== null)).toBe(true);
  const moved = happy.pts[18]!; // 20 November
  expect(moved.mark).toBe(true);
  expect(moved.extra).toContain('◆ Moved house');
  expect(chartSeries(metric('sleep'), buckets, 'day').pts.some((p) => p.mark)).toBe(false); // Body: no markers
});

test('a week of yes/no habits tells how many days were logged', () => {
  const gym = chartSeries(metric('gym'), bucketsOf('2026-11-30', '2026-12-06', 'week'), 'week');
  expect(gym.pts[0]?.valueStr).toBe('2 days / week');
  expect(gym.pts[0]?.extra).toEqual(['7 of 7 days logged']);
});

test('the chart starts at the first entry, and is empty when nothing was logged', () => {
  const chart = overTime('2026-10-01', '2026-12-08', [metric('sleep')], null);
  expect(chart?.start).toBe('2026-11-02');
  expect(chart?.gran).toBe('week');
  expect(overTime('2026-10-01', '2026-12-08', [metric('screen')], null)).toBeNull();
});

test('a card’s figure, its change against the period before, and its small trend', () => {
  expect(splitMain(metric('gym'), '12 of 31 days')).toEqual(['12', 'of 31 days']);
  expect(splitMain(metric('screen'), '3 h 45 min')).toEqual(['3 h 45 min', '']);
  const sleep = metric('sleep');
  const s = computeStat(sleep, '2026-12-07', '2026-12-08', valueOf);
  expect(deltaOf(sleep, s, previousRange('week', '2026-12-07', '2026-12-08'))).toEqual({
    text: '▲ +0.5 h',
    against: ' vs same days last week',
  });
  expect(deltaOf(sleep, s, null)).toBeNull();
  expect(sparkOf(metric('gym'), '2026-12-07', '2026-12-08', 'day')).toEqual({
    kind: 'dots',
    points: [
      { v: 1, tip: '7 Dec: done' },
      { v: undefined, tip: '8 Dec: not logged' },
    ],
  });
  expect(sparkOf(metric('anger'), '2026-12-06', '2026-12-07', 'day')?.points).toEqual([
    { v: 0, tip: '6 Dec: None' },
    { v: 1, tip: '7 Dec: Moderate' },
  ]);
  expect(sparkOf(metric('happy'), '2026-11-02', '2026-12-07', 'week')?.kind).toBe('line');
  expect(sparkOf(metric('coffee'), '2026-11-02', '2026-12-07', 'week')?.kind).toBe('cols');
  expect(sparkOf(metric('screen'), '2026-11-02', '2026-12-07', 'week')).toBeNull();
});

test('by weekday: the share of days done, shaded within the row, and the weekday that stands out', () => {
  const w = weekdays('2026-11-02', '2026-12-07')!;
  expect(w.order).toEqual([0, 1, 2, 3, 4, 5, 6]);
  const gym = w.groups.flatMap((g) => g.rows).find((r) => r.m.key === 'gym')!;
  expect(gym.cells.map((c) => c.text)).toEqual(['100%', '0%', '0%', '100%', '0%', '0%', '0%']);
  expect(gym.cells[0]).toMatchObject({ shade: 1, title: 'Gym on Mondays: 100% on average over 6 days' });
  expect(gym.cells[1]?.shade).toBe(0);
  expect(w.notes.find((n) => n.m.key === 'gym')?.text).toBe(
    'has been most common on Mondays so far: 100% against 31% overall (6 Mondays).',
  );
  expect(w.hint).toBe(
    "Darker cells are that metric's higher weekdays; yes/no habits show the share of days done. Click a name to chart it.",
  );
  expect(weekdays('2026-12-08', '2026-12-08')).toBeNull();
});

test('weeks start on the weekStart setting: in the chart’s week bars and the order of By weekday', () => {
  const keys = (from: string, to: string) => bucketsOf(from, to, 'week').map((b) => b.key);
  expect(keys('2026-12-05', '2026-12-08')).toEqual(['2026-11-30', '2026-12-07']); // Sat, Sun | Mon, Tue
  setWeekStart('sunday');
  expect(keys('2026-12-05', '2026-12-08')).toEqual(['2026-11-29', '2026-12-06']); // Sat | Sun, Mon, Tue
  expect(bucketsOf('2026-12-05', '2026-12-08', 'week', 'monday').map((b) => b.key)).toEqual([
    '2026-11-30',
    '2026-12-07',
  ]);
  const w = weekdays('2026-11-02', '2026-12-07')!;
  expect(w.order).toEqual([6, 0, 1, 2, 3, 4, 5]);
  // cells stay by weekday (0 = Monday); only the order they are shown in changes
  const gym = w.groups.flatMap((g) => g.rows).find((r) => r.m.key === 'gym')!;
  expect(gym.cells[0]?.title).toBe('Gym on Mondays: 100% on average over 6 days');
});

test('a month cell: not tracked yet, or the month’s value with its goal status', () => {
  const [nov] = bucketsOf('2026-11-01', '2026-11-30', 'month');
  expect(monthCell(metric('screen'), nov!)).toEqual({
    kind: 'notyet',
    title: 'Screen time was not tracked yet in November 2026',
  });
  expect(monthCell(metric('gym'), nov!)).toEqual({
    kind: 'value',
    status: 'ok',
    text: '✓ 2.2',
    title: 'Gym, November 2026: 2.2 days / week · ✓ Floor · 29 of 30 days logged',
  });
});

test('a day in Everything logged: ✓ for yes, the level’s name, the number; – for no, · for blank', () => {
  expect(loggedCell(metric('gym'), '2026-12-07')).toEqual({ cls: 'yes', text: '✓' });
  expect(loggedCell(metric('gym'), '2026-12-08')).toEqual({ cls: 'none', text: '–' });
  expect(loggedCell(metric('anger'), '2026-12-07')).toEqual({ cls: 'yes', text: 'Moderate' });
  expect(loggedCell(metric('anger'), '2026-12-06')).toEqual({ cls: 'none', text: '–' });
  expect(loggedCell(metric('screen'), '2026-12-07')).toEqual({ cls: 'none', text: '·' });
  expect(loggedCell(metric('sleep'), '2026-12-07')).toEqual({ cls: '', text: '8' });
  setEntries([{ day: '2026-12-07', values: { screen: 3.75 } }]);
  expect(loggedCell(metric('screen'), '2026-12-07')).toEqual({ cls: '', text: '3:45' });
});
