// TEMPORARY (5.2c → 5.2d): the bridge gives the old views the config and the days they read. Its whole output on five
// years of the demo is pinned by records/pinned.test.ts; this checks the shape of one day and the derived start.
import { expect, test } from 'vitest';
import { configOf, entriesOf } from './bridge';
import { definitionsOf } from './repository/definitions';
import { TEST_CONFIG } from './testing/config';
import { logged, testRows, versionOf } from './testing/fixtures';
import { metricId } from './testing/local';

test('a day in the old shape: a yes/no as true or false, a level by its place, a +1 total, nothing for a blank', () => {
  const defs = definitionsOf(
    testRows(TEST_CONFIG, (rows) => Object.assign(versionOf(rows, 'coffee'), { input: 'increment', increment: 1 })),
  );
  const [entry] = entriesOf(
    defs,
    [{ ...logged('2026-12-07', { sleep: 7.5, gym: 0, anger: 'Moderate' }, { coffee: 3 }), updatedAt: 'x' }],
    '2026-12-08',
  );
  expect(entry).toEqual({
    day: '2026-12-07',
    values: { [metricId('sleep')]: 7.5, [metricId('gym')]: false, [metricId('anger')]: 2, [metricId('coffee')]: 3 },
    createdAt: undefined,
    updatedAt: 'x',
  });
});

test('the config’s start date is the one worked out from the data, and there is no "required from"', () => {
  const defs = definitionsOf(testRows());
  const config = configOf(defs, '2026-12-08', '2026-10-15');
  expect(config.startDate).toBe('2026-10-15');
  expect(config.requiredFrom).toBeUndefined();
  expect(config.metrics.map((m) => m.key)).toEqual(TEST_CONFIG.metrics.map((m) => metricId(m.key)));
});
