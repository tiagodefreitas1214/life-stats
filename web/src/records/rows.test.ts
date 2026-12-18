// What the Records tab says: each metric's records in words, fully logged days, the range a choice covers, the logging
// streak and the note.
import { beforeEach, expect, test } from 'vitest';
import { setEntries, setSkipped } from '../data';
import { fakeToday } from '../testing/clock';
import { seedStore } from '../testing/fixtures';
import type { Config, Metric } from '../types';
import { seriesOf } from './calc';
import { day, present, ser } from './fixtures';
import { completeOn, loggingRow, metricRecords, metricRows, rangeOf, recordsNote, spanText, yearsLogged } from './rows';

const CONFIG: Config = {
  startDate: '2025-06-01',
  metrics: [
    { key: 'sleep', label: 'Sleep', type: 'number', unit: 'h', stat: 'avg', required: true },
    { key: 'gym', label: 'Gym', type: 'bool', stat: 'count', required: true, since: '2026-01-01' },
    { key: 'mood', label: 'Mood', type: 'scale', min: 1, max: 10, stat: 'avg' },
  ],
};
const full = (day: string) => ({ day, values: { sleep: 7, gym: true } });

beforeEach(() => {
  fakeToday('2026-12-07');
  seedStore({
    config: CONFIG,
    entries: [
      { day: '2025-08-10', values: { sleep: 7 } },
      { day: '2025-08-11', values: { sleep: 6 } },
      full('2026-12-04'),
      full('2026-12-05'),
      full('2026-12-06'),
    ],
  });
});

test('the years with anything logged, oldest first', () => {
  expect(yearsLogged()).toEqual(['2025', '2026']);
});

test('a day is fully logged when saved with every required value, counted from each one’s `since`, or skipped', () => {
  expect(completeOn('2026-12-03')).toBeUndefined(); // not saved
  expect(completeOn('2025-08-10')).toBe(true); // gym not tracked yet
  setEntries([{ day: '2026-12-01', values: { sleep: 7, mood: 5 } }]);
  expect(completeOn('2026-12-01')).toBe(false); // gym blank
  setSkipped([{ day: '2026-12-01', metric: 'gym' }]);
  expect(completeOn('2026-12-01')).toBe(true);
});

test('all time runs from the start to today; a past year is the whole year; this year ends today', () => {
  expect(rangeOf('all', '2025-06-01', '2026-12-07')).toEqual({ from: '2025-06-01', to: '2026-12-07', now: true });
  expect(rangeOf('2025', '2025-06-01', '2026-12-07')).toEqual({ from: '2025-01-01', to: '2025-12-31', now: false });
  expect(rangeOf('2026', '2025-06-01', '2026-12-07')).toEqual({ from: '2026-01-01', to: '2026-12-07', now: true });
  expect(rangeOf('all', undefined, '2026-12-07').from).toBeUndefined();
});

test('the logging streak: now and best up to today, the best alone in a past year', () => {
  expect(loggingRow(rangeOf('all', '2025-06-01', '2026-12-07'), undefined)).toEqual({
    label: 'Fully logged days in a row',
    value: 'now 3 · best 3',
    when: 'best: ' + spanText('2026-12-04', '2026-12-06'),
  });
  expect(loggingRow(rangeOf('2025', '2025-06-01', '2026-12-07'), undefined)).toEqual({
    label: 'Fully logged days in a row',
    value: '2 days',
    when: spanText('2025-08-10', '2025-08-11'),
  });
});

test('a best streak of one day says “1 day”, not “1 days”', () => {
  setEntries([{ day: '2025-08-10', values: { sleep: 7 } }]);
  expect(loggingRow(rangeOf('2025', '2025-06-01', '2026-12-07'), undefined)?.value).toBe('1 day');
});

test('the logging streak starts at requiredFrom when that is later, and is absent with no full day', () => {
  expect(loggingRow(rangeOf('2025', '2025-06-01', '2026-12-07'), '2025-09-01')).toBeNull();
  expect(loggingRow(rangeOf('all', undefined, '2026-12-07'), undefined)).toBeNull();
});

test('a metric has rows only from its first logged day within the range', () => {
  const sleep = CONFIG.metrics[0]!;
  expect(metricRows(sleep, rangeOf('2025', '2025-06-01', '2026-12-07')).length).toBeGreaterThan(0);
  expect(metricRows(CONFIG.metrics[2]!, rangeOf('all', '2025-06-01', '2026-12-07'))).toEqual([]); // mood: never
  expect(metricRows(sleep, rangeOf('all', undefined, '2026-12-07'))).toEqual([]);
});

test('the note names the range, then how records are counted', () => {
  expect(recordsNote('all', rangeOf('all', '2025-06-01', '2026-12-07'))).toMatch(
    new RegExp('^All time, ' + spanText('2025-06-01', '2026-12-07') + '\\. Records come only from days you logged'),
  );
  expect(recordsNote('2025', rangeOf('2025', '2025-06-01', '2026-12-07'))).toMatch(/^2025, /);
});

