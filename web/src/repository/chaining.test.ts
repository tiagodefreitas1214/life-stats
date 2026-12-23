// What every Repository does with a metric's cue (step 5.12, "After Coffee: Journal"), run on the fake and on
// LocalRepository: one row per metric, set, changed and removed by an edit with its History entry and its Undo; never
// the metric itself, never a circle, refused with the names and nothing written; a deleted or archived end keeps the
// row (hidden on the Log), a restore brings it back, an erase of either end removes it. checkRows / checkModel are
// clean after every write. The suite is in this test file, not in a helper module: see contract.test.ts.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Row } from '../db/driver';
import { cueOf } from '../metrics/defs';
import { fakeToday } from '../testing/clock';
import { categoryId, metricId } from '../testing/local';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { answerWith, draftOf, MetricRefused } from './edit';
import type { MetricDraft, Repository } from './types';

const id = metricId;
const TODAY = '2026-12-20';
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000);

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name + ' keeps the contract of chaining', () => {
    let subject: Subject;
    let repo: Repository;
    let logged: Row[];

    async function write<T>(action: () => Promise<T>): Promise<T> {
      const result = await action();
      expect(await subject.problems()).toEqual([]);
      return result;
    }
    /** The refusal's issues, as code and values; nothing was written then. */
    async function refused(action: () => Promise<unknown>) {
      const before = await repo.getDefinitions();
      const error = await action().then(
        () => null,
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(MetricRefused);
      expect(await repo.getDefinitions()).toEqual(before);
      return (error as MetricRefused).issues.map((i) => ({ field: i.field, code: i.code, values: i.values }));
    }
    const def = async (key: string) => (await repo.getDefinitions()).metrics.find((d) => d.metric.id === id(key))!;
    const cue = async (key: string) => cueOf(await def(key));
    /** The metric `key` made to come after `after` (or nothing), as the editor sends it. */
    const follow = async (key: string, after: string | null) =>
      repo.editMetric(id(key), { ...draftOf(await def(key)), after: after && id(after) }, { from: TODAY });

    beforeEach(async () => {
      fakeToday(TODAY);
      subject = await makeRepository();
      repo = subject.repo;
      await repo.saveValues('2026-12-10', { [id('sleep')]: { value: 7 } });
      logged = await subject.logged();
    });

    afterEach(async () => {
      expect(await subject.problems()).toEqual([]);
    });

    test('a cue is one row: set, changed and removed by an edit, each in History, and each undone', async () => {
      await write(() => follow('gym', 'sleep'));
      expect(await cue('gym')).toBe(id('sleep'));
      const [made] = await repo.getHistory(id('gym'));
      expect(made).toMatchObject({ kind: 'edit', fields: [{ field: 'after', before: null, after: id('sleep') }] });

      await write(() => follow('gym', 'coffee'));
      const gym = await def('gym');
      expect(gym.chains).toHaveLength(1);
      expect(cueOf(gym)).toBe(id('coffee'));
      const [changed] = await repo.getHistory(id('gym'));
      expect(changed!.fields).toEqual([{ field: 'after', before: id('sleep'), after: id('coffee') }]);
      await write(() => repo.undoChange(changed!.id));
      expect(await cue('gym')).toBe(id('sleep'));

      await write(() => follow('gym', null));
      expect(await cue('gym')).toBeNull();
      expect((await def('gym')).chains).toHaveLength(1); // the row stays, removed
      const [removed] = await repo.getHistory(id('gym'));
      await write(() => repo.undoChange(removed!.id));
      expect(await cue('gym')).toBe(id('sleep'));

      // An edit that doesn't say its cue keeps it.
      const rest: MetricDraft = draftOf(await def('gym'));
      delete rest.after;
      await write(() =>
        repo.editMetric(id('gym'), { ...rest, metric: { ...rest.metric, name: 'Gym!' } }, { from: TODAY }),
      );
      expect(await cue('gym')).toBe(id('sleep'));
      expect(await subject.logged(), 'no cue touches a logged value').toEqual(logged);
    });

    test('a new metric made with a cue writes its row in the same create', async () => {
      const draft: MetricDraft = {
        ...draftOf(await def('gym')),
        metric: { ...draftOf(await def('gym')).metric, name: 'Journal' },
        answer: answerWith({ type: 'bool' }),
        goal: null,
        after: id('coffee'),
      };
      const journal = await write(() => repo.createMetric(draft));
      expect(cueOf(journal)).toBe(id('coffee'));
      expect(
        await refused(() => repo.createMetric({ ...draft, metric: { ...draft.metric, name: 'J' }, after: 'x' })),
      ).toEqual([{ field: 'after', code: 'issue.afterGone', values: undefined }]);
    });

    test('a metric never comes after itself, and a circle is refused with the metrics on it named', async () => {
      expect(await refused(() => follow('gym', 'gym'))).toEqual([
        { field: 'after', code: 'issue.afterSelf', values: undefined },
      ]);
      await write(() => follow('gym', 'sleep'));
      expect(await refused(() => follow('sleep', 'gym'))).toEqual([
        { field: 'after', code: 'issue.afterCircle', values: { cue: 'Gym', name: 'Sleep' } },
      ]);
      await write(() => follow('coffee', 'gym'));
      // Coffee comes after Gym, which comes after Sleep.
      expect(await refused(() => follow('sleep', 'coffee'))).toEqual([
        { field: 'after', code: 'issue.afterCircleVia', values: { cue: 'Coffee', name: 'Sleep', via: 'Gym' } },
      ]);
      // Not a circle: two metrics after the same one.
      await write(() => follow('happy', 'gym'));
      expect(await cue('happy')).toBe(id('gym'));
    });

    test('a deleted end keeps the chain, hidden; Restore brings it back; the delete counts it', async () => {
      await write(() => follow('gym', 'sleep'));
      expect((await repo.deleteSummary({ metric: id('sleep') })).chains).toBe(1);
      expect((await repo.deleteSummary({ metric: id('gym') })).chains).toBe(1);
      expect((await repo.deleteSummary({ metric: id('coffee') })).chains).toBe(0);
      expect((await repo.deleteSummary({ category: categoryId('body') })).chains).toBe(1);

      await write(() => repo.deleteMetric(id('sleep'), 'Sleep'));
      expect(await cue('gym')).toBe(id('sleep'));
      // An edit of the follower keeps the hidden cue, and isn't refused for it.
      const kept = draftOf(await def('gym'));
      await write(() =>
        repo.editMetric(id('gym'), { ...kept, metric: { ...kept.metric, hint: 'Weights' } }, { from: TODAY }),
      );
      expect(await cue('gym')).toBe(id('sleep'));
      await write(() => repo.restoreMetric(id('sleep')));
      expect(await cue('gym')).toBe(id('sleep'));

      await write(() => repo.deleteMetric(id('gym')));
      const deleted = (await repo.getDefinitions()).deleted.find((d) => d.def.metric.id === id('gym'))!;
      expect(cueOf(deleted.def)).toBe(id('sleep'));
      await write(() => repo.restoreMetric(id('gym')));
      expect(await cue('gym')).toBe(id('sleep'));
    });

    test('archiving an end leaves the row as it is; erasing either end removes it', async () => {
      await write(() => follow('gym', 'sleep'));
      await write(() => follow('coffee', 'gym'));
      await write(() => repo.setArchived(id('sleep'), true));
      expect(await cue('gym')).toBe(id('sleep'));
      await write(() => repo.setArchived(id('sleep'), false));

      await write(() => repo.deleteMetric(id('sleep'), 'Sleep'));
      expect(await write(() => repo.eraseDue(inDays(8)))).toEqual([id('sleep')]);
      expect((await def('gym')).chains).toEqual([]);
      // Gym, the cue of Coffee, is still there: Coffee keeps its chain.
      expect(await cue('coffee')).toBe(id('gym'));
      await write(() => repo.deleteMetric(id('gym')));
      await write(() => repo.eraseDue(inDays(16)));
      expect((await def('coffee')).chains).toEqual([]);
    });
  });
}
