// What every Repository does with categories (step 5.9a), run on the fake and on LocalRepository: create, rename,
// recolour and move them, "Other" included; delete an empty one at once and restore it; its erase after 7 days; and a
// category made with a metric on screen 4, in the same transaction. After every write the rows underneath pass
// checkRows / checkModel, and no logged value or +1 row has changed. The suite is in this test file, not in a helper
// module: see contract.test.ts.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Row } from '../db/driver';
import { newId } from '../model/ids';
import { categoryId, metricId } from '../testing/local';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { CategoryRefused } from './categories';
import { draftOf } from './edit';
import type { MetricDraft, Repository } from './types';

const id = metricId;
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000);

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name + ' keeps the categories contract', () => {
    let subject: Subject;
    let repo: Repository;
    let logged: Row[];

    /** A write, then the rows underneath checked: every write keeps the model's rules. */
    async function write<T>(action: () => Promise<T>): Promise<T> {
      const result = await action();
      expect(await subject.problems()).toEqual([]);
      return result;
    }
    /** The live categories' names in their order ("" for "Other" with no name of its own). */
    const names = async () => (await repo.getDefinitions()).categories.map((c) => c.name);
    const other = async () => (await repo.getDefinitions()).categories.find((c) => c.key === 'other')!;
    /** The refusal's codes, or [] when it was not refused; nothing was written then. */
    async function refused(action: () => Promise<unknown>): Promise<string[]> {
      const before = await repo.getDefinitions();
      try {
        await action();
        return [];
      } catch (e) {
        if (!(e instanceof CategoryRefused)) throw e;
        expect(await repo.getDefinitions()).toEqual(before);
        return e.issues.map((i) => i.code);
      }
    }
    /** A metric's draft put in another category. */
    const movedTo = async (key: string, category: string | null): Promise<MetricDraft> => {
      const def = (await repo.getDefinitions()).metrics.find((m) => m.metric.id === id(key))!;
      const draft = draftOf(def);
      return { ...draft, metric: { ...draft.metric, category_id: category } };
    };

    beforeEach(async () => {
      subject = await makeRepository();
      repo = subject.repo;
      await repo.saveValues('2026-12-01', { [id('sleep')]: { value: 7 }, [id('happy')]: { value: 4 } });
      logged = await subject.logged();
    });

    afterEach(async () => {
      expect(await subject.problems()).toEqual([]);
      expect(await subject.logged(), 'no change of a category touches a logged value').toEqual(logged);
    });

    test('a new one goes before "Other", trimmed, with its colour; "Other" stays last', async () => {
      const work = await write(() => repo.createCategory({ name: '  Work ', color: 'teal' }));
      expect(work).toMatchObject({ name: 'Work', color: 'teal', key: null, deleted_at: null });
      expect(await names()).toEqual(['Body', 'Mood', 'Work', '']);
      await write(() => repo.createCategory({ name: 'Home', color: null }));
      expect(await names()).toEqual(['Body', 'Mood', 'Work', 'Home', '']);
    });

    test('a name is needed, unlike any other live category’s, case and spaces aside; a colour is a token', async () => {
      expect(await refused(() => repo.createCategory({ name: '  ', color: null }))).toEqual(['issue.categoryName']);
      expect(await refused(() => repo.createCategory({ name: ' mood', color: null }))).toEqual([
        'issue.categorySameName',
      ]);
      expect(await refused(() => repo.createCategory({ name: 'Work', color: '#336699' }))).toEqual([
        'issue.colorFormat',
      ]);
      expect(await refused(() => repo.createCategory({ name: 'x'.repeat(61), color: null }))).toEqual([
        'issue.nameLength',
      ]);
      // Its own name, in other letters, is no clash.
      await write(() => repo.editCategory(categoryId('mood'), { name: 'MOOD', color: null }));
      expect(await names()).toEqual(['Body', 'MOOD', '']);
    });

    test('rename and recolour; "Other" too, whose empty name gives back the page’s word', async () => {
      const body = await write(() => repo.editCategory(categoryId('body'), { name: 'Health', color: 'green' }));
      expect(body).toMatchObject({ name: 'Health', color: 'green' });
      expect(await refused(() => repo.editCategory(categoryId('body'), { name: '', color: null }))).toEqual([
        'issue.categoryName',
      ]);
      const o = await other();
      await write(() => repo.editCategory(o.id, { name: 'Misc', color: 'gold' }));
      expect(await other()).toMatchObject({ name: 'Misc', color: 'gold', key: 'other', id: o.id });
      await write(() => repo.editCategory(o.id, { name: ' ', color: null }));
      expect(await other()).toMatchObject({ name: '', color: null });
    });

    test('move one before another, or to the end; "Other" moves too', async () => {
      const work = await write(() => repo.createCategory({ name: 'Work', color: null }));
      await write(() => repo.moveCategory(work.id, categoryId('body')));
      expect(await names()).toEqual(['Work', 'Body', 'Mood', '']);
      const o = (await other()).id;
      await write(() => repo.moveCategory(o, work.id));
      expect(await names()).toEqual(['', 'Work', 'Body', 'Mood']);
      await write(() => repo.moveCategory(work.id, null));
      expect(await names()).toEqual(['', 'Body', 'Mood', 'Work']);
      // A new one now goes at the end: "Other" is no longer last.
      await write(() => repo.createCategory({ name: 'Home', color: null }));
      expect(await names()).toEqual(['', 'Body', 'Mood', 'Work', 'Home']);
      await expect(repo.moveCategory('no-such-category', null)).rejects.toThrow('no such category');
    });

    test('an empty one is deleted at once and restored where it was; one holding a metric, or "Other", is not', async () => {
      const work = await write(() => repo.createCategory({ name: 'Work', color: 'teal' }));
      await write(() => repo.deleteCategory(work.id));
      expect(await names()).toEqual(['Body', 'Mood', '']);
      // Deleting again changes nothing.
      await write(() => repo.deleteCategory(work.id));
      // Its name is free while it is deleted; restoring it is then refused, with why.
      const twin = await write(() => repo.createCategory({ name: 'work', color: null }));
      expect(await refused(() => repo.restoreCategory(work.id))).toEqual(['issue.categorySameName']);
      await write(() => repo.deleteCategory(twin.id));
      expect(await write(() => repo.restoreCategory(work.id))).toMatchObject({ name: 'Work', deleted_at: null });
      expect(await names()).toEqual(['Body', 'Mood', 'Work', '']);

      expect(await refused(() => repo.deleteCategory(categoryId('mood')))).toEqual(['issue.categoryHolds']);
      const otherId = (await other()).id;
      expect(await refused(() => repo.deleteCategory(otherId))).toEqual(['issue.otherDelete']);
      // An archived metric still holds its category.
      const kept = await write(() => repo.createCategory({ name: 'Kept', color: null }));
      await write(async () => repo.editMetric(id('coffee'), await movedTo('coffee', kept.id), { from: '2026-12-01' }));
      await write(() => repo.setArchived(id('coffee'), true));
      expect(await refused(() => repo.deleteCategory(kept.id))).toEqual(['issue.categoryHolds']);
    });

    test('restored before its 7 days, nothing is erased; after them it goes, and a metric that named it is in "Other"', async () => {
      const work = await write(() => repo.createCategory({ name: 'Work', color: null }));
      await write(async () => repo.editMetric(id('gym'), await movedTo('gym', work.id), { from: '2026-12-01' }));
      await write(() => repo.setDeleted(id('gym'), true));
      await write(() => repo.deleteCategory(work.id));
      expect(await write(() => repo.eraseDue(inDays(6)))).toEqual([]);
      await write(() => repo.restoreCategory(work.id));
      expect(await write(() => repo.eraseDue(inDays(8)))).toEqual([]); // cancelled by the restore
      await write(() => repo.deleteCategory(work.id));
      expect(await write(() => repo.eraseDue(inDays(8)))).toEqual([work.id]);
      expect(await subject.naming(work.id)).toEqual(['erase_requests']);
      // The deleted metric lost its link: restored, it lands in "Other".
      const gym = await write(() => repo.setDeleted(id('gym'), false));
      expect(gym.metric.category_id).toBeNull();
      expect(await write(() => repo.eraseDue(inDays(9)))).toEqual([]); // done once
    });

    test('a category made on screen 4 is written with the metric, or neither is', async () => {
      const made = { id: newId(), name: 'Work', color: 'blue' };
      const draft = await movedTo('gym', made.id);
      const before = await repo.getDefinitions();
      // A name refused: neither the category nor the change.
      const clash = { ...draft, newCategory: { ...made, name: 'Body' } };
      await expect(repo.editMetric(id('gym'), clash, { from: '2026-12-01' })).rejects.toMatchObject({
        issues: [{ field: 'new_category', code: 'issue.categorySameName' }],
      });
      // A metric refused: neither either.
      const bad = { ...draft, metric: { ...draft.metric, name: '' }, newCategory: made };
      await expect(repo.editMetric(id('gym'), bad, { from: '2026-12-01' })).rejects.toThrow();
      // A category that is not the metric's.
      const elsewhere = { ...(await movedTo('gym', null)), newCategory: made };
      await expect(repo.editMetric(id('gym'), elsewhere, { from: '2026-12-01' })).rejects.toMatchObject({
        issues: [{ field: 'new_category', code: 'issue.categoryId' }],
      });
      expect(await repo.getDefinitions()).toEqual(before);

      const gym = await write(() =>
        repo.editMetric(id('gym'), { ...draft, newCategory: made }, { from: '2026-12-01' }),
      );
      expect(gym.metric.category_id).toBe(made.id);
      expect(await names()).toEqual(['Body', 'Mood', 'Work', '']);
      expect((await repo.getHistory(id('gym')))[0]?.fields).toEqual([
        { field: 'category_id', before: categoryId('body'), after: made.id },
      ]);

      const another = { id: newId(), name: 'Study', color: null };
      const created = await write(() =>
        repo.createMetric({
          ...draftOf(gym),
          metric: { ...draftOf(gym).metric, name: 'Lessons', category_id: another.id },
          newCategory: another,
        }),
      );
      expect(created.metric.category_id).toBe(another.id);
      expect(await names()).toEqual(['Body', 'Mood', 'Work', 'Study', '']);
    });
  });
}
