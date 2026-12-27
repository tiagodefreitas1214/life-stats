// The address: which tab is open and, on Stats, the parts its views keep there.
import { expect, test } from 'vitest';
import { asksToFill, hashFor, readHash } from './hash';

test('the address names the open tab and the parts of its view', () => {
  expect(readHash('#stats&range=3m&metric=sleep')).toEqual({ view: 'stats', range: '3m', metric: 'sleep' });
  expect(readHash('#timeline')).toEqual({ view: 'timeline' });
});

test('an unknown or missing tab opens the Log', () => {
  expect(readHash('')).toEqual({ view: 'today' });
  expect(readHash('#nowhere&range=3m')).toEqual({ view: 'today', range: '3m' });
});

test('the address of Missing data, a page until R.4d, opens the Log on the days to fill in; no other does', () => {
  expect(readHash('#missing')).toEqual({ view: 'today' });
  expect(['#missing', '#missing&x=1'].map(asksToFill)).toEqual([true, true]);
  expect(['', '#today', '#stats&missing=1', '#missingdays'].map(asksToFill)).toEqual([false, false, false, false]);
});

test('the address of Records, a view until R.5c, opens Stats, where each card has its records', () => {
  expect(readHash('#records')).toEqual({ view: 'stats' });
  expect(readHash('#records&range=all')).toEqual({ view: 'stats', range: 'all' });
});

test('what was a part of the one page of Settings opens its screen', () => {
  expect(readHash('#settings&screen=lists')).toEqual({ view: 'settings', screen: 'lists' });
  for (const part of ['metrics', 'lists', 'archived', 'deleted', 'export', 'import'])
    expect(readHash('#setting-' + part)).toEqual({ view: 'settings', screen: part });
  expect(readHash('#setting-nothing')).toEqual({ view: 'today' });
});

test('parts are decoded, and a part without a value is left out', () => {
  expect(readHash('#stats&from=2026-01-01&pair=sleep%7Cmood&broken')).toEqual({
    view: 'stats',
    from: '2026-01-01',
    pair: 'sleep|mood',
  });
});

test('an address is built from the tab and its parts, and reads back the same', () => {
  expect(hashFor('today')).toBe('#today');
  const hash = hashFor('stats', ['range=all', 'metric=sleep']);
  expect(hash).toBe('#stats&range=all&metric=sleep');
  expect(readHash(hash)).toEqual({ view: 'stats', range: 'all', metric: 'sleep' });
});
