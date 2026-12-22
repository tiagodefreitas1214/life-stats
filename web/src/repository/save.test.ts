// What a save writes over a day that can't be read (a damaged sync or file, step 5.3): the answer replaces what is
// stored, +1 or typed, so logging the day again puts it right. The rest of saving is in contract.test.ts.
import { expect, test } from 'vitest';
import { makeRows } from '../model/rows';
import { TestMetric } from '../testing/metric';
import { planAnswer, type Held } from './save';

const DAY = '2026-12-10';
const NOW = '2026-12-10T12:00:00.000Z';
const make = makeRows('profile', NOW);
const NOT_ITS_VERSION = 'a-version-of-another-metric';

test('a +1 day that can’t be read: the answer replaces its taps instead of adding to them', () => {
  const m = new TestMetric();
  const v = m.version('2026-12-01', { input: 'increment', increment: 1, decimals: 0 });
  const readable = make.increment(m.metric.id, DAY, v.id, 2);
  const held: Held = { value: null, taps: [readable, make.increment(m.metric.id, DAY, NOT_ITS_VERSION, 3)] };
  const plan = planAnswer(m.def, DAY, held, { value: 4 }, make, NOW);
  expect(plan.flatMap((c) => ('id' in c ? [c.id] : []))).toEqual(held.taps.map((t) => t.id));
  expect(plan.flatMap((c) => ('insert' in c ? [c.insert] : []))).toMatchObject([
    { amount: 4, version_id: v.id, source: 'manual' },
  ]);
  // With only taps it can read, the answer is the day's total: one row for the difference.
  expect(planAnswer(m.def, DAY, { value: null, taps: [readable] }, { value: 4 }, make, NOW)).toMatchObject([
    { table: 'metric_increments', insert: { amount: 2, source: 'manual' } },
  ]);
});

test('a typed day that can’t be read: the new value takes its row, under the version in force', () => {
  const m = new TestMetric();
  const v = m.version('2026-12-01', { min: 0, max: 10 });
  const value = make.value(m.metric.id, DAY, NOT_ITS_VERSION, 7);
  expect(planAnswer(m.def, DAY, { value, taps: [] }, { value: 5 }, make, NOW)).toEqual([
    {
      table: 'metric_values',
      id: value.id,
      set: expect.objectContaining({ value: 5, version_id: v.id, deleted_at: null }) as unknown,
    },
  ]);
});
