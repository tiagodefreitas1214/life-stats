// What only the fake can be asked to do. The contract both repositories keep is in contract.test.ts.
import { expect, test } from 'vitest';
import { TEST_CONFIG } from '../testing/config';
import { memoryRepository } from '../testing/fixtures';
import type { Metric } from '../types';

/** Each of these metrics, blank. */
const blank = (metrics: Metric[]) => Object.fromEntries(metrics.map((m) => [m.key, null]));

test('values of a metric taken out of the config stay with the day', async () => {
  const repo = memoryRepository();
  await repo.saveDay('2026-01-02', { ...blank(TEST_CONFIG.metrics), sleep: 7, gym: true, coffee: 2 });
  const metrics = TEST_CONFIG.metrics.filter((m) => m.key !== 'coffee');
  repo.setConfig({ ...TEST_CONFIG, metrics });
  const saved = await repo.saveDay('2026-01-02', { ...blank(metrics), sleep: 8, gym: false });
  // anger: 0 is its empty value; a blank isn't stored (ADR 0015)
  expect(saved.values).toEqual({ coffee: 2, sleep: 8, gym: false, anger: 0 });
});

test('what a caller gets is a copy: changing it changes nothing stored', async () => {
  const repo = memoryRepository();
  const saved = await repo.saveDay('2026-01-02', { ...blank(TEST_CONFIG.metrics), sleep: 7, gym: true, coffee: 1 });
  saved.values.sleep = 1;
  const [stored] = await repo.getDays();
  expect(stored?.values.sleep).toBe(7);
});
