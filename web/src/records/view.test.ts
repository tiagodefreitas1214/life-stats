// What the Records tab shows: fully logged days, the range a choice covers, the logging streak and the note.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { setConfig, setEntries, setSkipped } from '../data';
import { spanText } from '../records';
import type { Config } from '../types';
import { completeOn, loggingRow, metricRows, rangeOf, recordsNote, yearsLogged } from './view';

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
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 12)); // 7 December 2026, noon
  setConfig(CONFIG);
  setEntries([
    { day: '2025-08-10', values: { sleep: 7 } },
    { day: '2025-08-11', values: { sleep: 6 } },
    full('2026-12-04'),
    full('2026-12-05'),
    full('2026-12-06'),
  ]);
  setSkipped([]);
});

afterEach(() => {
  vi.useRealTimers();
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
