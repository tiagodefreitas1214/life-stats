// What only the fake can be asked to do. The contract both repositories keep is in contract.test.ts.
import { expect, test } from 'vitest';
import { checkRows } from '../model/check';
import { memoryRepository } from '../testing/fixtures';
import { metricId } from '../testing/local';

const sleep = metricId('sleep');
const coffee = metricId('coffee');

test('values of an archived metric stay with their day, untouched by saving it', async () => {
  const repo = memoryRepository();
  await repo.saveValues('2026-01-02', { [sleep]: { value: 7 }, [coffee]: { value: 2 } });
  await repo.setArchived(coffee, true);
  const saved = await repo.saveValues('2026-01-02', { [sleep]: { value: 8 } });
  expect(saved?.values[coffee]?.value).toBe(2);
  expect(saved?.values[sleep]?.value).toBe(8);
  expect((await repo.getDefinitions()).metrics.find((m) => m.metric.id === coffee)?.metric.state).toBe('archived');
  expect(checkRows(repo.rows())).toEqual([]);
});

test('what a caller gets is a copy: changing it changes nothing stored', async () => {
  const repo = memoryRepository();
  const saved = await repo.saveValues('2026-01-02', { [sleep]: { value: 7 } });
  if (saved?.values[sleep]) saved.values[sleep].value = 1;
  const [stored] = await repo.getLog();
  expect(stored?.values[sleep]?.value).toBe(7);
  const defs = await repo.getDefinitions();
  defs.metrics.length = 0;
  expect((await repo.getDefinitions()).metrics.length).toBeGreaterThan(0);
});
