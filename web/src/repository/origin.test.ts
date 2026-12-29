// A database's origin (step 5.13b), run on the fake and on LocalRepository: a new one ('new', the welcome screen)
// becomes the user's with the first metric, event or year goal created, in the same transaction, and only then; a refused create
// leaves it new; settings don't count; the demo stays the demo whatever is added to it. checkRows / checkModel are
// clean after every write. The suite is in this test file, not in a helper module: see contract.test.ts.
import { describe, expect, test } from 'vitest';
import type { Problem } from '../model/check';
import { checkModel, checkRows } from '../model/check';
import { openDatabase } from '../model/database';
import type { Origin } from '../model/types';
import { memoryDriver } from '../db/memory';
import { SETTING_OPTIONS } from '../settings/options';
import { DEFAULT_SETTINGS, TEST_PROFILE, testRows } from '../testing/fixtures';
import { localRepository } from '../testing/local';
import { yearGoal } from '../testing/yearGoals';
import { answerWith, MetricRefused } from './edit';
import { MemoryRepository } from './memory';
import type { MetricDraft, Repository } from './types';
import { yearGoalDraftOf } from './yearGoals';

interface Started {
  repo: Repository;
  problems: () => Promise<Problem[]>;
}

const STARTS: [string, (origin: Origin) => Promise<Started>][] = [
  [
    'MemoryRepository',
    async (origin) => {
      const repo = new MemoryRepository({
        definitions: testRows(),
        settings: DEFAULT_SETTINGS,
        settingOptions: SETTING_OPTIONS,
        profileId: TEST_PROFILE,
        origin,
      });
      return { repo, problems: async () => checkRows(repo.rows()) };
    },
  ],
  [
    'LocalRepository',
    async (origin) => {
      const db = await memoryDriver();
      await openDatabase(db, origin);
      const { repo } = await localRepository(undefined, db);
      return { repo, problems: () => checkModel(db) };
    },
  ],
];

/** A new yes/no metric. */
const newDraft = (name: string): MetricDraft => ({
  metric: {
    name,
    short_name: null,
    icon: null,
    color: null,
    hint: null,
    category_id: null,
    priority: 'normal',
    better: 'higher',
    summary: null,
    in_records: 1,
  },
  firstDay: '2026-12-01',
  answer: answerWith({ type: 'bool' }),
  levels: [],
  goal: null,
});

for (const [name, start] of STARTS) {
  describe(name + ' keeps the contract of the origin', () => {
    test('a new database stays new through settings, and becomes the user’s with the first metric', async () => {
      const { repo, problems } = await start('new');
      expect(await repo.getOrigin()).toBe('new');
      await repo.saveSettings({ language: 'es' });
      expect(await repo.getOrigin()).toBe('new');
      await repo.createMetric(newDraft('First'));
      expect(await repo.getOrigin()).toBe('user');
      expect(await problems()).toEqual([]);
    });

    test('a refused metric leaves it new: the mark is in the create’s own transaction', async () => {
      const { repo, problems } = await start('new');
      await expect(repo.createMetric(newDraft(''))).rejects.toBeInstanceOf(MetricRefused);
      expect(await repo.getOrigin()).toBe('new');
      expect(await problems()).toEqual([]);
    });

    test('the first event makes it the user’s too', async () => {
      const { repo, problems } = await start('new');
      await repo.createEvent({ day: '2026-12-01', title: 'Moved', text: '', tags: [] });
      expect(await repo.getOrigin()).toBe('user');
      expect(await problems()).toEqual([]);
    });

    test('and so does the first year goal: a log of goals alone is no empty one, for the import to replace', async () => {
      const { repo, problems } = await start('new');
      const goal = { ...yearGoalDraftOf({ ...yearGoal('sum', { target: 12, last_day: null }), tag: null }) };
      await expect(repo.createYearGoal({ ...goal, goal: { ...goal.goal, name: '' } })).rejects.toThrow('name');
      expect(await repo.getOrigin()).toBe('new');
      await repo.createYearGoal(goal);
      expect(await repo.getOrigin()).toBe('user');
      expect(await problems()).toEqual([]);
    });

    test('the demo stays the demo, and the user’s stays theirs, whatever is created', async () => {
      for (const origin of ['demo', 'user'] as const) {
        const { repo, problems } = await start(origin);
        await repo.createMetric(newDraft('Added'));
        await repo.createEvent({ day: '2026-12-01', title: 'Moved', text: '', tags: [] });
        expect(await repo.getOrigin()).toBe(origin);
        expect(await problems()).toEqual([]);
      }
    });
  });
}
