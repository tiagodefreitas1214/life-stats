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
  choosePair,
  chooseRange,
  comparedMetric,
  currentRange,
  forgetChartMetric,
  getPlace,
  goToRange,
  openAround,
  startStatsPlace,
  statsHashParts,
  stepFrom,
} from './place';

const id = metricId;
const days = () => {
  const { from, to } = currentRange();
  return [from, to];
};

beforeEach(() => {
  fakeToday('2026-12-08'); // a Tuesday
  seedStore(statsLog());
  startStatsPlace({ view: 'stats' });
});

test('it starts on this week, charting the first metric', () => {
  expect(days()).toEqual(['2026-12-07', '2026-12-08']);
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

test('an old address with 12 months opens Year, with the metric and the grouping it had', () => {
  startStatsPlace({ view: 'stats', range: '12m', metric: id('happy'), gran: 'month' });
  expect(statsHashParts()).toEqual(['range=year', 'metric=' + id('happy'), 'gran=month']);
  startStatsPlace({ view: 'stats', range: '12m', at: '2025-01-01' });
  expect(statsHashParts()).toEqual(['range=year', 'at=2025-01-01', 'metric=' + id('sleep')]);
  startStatsPlace({ view: 'stats', range: '12m', at: 'last week' });
  expect(statsHashParts()).toEqual(['range=year', 'metric=' + id('sleep')]);
});

test('unknown parts of the address are left out', () => {
  startStatsPlace({ view: 'stats', range: 'decade', metric: 'nope', compare: 'gone', gran: 'year' });
  expect(statsHashParts()).toEqual(['range=week', 'metric=' + id('sleep')]);
});

test('picked dates come back in order, kept within the log', () => {
  startStatsPlace({ view: 'stats', from: '2026-11-20', to: '2026-10-10' });
  expect(days()).toEqual(['2026-11-01', '2026-11-20']);
  expect(statsHashParts()).toEqual(['from=2026-11-01', 'to=2026-11-20', 'metric=' + id('sleep')]);
});

test('two dates are stored the way they are shown; an address with one alone opens the range Stats starts on', () => {
  chooseDates('2026-10-01', '2026-11-05');
  expect(getPlace()).toMatchObject({ range: 'custom', from: '2026-11-01', to: '2026-11-05' });
  expect(days()).toEqual(['2026-11-01', '2026-11-05']);
  startStatsPlace({ view: 'stats', from: '2026-11-05' });
  expect(getPlace()).toMatchObject({ range: 'week', from: '', to: '' });
});

test('a new range chooses the grouping again; Day / Week / Month and the selects change only their part', () => {
  chooseGran('month');
  chooseMetric(id('coffee'));
  expect(getPlace()).toMatchObject({ gran: 'month', metric: id('coffee') });
  chooseRange('6m');
  expect(getPlace()).toMatchObject({ range: '6m', gran: null, metric: id('coffee') });
});

test('an arrow moves the range and nothing else, and the address comes back to the same one', () => {
  chooseRange('month');
  chooseGran('week');
  chooseMetric(id('happy'));
  goToRange(stepFrom(currentRange(), -1)!);
  expect(getPlace()).toMatchObject({ range: 'month', at: '2026-11-01', gran: 'week', metric: id('happy') });
  expect(days()).toEqual(['2026-11-01', '2026-11-30']);
  const parts = statsHashParts();
  expect(parts).toEqual(['range=month', 'at=2026-11-01', 'metric=' + id('happy'), 'gran=week']);
  startStatsPlace({ view: 'stats', range: 'month', at: '2026-11-01' });
  expect(days()).toEqual(['2026-11-01', '2026-11-30']);
  // Back to the one still running: no first day in the address, so tomorrow it is still "this month".
  goToRange(stepFrom(currentRange(), 1)!);
  expect(statsHashParts()[1]).toBe('metric=' + id('sleep'));
  expect(stepFrom(currentRange(), 1)).toBeNull();
  // A day that isn't one is left out.
  startStatsPlace({ view: 'stats', range: 'month', at: 'yesterday' });
  expect(getPlace().at).toBe('');
});

test('a month from Months at a glance opens that month of that metric', () => {
  chooseGran('day');
  chooseMonth(defOf('happy'), '2026-11-12');
  expect(getPlace()).toMatchObject({ range: 'month', at: '2026-11-01', gran: null, metric: id('happy') });
  chooseMonth(defOf('happy'), '2026-12-01');
  expect(getPlace()).toMatchObject({ range: 'month', at: '' });
});

test('a pair from the links is charted, the first one first, on the range and grouping there are', () => {
  chooseRange('month');
  chooseGran('week');
  choosePair(id('happy'), id('sleep'));
  expect([chartedMetric()?.metric.id, comparedMetric()?.metric.id]).toEqual([id('happy'), id('sleep')]);
  expect(getPlace()).toMatchObject({ range: 'month', gran: 'week' });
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
  expect(getPlace()).toEqual({
    range: 'week',
    at: '',
    from: '',
    to: '',
    gran: null,
    metric: id('sleep'),
    compare: '',
  });
  openAround(defOf('sleep'), '2026-11-03'); // a Tuesday; the log starts on Sunday 1 November
  expect(days()).toEqual(['2026-11-02', '2026-11-08']);
  openAround(defOf('sleep'), '2026-11-01');
  expect(days()).toEqual(['2026-11-01', '2026-11-01']);
});
