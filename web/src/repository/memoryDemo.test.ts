// The demo in memory is the demo: what a page reads from it is what it reads from the one in the database, and it can
// be used the same way. The ids are new each time, so both are compared by name.
import { expect, test } from 'vitest';
import { memoryDriver } from '../db/memory';
import { inAlphabet } from '../goals/order';
import { memoryDemo } from './memoryDemo';
import { openLocal } from './start';
import type { Repository } from './types';

const NOON = new Date(2026, 11, 15, 12);

/** Everything the page reads at start, with each id as the name it stands for. */
async function read(repo: Repository) {
  const defs = await repo.getDefinitions();
  const names = new Map<string, string>();
  for (const d of defs.metrics) {
    names.set(d.metric.id, d.metric.name);
    d.versions.forEach((v, i) => names.set(v.id, `${d.metric.name} v${i}`));
    d.levels.forEach((l) => names.set(l.id, `${d.metric.name}: ${l.name}`));
    d.goals.forEach((g, i) => names.set(g.id, `${d.metric.name} goal ${i}`));
  }
  for (const c of defs.categories) names.set(c.id, c.name || 'Other');
  const said = (value: unknown) =>
    JSON.parse(
      JSON.stringify(value).replace(/"([0-9a-f]{8}-[0-9a-f-]{27})"/g, (_, id: string) =>
        JSON.stringify(names.get(id) ?? 'id'),
      ),
    ) as unknown;
  const histories = await Promise.all(
    defs.metrics.map(async (d) => (await repo.getHistory(d.metric.id)).map((h) => [d.metric.name, h.kind])),
  );
  const { goals } = await repo.getYearGoals();
  for (const { goal } of goals) names.set(goal.id, goal.name);
  return {
    defs: said(defs),
    // A checklist's items in the order it is shown in: made together, they come by their ids, which are new each time.
    goals: said(goals.map((g) => ({ ...g, items: inAlphabet(g.items, 'en') }))),
    goalHistories: said(await Promise.all(goals.map((g) => repo.getYearGoalHistory(g.goal.id)))),
    log: said(await repo.getLog()),
    sameDay: await repo.getSameDayLogs(),
    events: said(await repo.listEvents()),
    skips: await repo.listSkipped(),
    settings: await repo.getSettings(),
    origin: await repo.getOrigin(),
    histories,
  };
}

test('it reads as the demo in the database does', async () => {
  const stored = await openLocal(await memoryDriver(), { days: 150 }, NOON);
  expect(await read(memoryDemo({}, NOON))).toEqual(await read(stored));
});

test('it opens in the look and the language given, and can be used', async () => {
  const repo = memoryDemo({ language: 'es', palette: 'ink-mint' }, NOON);
  expect(await repo.getSettings()).toMatchObject({ language: 'es', palette: 'ink-mint', mode: 'system' });
  const water = (await repo.getDefinitions()).metrics.find((d) => d.metric.name === 'Water')!.metric.id;
  await repo.deleteMetric(water, 'Water');
  expect((await repo.getDefinitions()).deleted.map((d) => d.def.metric.name)).toEqual(['Water']);
  await repo.restoreMetric(water);
  expect((await repo.getDefinitions()).deleted).toEqual([]);
});
