// Where the Stats tab is: read from the address, changed by the controls, and written back to the address.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { LOG_CONFIG } from '../log/fixtures';
import { loadStatsLog } from './fixtures';
import {
  chartedMetric,
  chooseDates,
  chooseGran,
  chooseMetric,
  chooseMonth,
  choosePreset,
  comparedMetric,
  currentRange,
  getPlace,
  startStatsPlace,
  statsHashParts,
} from './place';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 8, 12)); // Tuesday 8 December 2026, noon
  loadStatsLog();
  startStatsPlace({ view: 'stats' });
});

afterEach(() => {
  vi.useRealTimers();
});

test('it starts on this week, charting the first metric', () => {
  expect(currentRange()).toEqual(['2026-12-07', '2026-12-08']);
  expect(chartedMetric()?.key).toBe('sleep');
  expect(comparedMetric()).toBeNull();
  expect(statsHashParts()).toEqual(['range=week', 'metric=sleep']);
});

test('the address brings back the range, the charted metrics and the grouping', () => {
  startStatsPlace({ view: 'stats', range: '3m', metric: 'happy', compare: 'sleep', gran: 'week' });
  expect(chartedMetric()?.key).toBe('happy');
  expect(comparedMetric()?.key).toBe('sleep');
  expect(statsHashParts()).toEqual(['range=3m', 'metric=happy', 'compare=sleep', 'gran=week']);
});

test('unknown parts of the address are left out', () => {
  startStatsPlace({ view: 'stats', range: 'decade', metric: 'nope', compare: 'gone', gran: 'year' });
  expect(statsHashParts()).toEqual(['range=week', 'metric=sleep']);
});

test('picked dates come back in order, kept within the log', () => {
  startStatsPlace({ view: 'stats', from: '2026-11-20', to: '2026-10-10' });
  expect(currentRange()).toEqual(['2026-11-01', '2026-11-20']);
  expect(statsHashParts()).toEqual(['from=2026-11-01', 'to=2026-11-20', 'metric=sleep']);
});

test('a picked date is stored the way it is shown; while one is empty, the range shown stays', () => {
  chooseDates('2026-10-01', '2026-11-05');
  expect(getPlace()).toMatchObject({ range: 'custom', from: '2026-11-01', to: '2026-11-05' });
  expect(currentRange()).toEqual(['2026-11-01', '2026-11-05']);
  chooseDates('', '2026-11-05');
  expect(currentRange()).toEqual(['2026-11-01', '2026-11-05']);
});

test('a new range chooses the grouping again; Day / Week / Month and the selects change only their part', () => {
  chooseGran('month');
  chooseMetric('coffee');
  expect(getPlace()).toMatchObject({ gran: 'month', metric: 'coffee' });
  choosePreset('6m');
  expect(getPlace()).toMatchObject({ range: '6m', gran: null, metric: 'coffee' });
});

test('a month from Months at a glance opens that month of that metric', () => {
  chooseGran('day');
  chooseMonth(
    LOG_CONFIG.metrics.find((m) => m.key === 'happy')!,
    '2026-11-01',
    '2026-11-30',
  );
  expect(getPlace()).toMatchObject({
    range: 'custom',
    from: '2026-11-01',
    to: '2026-11-30',
    gran: null,
    metric: 'happy',
  });
});

test('comparing a metric with itself compares with nothing', () => {
  chooseMetric('happy');
  startStatsPlace({ view: 'stats', metric: 'happy', compare: 'happy' });
  expect(comparedMetric()).toBeNull();
});
