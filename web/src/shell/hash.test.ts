// The address: which tab is open and, on Stats, the parts its views keep there.
import { expect, test } from 'vitest';
import { hashFor, readHash } from './hash';

test('the address names the open tab and the parts of its view', () => {
  expect(readHash('#stats&range=3m&metric=sleep')).toEqual({ view: 'stats', range: '3m', metric: 'sleep' });
  expect(readHash('#records')).toEqual({ view: 'records' });
});

test('an unknown or missing tab opens the Log', () => {
  expect(readHash('')).toEqual({ view: 'today' });
  expect(readHash('#nowhere&range=3m')).toEqual({ view: 'today', range: '3m' });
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
