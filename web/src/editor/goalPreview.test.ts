// The goal's preview (step 5.5): the old goal and the new one judged over the same logged days, before saving. The
// streak now, the best, the weeks met and the Records rows that change; "the streak starts again" when the goal in
// force counts in another unit; nothing when no day is judged differently or nothing is logged.
import { beforeEach, describe, expect, test } from 'vitest';
import { metricLog } from '../data';
import type { MetricDef } from '../metrics/defs';
import { draftOf } from '../repository/edit';
import { ENDING } from '../repository/goals';
import type { MemoryRepository } from '../repository/memory';
import type { EditChoices, MetricDraft } from '../repository/types';
import { fakeToday } from '../testing/clock';
import { logged, memoryRepository, seedStore } from '../testing/fixtures';
import { levelId, metricId } from '../testing/local';
import { goalPreview, judgedAgain, sideWords } from './goalPreview';

const TODAY = '2026-12-08'; // a Tuesday; weeks start on Monday
let repo: MemoryRepository;

/** Gym, at least 2 days a week, ideal 3: weeks of 0, 3, 2, 1 and 2 days, then this week so far. */
const GYM_DAYS = [
  '2026-11-09',
  '2026-11-10',
  '2026-11-11',
  '2026-11-16',
  '2026-11-18',
  '2026-11-25',
  '2026-11-30',
  '2026-12-02',
];

beforeEach(() => {
  fakeToday(TODAY);
  repo = memoryRepository();
  seedStore({ repository: repo, log: GYM_DAYS.map((day) => logged(day, { gym: 1 })) });
});

const gym = async (): Promise<MetricDef> =>
  (await repo.getDefinitions()).metrics.find((d) => d.metric.id === metricId('gym'))!;
/** Gym as an edit would leave it, planned by the repository (and so saved: the test reads the result). */
async function edited(change: (d: MetricDraft) => void, choices: Partial<EditChoices> = {}) {
  const before = await gym();
  const draft = structuredClone(draftOf(before));
  change(draft);
  const after = await repo.editMetric(before.metric.id, draft, { from: TODAY, ...choices });
  return { before, after };
}
const preview = (before: MetricDef, after: MetricDef) =>
  goalPreview(before, after, metricLog(metricId('gym')), TODAY, 'monday');

describe('the goal judged again', () => {
  test('since the start: the streak, the best and the weeks met as the new goal would have judged them', async () => {
    const { before, after } = await edited((d) => (d.goal = { ...d.goal!, days_count: 3, ideal: 4 }), {
      goalFrom: 'start',
    });
    const p = preview(before, after)!;
    expect([sideWords(p.before, 'current'), sideWords(p.after, 'current')]).toEqual(['1 week', '0 weeks']);
    expect([sideWords(p.before, 'best'), sideWords(p.after, 'best')]).toEqual(['2 weeks', '1 week']);
    expect([sideWords(p.before, 'met'), sideWords(p.after, 'met')]).toEqual(['3 of 5 weeks', '1 of 5 weeks']);
    expect(p.restarts).toBe(false);
  });

  test('from today: the past keeps its goal, so its numbers stay and there is nothing to show', async () => {
    const { before, after } = await edited((d) => (d.goal = { ...d.goal!, days_count: 3, ideal: 4 }));
    expect(judgedAgain(before, after)).toBe(true);
    expect(preview(before, after)).toBeNull();
  });

  test('a goal that counts days instead of weeks: the streak starts again', async () => {
    const { before, after } = await edited((d) => {
      d.goal = { ...d.goal!, days_count: null, days_limit: null, ideal: null, period: 'day' };
    });
    const p = preview(before, after)!;
    expect(p.restarts).toBe(true);
    expect(sideWords(p.after, 'current')).toBe('0 days');
  });

  test('the Records rows that change are named, before and after', async () => {
    const { before, after } = await edited((d) => (d.goal!.ideal = 4), { goalFrom: 'start' });
    expect(preview(before, after)!.records).toContainEqual({
      label: 'Weeks at the ideal',
      before: '1 week · out of 5 weeks',
      after: '0 weeks · out of 5 weeks',
    });
  });

  test('levels ranked again: the goal follows its level, and the days are judged again', async () => {
    const days = { '2026-11-02': 'Moderate', '2026-11-03': 'Moderate', '2026-11-04': 'Low', '2026-11-05': 'High' };
    seedStore({ repository: repo, log: Object.entries(days).map(([day, level]) => logged(day, { anger: level })) });
    const anger = async () => (await repo.getDefinitions()).metrics.find((d) => d.metric.id === metricId('anger'))!;
    const low = levelId('anger', 'Low');
    const draft = structuredClone(draftOf(await anger()));
    draft.metric.better = 'lower';
    draft.goal = {
      ...ENDING,
      measure: 'day',
      direction: 'at_most',
      target: null,
      target_level: low,
      ideal_level: null,
    };
    await repo.editMetric(metricId('anger'), draft, { from: '2026-11-01' });
    const before = await anger();
    const order = structuredClone(draftOf(before));
    order.levels = [order.levels[0]!, order.levels[2]!, order.levels[1]!, order.levels[3]!]; // Moderate under Low
    const after = await repo.editMetric(metricId('anger'), order, { from: TODAY, levelOrder: 'ranking' });
    expect(after.levels.find((l) => l.id === low)!.score).toBe(2);
    const p = goalPreview(before, after, metricLog(metricId('anger')), TODAY, 'monday')!;
    // Moderate now meets "at most Low": 2 and 3 Nov are met too (days with nothing logged show None, and meet it).
    expect(p.after!.met).toBe(p.before!.met! + 2);
    expect(p.after!.judged).toBe(p.before!.judged);
  });

  test('a first goal whose weeks are all still open: nothing judged yet, so nothing to show', async () => {
    const goal = draftOf(await gym()).goal!;
    await edited((d) => (d.goal = null), { goalFrom: 'start' });
    const { before, after } = await edited((d) => (d.goal = { ...goal }));
    expect(draftOf(before).goal).toBeNull();
    expect(judgedAgain(before, after)).toBe(true);
    expect(preview(before, after)).toBeNull();
  });

  test('nothing when no day is judged differently, or nothing is logged', async () => {
    const def = await gym();
    expect(judgedAgain(def, def)).toBe(false);
    expect(preview(def, structuredClone(def))).toBeNull();
    const { before, after } = await edited((d) => (d.goal = { ...d.goal!, days_count: 3, ideal: 4 }), {
      goalFrom: 'start',
    });
    expect(goalPreview(before, after, new Map(), TODAY, 'monday')).toBeNull();
  });
});
