// Which days count as missing data: required metrics only, from requiredFrom and each metric's `since`, up to
// yesterday, newest first; skipped values move to their own list.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { setConfig, setEntries, setSkipped } from '../data';
import type { Config } from '../types';
import { missingDays, skippedDays } from './days';

const CONFIG: Config = {
  startDate: '2026-12-01',
  requiredFrom: '2026-12-03',
  dayStartsAtHour: 4,
  metrics: [
    { key: 'sleep', label: 'Sleep', type: 'number', stat: 'avg', required: true },
    { key: 'gym', label: 'Gym', type: 'bool', stat: 'count', required: true, since: '2026-12-05' },
    { key: 'mood', label: 'Mood', type: 'scale', min: 1, max: 10, stat: 'avg' },
  ],
};

const shown = (list: { day: string; metrics: { key: string }[] }[]) =>
  list.map((x) => x.day + ' ' + x.metrics.map((m) => m.key).join(','));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 12)); // 7 December, noon
  setConfig(CONFIG);
  setEntries([]);
  setSkipped([]);
});

afterEach(() => {
  vi.useRealTimers();
});

test('from requiredFrom to yesterday, newest first; a metric counts from its `since`, optional ones never', () => {
  expect(shown(missingDays())).toEqual([
    '2026-12-06 sleep,gym',
    '2026-12-05 sleep,gym',
    '2026-12-04 sleep',
    '2026-12-03 sleep',
  ]);
});

test('a logged value is not missing; a blank one on a saved day is', () => {
  setEntries([
    { day: '2026-12-06', values: { sleep: 7, gym: true } },
    { day: '2026-12-05', values: { sleep: 7.5, gym: null } },
  ]);
  expect(shown(missingDays())).toEqual(['2026-12-05 gym', '2026-12-04 sleep', '2026-12-03 sleep']);
});

test('before the day starts (4 am), yesterday is still today and does not count yet', () => {
  vi.setSystemTime(new Date(2026, 11, 7, 3));
  expect(shown(missingDays())[0]).toBe('2026-12-05 sleep,gym');
});

test('skipped values leave the missing list and make up the skipped one', () => {
  setSkipped([
    { day: '2026-12-06', metric: 'gym' },
    { day: '2026-12-04', metric: 'sleep' },
  ]);
  expect(shown(missingDays())).toEqual(['2026-12-06 sleep', '2026-12-05 sleep,gym', '2026-12-03 sleep']);
  expect(shown(skippedDays())).toEqual(['2026-12-06 gym', '2026-12-04 sleep']);
});

test('without requiredFrom the start date is used, and without either nothing is missing', () => {
  setConfig({ ...CONFIG, requiredFrom: undefined });
  expect(shown(missingDays()).at(-1)).toBe('2026-12-01 sleep');
  setConfig({ ...CONFIG, requiredFrom: undefined, startDate: undefined });
  expect(missingDays()).toEqual([]);
});
