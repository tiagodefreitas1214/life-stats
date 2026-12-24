// The quick values of an amount: the user's own, the ones logged most often lately, never the app's idea of a usual one.
import { expect, test } from 'vitest';
import { readDays } from '../metrics/reading';
import type { Day } from '../model/types';
import { everyDay, logOf, TestMetric, typed } from '../testing/metric';
import { addDays } from '../util';
import { quickValues } from './quick';

const NOW = '2026-10-15';
const sleep = new TestMetric({ name: 'Sleep' });
const hours = sleep.version('2026-01-01', { unit: 'h', decimals: 1, when_blank: 'blank' });
const at = (values: (number | null)[], day: Day = NOW) => {
  const from = addDays(NOW, 1 - values.length);
  const log = logOf(everyDay(from, values.length, (_, i) => (values[i] == null ? null : typed(hours, values[i]!))));
  return quickValues(sleep.def, readDays(sleep.def, from, NOW, log, NOW), day, NOW);
};

test('the four logged most often, from low to high; the latest wins a tie', () => {
  expect(at([8, 8, 8, 7, 7, 6.5, 6.5, 9, 5, 7.5])).toEqual([6.5, 7, 7.5, 8]);
  expect(at([9, 9, 9, 6, 6, 7])).toEqual([6, 7, 9]);
});

test('none until three different values were logged: a new metric, or one always answered alike', () => {
  expect(at([])).toEqual([]);
  expect(at([8, 8, 7, 8, 7])).toEqual([]);
  expect(at([8, 7, 6])).toEqual([6, 7, 8]);
});

test('only the last 30 days count, and only values logged with the same measure', () => {
  expect(at([1, 2, 3, ...Array<null>(27).fill(null)])).toEqual([1, 2, 3]);
  expect(at([1, 2, 3, ...Array<null>(28).fill(null)])).toEqual([]);
  const changed = new TestMetric({ name: 'Sleep' });
  const old = changed.version('2026-01-01', { unit: 'min', when_blank: 'blank' });
  changed.version('2026-10-14', { unit: 'h', when_blank: 'blank' });
  const log = logOf(everyDay('2026-10-08', 5, (_, i) => typed(old, 400 + i)));
  const readings = readDays(changed.def, '2026-10-08', NOW, log, NOW);
  expect(quickValues(changed.def, readings, NOW, NOW)).toEqual([]);
  // On a day of the old measure, its own values.
  expect(quickValues(changed.def, readings, '2026-10-12', NOW)).toHaveLength(4);
});

test('a default is not a value the user chose', () => {
  const coffee = new TestMetric({ name: 'Coffee' });
  const cups = coffee.version('2026-01-01', { unit: 'cups', when_blank: 'default', empty_value: 0 });
  const log = logOf({ '2026-10-10': typed(cups, 1), '2026-10-11': typed(cups, 2) });
  expect(quickValues(coffee.def, readDays(coffee.def, '2026-10-01', NOW, log, NOW), NOW, NOW)).toEqual([]);
});
