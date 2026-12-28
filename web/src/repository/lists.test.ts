// What every Repository does with lists (step 5.9c), run on the fake and on LocalRepository: a list is the user's own
// selection of metrics, in their order; making, changing, moving, deleting and restoring one never touches a metric.
// A deleted metric keeps its place, which comes back when it is restored, and goes when it is erased. The Log's list,
// `logList`, is 'all' or a live list. After every write the rows underneath pass checkRows / checkModel, and nothing
// logged changes. The suite is in this test file, not in a helper module: see contract.test.ts.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Row } from '../db/driver';
import { metricId } from '../testing/local';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { MetricRefused } from './edit';
import type { Repository } from './types';

const id = metricId;
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000);

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name + ' keeps the contract of lists', () => {
    let subject: Subject;
    let repo: Repository;
    let logged: Row[];

    /** A write, then the rows underneath checked: every write keeps the model's rules. */
    async function write<T>(action: () => Promise<T>): Promise<T> {
      const result = await action();
      expect(await subject.problems()).toEqual([]);
      return result;
    }
    /** The refusal's codes and fields; nothing was written then. */
    async function refused(action: () => Promise<unknown>): Promise<string[]> {
      const before = await repo.getDefinitions();
      try {
        await action();
      } catch (e) {
        if (!(e instanceof MetricRefused)) throw e;
        expect(await repo.getDefinitions()).toEqual(before);
        return e.issues.map((i) => `${i.field} ${i.code}`);
      }
      throw new Error('it was not refused');
    }
    const lists = async () => (await repo.getDefinitions()).lists.map((l) => [l.list.name, l.metrics]);
    const metrics = async () => (await repo.getDefinitions()).metrics;

    beforeEach(async () => {
      subject = await makeRepository();
      repo = subject.repo;
      await repo.saveValues('2026-12-01', { [id('sleep')]: { value: 7 }, [id('happy')]: { value: 4 } });
      logged = await subject.logged();
    });

    afterEach(async () => {
      expect(await subject.problems()).toEqual([]);
      expect(await subject.logged(), 'nothing logged changes').toEqual(logged);
    });

    test('a list is made with its metrics in their order, at the end; no metric changes and nothing is History', async () => {
      const before = await metrics();
      const morning = await write(() =>
        repo.createList({ name: '  Morning ', metrics: [id('sleep'), id('happy'), id('gym')] }),
      );
      expect(morning.list.name).toBe('Morning');
      expect(morning.metrics).toEqual([id('sleep'), id('happy'), id('gym')]);
      await write(() => repo.createList({ name: 'Gym day', metrics: [id('gym')] }));
      expect(await lists()).toEqual([
        ['Morning', [id('sleep'), id('happy'), id('gym')]],
        ['Gym day', [id('gym')]],
      ]);
      expect(await metrics()).toEqual(before);
      expect(await repo.getHistory(id('gym'))).toEqual([]); // a list's change is no metric's History
    });

    test('a list needs a name of its own, each metric once, and live metrics only; nothing is written otherwise', async () => {
      await write(() => repo.createList({ name: 'Morning', metrics: [] }));
      expect(await refused(() => repo.createList({ name: ' ', metrics: [] }))).toEqual(['name issue.listName']);
      expect(await refused(() => repo.createList({ name: 'MORNING ', metrics: [] }))).toEqual([
        'name issue.listSameName',
      ]);
      expect(await refused(() => repo.createList({ name: 'Evening', metrics: [id('gym'), id('gym')] }))).toEqual([
        'metrics issue.listTwice',
      ]);
      await write(() => repo.deleteMetric(id('gym')));
      expect(await refused(() => repo.createList({ name: 'Evening', metrics: [id('gym')] }))).toEqual([
        'metrics issue.listMetricGone',
      ]);
      expect(await refused(() => repo.createList({ name: 'Evening', metrics: ['no-such-metric'] }))).toEqual([
        'metrics issue.listMetricGone',
      ]);
    });

    test('an edit renames, reorders, adds and takes out, sent whole; a moved list keeps its metrics', async () => {
      const morning = await write(() => repo.createList({ name: 'Morning', metrics: [id('sleep'), id('happy')] }));
      const gym = await write(() => repo.createList({ name: 'Gym day', metrics: [id('gym')] }));
      const before = await metrics();
      const edited = await write(() =>
        repo.editList(morning.list.id, { name: 'Mornings', metrics: [id('gym'), id('sleep')] }),
      );
      expect(edited.metrics).toEqual([id('gym'), id('sleep')]);
      // Happy back at the end: its place comes back, not a second one.
      await write(() =>
        repo.editList(morning.list.id, { name: 'Mornings', metrics: [id('gym'), id('sleep'), id('happy')] }),
      );
      expect(await refused(() => repo.editList(morning.list.id, { name: 'gym DAY', metrics: [] }))).toEqual([
        'name issue.listSameName',
      ]);
      await write(() => repo.moveList(gym.list.id, morning.list.id));
      expect(await lists()).toEqual([
        ['Gym day', [id('gym')]],
        ['Mornings', [id('gym'), id('sleep'), id('happy')]],
      ]);
      expect(await metrics()).toEqual(before);
    });

    test('a deleted list keeps its metrics for the Undo, and comes back where it was unless its name was taken', async () => {
      const morning = await write(() => repo.createList({ name: 'Morning', metrics: [id('sleep'), id('happy')] }));
      await write(() => repo.createList({ name: 'Gym day', metrics: [id('gym')] }));
      const before = await metrics();
      await write(() => repo.setListDeleted(morning.list.id, true));
      expect(await lists()).toEqual([['Gym day', [id('gym')]]]);
      await write(() => repo.setListDeleted(morning.list.id, false));
      expect(await lists()).toEqual([
        ['Morning', [id('sleep'), id('happy')]],
        ['Gym day', [id('gym')]],
      ]);
      expect(await metrics()).toEqual(before);
      await write(() => repo.setListDeleted(morning.list.id, true));
      await write(() => repo.createList({ name: 'morning', metrics: [] }));
      expect(await refused(() => repo.setListDeleted(morning.list.id, false))).toEqual(['restore issue.listSameName']);
    });

    test('a deleted metric keeps its place: an edit leaves it, Restore brings it back there, and the erase takes it', async () => {
      const morning = await write(() =>
        repo.createList({ name: 'Morning', metrics: [id('sleep'), id('gym'), id('happy')] }),
      );
      expect((await repo.deleteSummary({ metric: id('gym') })).lists).toBe(1);
      await write(() => repo.deleteMetric(id('gym')));
      expect(await lists()).toEqual([['Morning', [id('sleep'), id('happy')]]]);
      await write(() => repo.editList(morning.list.id, { name: 'Morning', metrics: [id('happy'), id('sleep')] }));
      await write(() => repo.restoreMetric(id('gym')));
      expect((await lists())[0]![1]).toEqual([id('happy'), id('sleep'), id('gym')]); // after Sleep, as it was
      await write(() => repo.deleteMetric(id('gym')));
      expect(await write(() => repo.eraseDue(inDays(8)))).toEqual([id('gym')]);
      expect(await subject.naming(id('gym'))).not.toContain('list_metrics');
      expect(await lists()).toEqual([['Morning', [id('happy'), id('sleep')]]]);
    });

    test('deleted ones come back between the same metrics after an edit that takes one out and adds another', async () => {
      const [sleep, gym, happy, coffee, anger] = ['sleep', 'gym', 'happy', 'coffee', 'anger'].map(id) as [
        string,
        string,
        string,
        string,
        string,
      ];
      const morning = await write(() => repo.createList({ name: 'Morning', metrics: [sleep, gym, happy, coffee] }));
      await write(() => repo.deleteMetric(sleep, 'Sleep'));
      await write(() => repo.deleteMetric(happy, 'Happiness'));
      await write(() => repo.editList(morning.list.id, { name: 'Morning', metrics: [gym, coffee, anger] }));
      await write(() => repo.editList(morning.list.id, { name: 'Early', metrics: [coffee, anger] }));
      for (const gone of [happy, sleep]) await write(() => repo.restoreMetric(gone));
      expect(await lists()).toEqual([['Early', [sleep, happy, coffee, anger]]]);
    });

    test('an archived metric stays in its lists', async () => {
      await write(() => repo.createList({ name: 'Morning', metrics: [id('sleep'), id('gym')] }));
      await write(() => repo.setArchived(id('gym'), true));
      expect(await lists()).toEqual([['Morning', [id('sleep'), id('gym')]]]);
    });

    test('the Log’s list is "all" or a live list: one deleted reads as "all", and is back with its Undo', async () => {
      expect((await repo.getSettings()).logList).toBe('all');
      const morning = await write(() => repo.createList({ name: 'Morning', metrics: [id('sleep')] }));
      expect((await write(() => repo.saveSettings({ logList: morning.list.id }))).logList).toBe(morning.list.id);
      await expect(repo.saveSettings({ logList: 'no-such-list' })).rejects.toThrow('logList must be "all"');
      await write(() => repo.setListDeleted(morning.list.id, true));
      expect((await repo.getSettings()).logList).toBe('all');
      await expect(repo.saveSettings({ logList: morning.list.id })).rejects.toThrow('logList must be "all"');
      await write(() => repo.setListDeleted(morning.list.id, false));
      expect((await repo.getSettings()).logList).toBe(morning.list.id);
      expect((await write(() => repo.saveSettings({ logList: 'all' }))).logList).toBe('all');
    });
  });
}
