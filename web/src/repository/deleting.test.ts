// What every Repository does when a metric or a category is archived, deleted and brought back (step 5.9b, ADR
// 0019), run on the fake and on LocalRepository. A delete asks for the erase in the same transaction; with anything
// logged it needs the name typed as shown, with nothing logged it needs none. A category takes its metrics with it and
// brings back exactly those. After every write the rows underneath pass checkRows / checkModel, and no logged value or
// +1 row changes until an erase is carried out. The suite is in this test file, not in a helper module: see
// contract.test.ts.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Row } from '../db/driver';
import { TEST_START } from '../testing/definitions';
import { categoryId, metricId } from '../testing/local';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { MetricRefused, draftOf } from './edit';
import type { MetricDraft, Repository } from './types';

const id = metricId;
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000);

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name + ' keeps the contract of archiving and deleting', () => {
    let subject: Subject;
    let repo: Repository;
    let logged: Row[];

    /** A write, then the rows underneath checked: every write keeps the model's rules. */
    async function write<T>(action: () => Promise<T>): Promise<T> {
      const result = await action();
      expect(await subject.problems()).toEqual([]);
      return result;
    }
    /** The refusal's codes, or [] when it was not refused; nothing was written then. */
    async function refused(action: () => Promise<unknown>): Promise<string[]> {
      const before = await repo.getDefinitions();
      try {
        await action();
        return [];
      } catch (e) {
        if (!(e instanceof MetricRefused)) throw e;
        expect(await repo.getDefinitions()).toEqual(before);
        return e.issues.map((i) => i.code);
      }
    }
    const defs = () => repo.getDefinitions();
    const live = async () => (await defs()).metrics.map((d) => d.metric.id);
    const deleted = async () => (await defs()).deleted.map((d) => d.def.metric.id);
    const state = async (key: string) => (await defs()).metrics.find((d) => d.metric.id === id(key))?.metric.state;
    const kinds = async (key: string) => (await repo.getHistory(id(key))).map((c) => c.kind);
    const mood = categoryId('mood');

    beforeEach(async () => {
      subject = await makeRepository();
      repo = subject.repo;
      // Sleep (Body), and Happy and Energy (Mood) have values; Coffee has +1 taps; Gym, Screen time, Anger and
      // Reading have nothing logged.
      await repo.saveValues('2026-12-01', { [id('sleep')]: { value: 7 }, [id('happy')]: { value: 4 } });
      await repo.saveValues('2026-12-02', { [id('energy')]: { value: 3 }, [id('happy')]: { value: 6 } });
      const coffee = draftOf((await defs()).metrics.find((d) => d.metric.id === id('coffee'))!);
      const plusOne = { ...coffee.answer, input: 'increment' as const, increment: 1 };
      await repo.editMetric(id('coffee'), { ...coffee, answer: plusOne }, { from: TEST_START });
      await repo.tap('2026-12-02', id('coffee'));
      await repo.tap('2026-12-03', id('coffee'));
      logged = await subject.logged();
    });

    afterEach(async () => {
      expect(await subject.problems()).toEqual([]);
      expect(await subject.logged(), 'nothing logged changes unless an erase was carried out').toEqual(logged);
    });

    test('the summary counts what it counts: metrics, values, taps, days; nothing logged is said apart', async () => {
      expect(await repo.deleteSummary({ category: mood })).toEqual({
        metrics: 4,
        names: ['Happiness', 'Energy', 'Anger', 'Reading'],
        values: 3,
        taps: 0,
        days: 2,
        lists: 0,
        chains: 0,
        nothingLogged: false,
      });
      expect(await repo.deleteSummary({ metric: id('coffee') })).toMatchObject({ values: 0, taps: 2, days: 2 });
      expect(await repo.deleteSummary({ metric: id('gym') })).toMatchObject({ metrics: 1, nothingLogged: true });
      // A value cleared still counts as logged once: its row stays, deleted.
      await write(() => repo.saveValues('2026-12-04', { [id('gym')]: { value: 1 } }));
      await write(() => repo.saveValues('2026-12-04', { [id('gym')]: null }));
      logged = await subject.logged();
      expect(await repo.deleteSummary({ metric: id('gym') })).toMatchObject({ values: 0, nothingLogged: false });
    });

    test('with nothing ever logged, a metric is deleted with no name typed, and still waits its 7 days', async () => {
      const gone = await write(() => repo.deleteMetric(id('gym')));
      expect(gone.eraseDueAt).not.toBeNull();
      expect(await deleted()).toEqual([id('gym')]);
      expect(await write(() => repo.eraseDue(inDays(6)))).toEqual([]);
      await write(() => repo.restoreMetric(id('gym')));
      expect(await live()).toContain(id('gym'));
    });

    test('a category with nothing logged in it is deleted with its metrics, with no name typed', async () => {
      const work = await write(() => repo.createCategory({ name: 'Work', color: null }));
      await write(async () => repo.editMetric(id('gym'), await movedTo('gym', work.id), { from: '2026-12-01' }));
      const gone = await write(() => repo.deleteCategory(work.id));
      expect(gone).toMatchObject({ metrics: [id('gym')] });
      expect(gone.eraseDueAt).not.toBeNull();
      expect(await deleted()).toEqual([id('gym')]);
    });

    test('with something logged in it, a category needs its name typed as shown; nothing is written otherwise', async () => {
      expect(await refused(() => repo.deleteCategory(mood))).toEqual(['issue.deleteName']);
      expect(await refused(() => repo.deleteCategory(mood, 'mood'))).toEqual(['issue.deleteName']);
      expect(await refused(() => repo.deleteCategory(mood, 'Moo'))).toEqual(['issue.deleteName']);
      expect(await subject.naming(mood)).not.toContain('erase_requests');
    });

    test('and so does a metric: spaces in a row are one, as the page shows them, and capitals count', async () => {
      const sleep = draftOf((await defs()).metrics.find((d) => d.metric.id === id('sleep'))!);
      const metric = { ...sleep.metric, name: 'Night  sleep' };
      await write(() => repo.editMetric(id('sleep'), { ...sleep, metric }, { from: TEST_START }));
      for (const typed of [undefined, '', 'Night', 'night sleep', 'Nightsleep', 'Sleep'])
        expect(await refused(() => repo.deleteMetric(id('sleep'), typed)), typed).toEqual(['issue.deleteName']);
      expect(await deleted()).toEqual([]);
      await write(() => repo.deleteMetric(id('sleep'), ' Night sleep '));
      expect(await deleted()).toEqual([id('sleep')]);
    });

    test('a category deleted with its 4 metrics brings back those 4 on day 6, every value and History, and not one deleted before', async () => {
      await write(() => repo.deleteMetric(id('read'))); // deleted on its own first
      const before = await repo.getLog();
      const gone = await write(() => repo.deleteCategory(mood, ' Mood '));
      expect(gone.metrics).toEqual([id('happy'), id('energy'), id('anger')]);
      expect((await defs()).categories.map((c) => c.id)).not.toContain(mood);
      expect(await deleted()).toEqual(expect.arrayContaining([id('happy'), id('energy'), id('anger'), id('read')]));
      expect(await write(() => repo.eraseDue(inDays(6)))).toEqual([]);

      await write(() => repo.restoreCategory(mood));
      expect((await defs()).categories.map((c) => c.id)).toContain(mood);
      expect(await deleted()).toEqual([id('read')]);
      expect(await repo.getLog()).toEqual(before);
      expect(await kinds('happy')).toEqual(['restore', 'delete']);
      const [restore] = await repo.getHistory(id('happy'));
      expect(restore?.fields).toContainEqual({ field: 'with', before: mood, after: null });
      // Every erase it waited for is cancelled: day 8 takes only Reading, deleted on its own.
      expect(await write(() => repo.eraseDue(inDays(8)))).toEqual([id('read')]);
      logged = await subject.logged(); // Reading had nothing logged, so nothing went
    });

    test('after the 7 days a category and its metrics are erased, and the model is still whole', async () => {
      await write(() => repo.deleteCategory(mood, 'Mood'));
      const erased = await write(() => repo.eraseDue(inDays(8)));
      expect([...erased].sort()).toEqual([mood, id('happy'), id('energy'), id('anger'), id('read')].sort());
      logged = await subject.logged(); // their values are gone, as asked
      expect(logged.some((r) => [id('happy'), id('energy')].includes(String(r.metric_id)))).toBe(false);
      expect(await subject.naming(mood)).toEqual(['erase_requests']);
      expect(await subject.naming(id('happy'))).toEqual(['erase_requests']);
      expect((await defs()).deletedCategories).toEqual([]);
    });

    test('one metric restored from a deleted category comes back in "Other"; the rest still goes', async () => {
      await write(() => repo.deleteCategory(mood, 'Mood'));
      const happy = await write(() => repo.restoreMetric(id('happy')));
      expect(happy.metric).toMatchObject({ category_id: null, deleted_with: null, deleted_at: null });
      const [restore] = await repo.getHistory(id('happy'));
      expect(restore?.fields).toContainEqual({ field: 'category_id', before: mood, after: null });
      expect((await defs()).deletedCategories[0]?.metrics).toEqual([id('energy'), id('anger'), id('read')]);
      const erased = await write(() => repo.eraseDue(inDays(8)));
      expect(erased).not.toContain(id('happy'));
      expect(erased).toContain(mood);
      logged = await subject.logged(); // Energy's value went with it
      expect(await live()).toContain(id('happy'));
    });

    test('a category archived takes its active metrics; unarchived, exactly those come back', async () => {
      await write(() => repo.setArchived(id('anger'), true)); // archived on its own first
      await write(() => repo.setCategoryArchived(mood, true));
      expect((await defs()).categories.find((c) => c.id === mood)?.archived_at).not.toBeNull();
      expect(await state('happy')).toBe('archived');
      expect(await kinds('happy')).toEqual(['archive']);
      expect(await kinds('anger')).toEqual(['archive']); // not archived twice
      await write(() => repo.setCategoryArchived(mood, true)); // again: nothing
      expect(await kinds('happy')).toEqual(['archive']);

      await write(() => repo.setCategoryArchived(mood, false));
      expect(await state('happy')).toBe('active');
      expect(await state('read')).toBe('active');
      expect(await state('anger')).toBe('archived');
      expect(await kinds('happy')).toEqual(['unarchive', 'archive']);
    });

    test('one metric unarchived alone brings its category back with only itself; the others stay archived', async () => {
      await write(() => repo.setCategoryArchived(mood, true));
      await write(() => repo.setArchived(id('energy'), false));
      expect((await defs()).categories.find((c) => c.id === mood)?.archived_at).toBeNull();
      expect(await state('energy')).toBe('active');
      expect(await state('happy')).toBe('archived');
      // Archived again and back: the others are each on their own now, so they stay.
      await write(() => repo.setCategoryArchived(mood, true));
      await write(() => repo.setCategoryArchived(mood, false));
      expect(await state('energy')).toBe('active');
      expect(await state('happy')).toBe('archived');
    });

    test('an archived category deleted and restored comes back archived, with its metrics archived', async () => {
      await write(() => repo.setCategoryArchived(mood, true));
      await write(() => repo.deleteCategory(mood, 'Mood'));
      await write(() => repo.restoreCategory(mood));
      expect((await defs()).categories.find((c) => c.id === mood)?.archived_at).not.toBeNull();
      expect(await state('happy')).toBe('archived');
      await write(() => repo.setCategoryArchived(mood, false));
      expect(await state('happy')).toBe('active');
    });

    test('"Other" is never archived; no metric in use goes into an archived or deleted category', async () => {
      const other = (await defs()).categories.find((c) => c.key === 'other')!;
      expect(await refused(() => repo.setCategoryArchived(other.id, true))).toEqual(['issue.otherArchive']);
      const work = await write(() => repo.createCategory({ name: 'Work', color: null }));
      await write(() => repo.setCategoryArchived(work.id, true));
      expect(
        await refused(async () => repo.editMetric(id('gym'), await movedTo('gym', work.id), { from: '2026-12-01' })),
      ).toEqual(['issue.categoryArchived']);
      await write(() => repo.deleteCategory(work.id));
      expect(
        await refused(async () => repo.editMetric(id('gym'), await movedTo('gym', work.id), { from: '2026-12-01' })),
      ).toEqual(['issue.categoryGone']);
      await expect(repo.setCategoryArchived(work.id, false)).rejects.toThrow('no such category');
    });

    /** A metric's draft put in another category. */
    async function movedTo(key: string, category: string | null): Promise<MetricDraft> {
      const def = (await defs()).metrics.find((m) => m.metric.id === id(key))!;
      const draft = draftOf(def);
      return { ...draft, metric: { ...draft.metric, category_id: category } };
    }
  });
}