test('dates read naturally', () => {
  expect(spanText('2026-11-03', '2026-11-03')).toBe('3 Nov 2026');
  expect(spanText('2026-11-03', '2026-11-09')).toBe('3–9 Nov 2026');
  expect(spanText('2026-10-28', '2026-11-03')).toBe('28 Oct – 3 Nov 2026');
  expect(spanText('2026-12-28', '2027-01-03')).toBe('28 Dec 2026 – 3 Jan 2027');
});

test('a habit with a weekly goal gets its streaks, best week, best month and goal weeks', () => {
  const gym: Metric = {
    key: 'gym',
    label: 'Gym',
    type: 'bool',
    stat: 'count',
    goal: { per: 'week', floor: 3, target: 5 },
  };
  const s = seriesOf(
    day(0),
    day(10),
    (d) => ({ [day(0)]: true, [day(1)]: true, [day(2)]: true, [day(3)]: false, [day(8)]: true, [day(9)]: true })[d],
  );
  const rows = metricRecords(gym, s, true, 'monday'); // day 10 is "today", not logged yet
  const by = Object.fromEntries(rows.map((r) => [r.label, r]));
  expect(present(by['Days in a row']).value).toBe('now 2 · best 3');
  expect(present(by['Days in a row']).when).toMatch(/^best: 2–4 Nov 2026/);
  expect(present(by['Days in a row']).when).toMatch(/through yesterday/);
  expect(present(by['Most in a week']).value).toBe('3 days');
  expect(present(by['Most in a week']).when).toBe('2–8 Nov 2026');
  expect(present(by['Most in a month']).value).toBe('5 days');
  expect(present(by['Weeks in a row at the floor (3+)']).value).toBe('now 1 · best 1');
});

test('ratings without a goal say highest and lowest, never best and worst', () => {
  const mood: Metric = { key: 'happy', label: 'Happy', type: 'scale', min: 1, max: 10, step: 0.25, stat: 'avg' };
  const rows = metricRecords(mood, ser([6, 7, 7, 8, 5, 7, 6.5]), false, 'monday').map((r) => r.label);
  expect(rows.includes('Highest day') && rows.includes('Lowest day')).toBe(true);
  expect(!rows.some((l) => /best|worst/i.test(l))).toBe(true);
  const screen: Metric = {
    key: 'screen',
    label: 'Screen',
    type: 'number',
    unit: 'h',
    timeFormat: 'hm',
    stat: 'avg',
    goal: { target: 4, lowerIsBetter: true },
  };
  const sr = metricRecords(screen, ser([3.5, 4.5, 3, 3.75, 5, 3.25, 3.5]), false, 'monday');
  const lowest = present(sr.find((r) => r.label === 'Best day')); // lower is better: the best day is the lowest
  expect(lowest.value).toBe('3 h');
  expect(sr.some((r) => r.label === 'Days in a row within 4 h' && r.value === '2 days')).toBe(true);
});

test('a level metric (alcohol) counts days with any, and splits them by level', () => {
  const alcohol: Metric = {
    key: 'alcohol',
    label: 'Alcohol',
    type: 'level',
    levels: ['None', 'Low', 'Moderate', 'High'],
    stat: 'count',
    plainCount: true,
  };
  const rows = metricRecords(alcohol, ser([0, 2, 0, 0, 1, 3, 0, 0, 0, 2]), false, 'monday');
  const by = Object.fromEntries(rows.map((r) => [r.label, r]));
  expect(present(by['Days in a row without']).value).toBe('3 days');
  expect(present(by['Most in a week']).value).toBe('3 days'); // Mon 2 - Sun 8 Nov: three days with any
  expect(present(by['Most in a month']).value).toBe('4 days');
  expect(present(by['Last time']).when).toBe('Moderate');
  expect(present(by['Days by level']).value).toBe('1 low · 2 moderate · 1 high');
});

test('sums and averages get calendar weeks and months, not rolling 7 or 30 days', () => {
  const coffee: Metric = { key: 'coffee', label: 'Coffee', type: 'number', stat: 'sum' };
  const labels = metricRecords(coffee, ser(Array.from({ length: 40 }, () => 2)), false, 'monday').map((r) => r.label);
  expect(labels.includes('Most in a week') && labels.includes('Most in a month')).toBe(true);
  expect(!labels.some((l) => /any 7|any 30|7-day|30-day/.test(l))).toBe(true);
  const steps: Metric = { key: 'steps', label: 'Steps', type: 'number', stat: 'avg', goal: { target: 4500 } };
  const sr = metricRecords(
    steps,
    ser([5000, 6000, 4000, 4500, 7000, 3000, 5500, 4000, 4000, 4000, 4000, 4000]),
    false,
    'monday',
  );
  const best = present(sr.find((r) => r.label === 'Best week (average)'));
  expect(best.value).toBe('5,000');
  expect(best.when).toMatch(/^2–8 Nov 2026 · 7 of 7 logged/);
  expect(sr.some((r) => r.label === 'Days in a row at 4,500 or more')).toBe(true);
});
