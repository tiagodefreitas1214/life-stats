// Where the Stats tab is: read from the address, changed by the controls, and written back to the address.
import { beforeEach, expect, test } from 'vitest';
import { fakeToday } from '../testing/clock';
import { putMetric } from '../data';
import { defOf, seedStore } from '../testing/fixtures';
import { NOW } from '../testing/model';
import { metricId } from '../testing/local';
import { statsLog } from './fixtures';
import {
  chartedMetric,
  chooseDates,
  chooseGran,
  chooseMetric,
  chooseMonth,
  choosePreset,
  comparedMetric,
  currentRange,
  forgetChartMetric,
  getPlace,
  openAround,
  startStatsPlace,
  statsHashParts,
} from './place';

const id = metricId;

beforeEach(() => {
  fakeToday('2026-12-08'); // a Tuesday
  seedStore(statsLog());
  startStatsPlace({ view: 'stats' });
});

test('it starts on this week, charting the first metric', () => {
  expect(currentRange()).toEqual(['2026-12-07', '2026-12-08']);
  expect(chartedMetric()?.metric.id).toBe(id('sleep'));
  expect(comparedMetric()).toBeNull();
  expect(statsHashParts()).toEqual(['range=week', 'metric=' + id('sleep')]);
});

test('the address brings back the range, the charted metrics and the grouping', () => {
  startStatsPlace({ view: 'stats', range: '3m', metric: id('happy'), compare: id('sleep'), gran: 'week' });
  expect(chartedMetric()?.metric.id).toBe(id('happy'));
  expect(comparedMetric()?.metric.id).toBe(id('sleep'));
  expect(statsHashParts()).toEqual(['range=3m', 'metric=' + id('happy'), 'compare=' + id('sleep'), 'gran=week']);
});

test('unknown parts of the address are left out', () => {
  startStatsPlace({ view: 'stats', range: 'decade', metric: 'nope', compare: 'gone', gran: 'year' });
  expect(statsHashParts()).toEqual(['range=week', 'metric=' + id('sleep')]);
});

test('picked dates come back in order, kept within the log', () => {
  startStatsPlace({ view: 'stats', from: '2026-11-20', to: '2026-10-10' });
  expect(currentRange()).toEqual(['2026-11-01', '2026-11-20']);
  expect(statsHashParts()).toEqual(['from=2026-11-01', 'to=2026-11-20', 'metric=' + id('sleep')]);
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
  chooseMetric(id('coffee'));
  expect(getPlace()).toMatchObject({ gran: 'month', metric: id('coffee') });
  choosePreset('6m');
  expect(getPlace()).toMatchObject({ range: '6m', gran: null, metric: id('coffee') });
});

test('a month from Months at a glance opens that month of that metric', () => {
  chooseGran('day');
  chooseMonth(defOf('happy'), '2026-11-01', '2026-11-30');
  expect(getPlace()).toMatchObject({
    range: 'custom',
    from: '2026-11-01',
    to: '2026-11-30',
    gran: null,
    metric: id('happy'),
  });
});

test('comparing a metric with itself compares with nothing', () => {
  chooseMetric(id('happy'));
  startStatsPlace({ view: 'stats', metric: id('happy'), compare: id('happy') });
  expect(comparedMetric()).toBeNull();
});

test('a metric deleted while Stats is open is charted, compared and written in the address no more', () => {
  startStatsPlace({ view: 'stats', metric: id('happy'), compare: id('coffee') });
  const gone = (key: string) => putMetric({ ...defOf(key), metric: { ...defOf(key).metric, deleted_at: NOW } });
  gone('coffee'); // the store has it apart, with the deleted ones
  expect(comparedMetric()).toBeNull();
  expect(statsHashParts()).toEqual(['range=week', 'metric=' + id('happy')]);
  forgetChartMetric(id('coffee'));
  expect(getPlace()).toMatchObject({ metric: id('happy'), compare: '' });
  gone('happy');
  forgetChartMetric(id('happy'));
  expect(chartedMetric()?.metric.id).toBe(id('sleep'));
  expect(getPlace().metric).toBe('');
  // At start, an address naming a deleted metric is read as if it named none.
  startStatsPlace({ view: 'stats', metric: id('happy'), compare: id('coffee') });
  expect(getPlace()).toMatchObject({ metric: '', compare: '' });
});

test('a ring opens its metric alone, on the days around the open one, within the log', () => {
  startStatsPlace({ view: 'stats', range: '3m', metric: id('happy'), compare: id('coffee'), gran: 'month' });
  openAround(defOf('sleep'), '2026-12-08'); // 7 h or more a day
  expect(getPlace()).toEqual({ range: 'week', from: '', to: '', gran: null, metric: id('sleep'), compare: '' });
  openAround(defOf('sleep'), '2026-11-03'); // a Tuesday; the log starts on Sunday 1 November
  expect(currentRange()).toEqual(['2026-11-02', '2026-11-08']);
  openAround(defOf('sleep'), '2026-11-01');
  expect(currentRange()).toEqual(['2026-11-01', '2026-11-01']);
});
