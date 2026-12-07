// What only the fake can be asked to do. The contract both repositories keep is in contract.test.ts.
import { expect, test } from 'vitest';
import { TEST_CONFIG, memoryRepository } from './fixtures';

test('values of a metric taken out of the config stay with the day', async () => {
  const repo = memoryRepository();
  await repo.saveDay('2026-01-02', { sleep: 7, gym: true, mood: null, alcohol: null, coffee: 2 });
  repo.setConfig({ ...TEST_CONFIG, metrics: TEST_CONFIG.metrics.filter((m) => m.key !== 'coffee') });
  const saved = await repo.saveDay('2026-01-02', { sleep: 8, gym: false, mood: null, alcohol: null });
  expect(saved.values).toEqual({ coffee: 2, sleep: 8, gym: false, mood: null, alcohol: null });
});

test('what a caller gets is a copy: changing it changes nothing stored', async () => {
  const repo = memoryRepository();
  const saved = await repo.saveDay('2026-01-02', { sleep: 7, gym: true, mood: null, alcohol: null, coffee: 1 });
  saved.values.sleep = 1;
  const [stored] = await repo.getDays();
  expect(stored?.values.sleep).toBe(7);
});
