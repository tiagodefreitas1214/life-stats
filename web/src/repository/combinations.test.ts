// What no single step tested (step 5.14), run on the fake and on LocalRepository: a paused metric that is in a list,
// is important and has a cue, through its category's archive and back; a deleted category with a paused metric,
// restored once the pause has ended; and edits, undos, pauses, archives, deletes and restores in a random order (a
// fixed seed). No logged value ever changes, and checkRows / checkModel are clean after every write. The suite is in
// this test file, not in a helper module: see contract.test.ts.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Row } from '../db/driver';
import { cueOf, pausedOn, type MetricDef } from '../metrics/defs';
import { fakeToday } from '../testing/clock';
import { categoryId, metricId } from '../testing/local';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { draftOf } from './edit';
import type { Repository } from './types';

const id = metricId;
const TODAY = '2026-12-16';
const LOGGED_DAYS = ['2026-12-10', '2026-12-12', '2026-12-14', '2026-12-15'];

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name + ' keeps every rule when the steps meet', () => {
    let subject: Subject;
    let repo: Repository;
    let logged: Row[];

    async function write<T>(action: () => Promise<T>): Promise<T> {
      const result = await action();
      expect(await subject.problems()).toEqual([]);
      return result;
    }
    const live = async (key: string) => (await repo.getDefinitions()).metrics.find((d) => d.metric.id === id(key));
    const livePauses = (def: MetricDef) =>
      def.pauses.filter((p) => p.deleted_at === null).map((p) => [p.from_day, p.to_day]);
    /** Energy as the editor would save it, important and after Happiness. */
    async function importantAfterHappiness() {
      const energy = (await live('energy'))!;
      const draft = draftOf(energy);
      await write(() =>
        repo.editMetric(
          id('energy'),
          { ...draft, metric: { ...draft.metric, priority: 'high' }, after: id('happy') },
          { from: TODAY },
        ),
      );
    }

    beforeEach(async () => {
      fakeToday(TODAY);
      subject = await makeRepository();
      repo = subject.repo;
      for (const day of LOGGED_DAYS)
        await repo.saveValues(day, { [id('energy')]: { value: 6 }, [id('happy')]: { value: 7 } });
      logged = await subject.logged();
    });

    afterEach(async () => {
      expect(await subject.problems()).toEqual([]);
      expect(await subject.logged(), 'no step touches a logged value').toEqual(logged);
    });

    test('a paused, important metric in a list, with a cue, keeps all of it through its category archived and back', async () => {
      const list = await write(() => repo.createList({ name: 'Evening', metrics: [id('happy'), id('energy')] }));
      await importantAfterHappiness();
      await write(() => repo.pause({ metric: id('energy') }, '2026-12-12', null));
      const before = (await live('energy'))!;

      await write(() => repo.setCategoryArchived(categoryId('mood'), true));
      const archived = (await repo.getDefinitions()).metrics.find((d) => d.metric.id === id('energy'))!;
      expect(archived.metric.state).toBe('archived');
      expect(cueOf(archived)).toBe(id('happy')); // the row stays; the Log hides it while archived

      await write(() => repo.setCategoryArchived(categoryId('mood'), false));
      const back = (await live('energy'))!;
      expect(back.metric.state).toBe('active');
      expect(back.metric.priority).toBe('high');
      expect(cueOf(back)).toBe(id('happy'));
      expect(livePauses(back)).toEqual(livePauses(before));
      expect(livePauses(back)).toEqual([['2026-12-12', null]]);
      expect(pausedOn(back, TODAY)).toBe(true);
      const lists = (await repo.getDefinitions()).lists;
      expect(lists.find((l) => l.list.id === list.list.id)?.metrics).toEqual([id('happy'), id('energy')]);
      expect((await repo.getHistory(id('energy'))).map((c) => c.kind).slice(0, 3)).toEqual([
        'unarchive',
        'archive',
        'pause',
      ]);
    });

    test('a deleted category with a paused metric, restored after the pause ended: the pause is as it was', async () => {
      await write(() => repo.pause({ metric: id('happy') }, '2026-12-14', '2026-12-17'));
      await write(() => repo.deleteCategory(categoryId('mood'), 'Mood'));
      expect(await live('happy')).toBeUndefined();

      fakeToday('2026-12-20'); // the pause ended on the 17th; the erase is due on the 23rd
      expect(await repo.eraseDue(new Date(2026, 11, 20, 12))).toEqual([]);
      await write(() => repo.restoreCategory(categoryId('mood')));
      const happy = (await live('happy'))!;
      expect(happy.metric.state).toBe('active');
      expect(livePauses(happy)).toEqual([['2026-12-14', '2026-12-17']]);
      expect(pausedOn(happy, '2026-12-15')).toBe(true);
      expect(pausedOn(happy, '2026-12-20')).toBe(false);
      for (const key of ['energy', 'anger', 'read']) expect((await live(key))?.metric.state).toBe('active');
    });

    test('edits, undos, pauses, archives, deletes and restores in a random order change no logged value', async () => {
      let seed = 20261223;
      const next = () => {
        seed = (seed * 1103515245 + 12345) % 2 ** 31;
        return seed / 2 ** 31;
      };
      const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!;
      const KEYS = ['sleep', 'gym', 'coffee', 'screen', 'happy', 'energy', 'anger', 'read'];
      const DAYS = ['2026-12-01', '2026-12-09', '2026-12-13', TODAY];
      const nameOf = async (key: string) =>
        (await live(key))?.metric.name ??
        (await repo.getDefinitions()).deleted.find((d) => d.def.metric.id === id(key))?.def.metric.name ??
        '';

      const steps: [string, () => Promise<unknown>][] = [
        [
          'rename',
          async () => {
            const key = pick(KEYS);
            const def = await live(key);
            if (!def) return;
            const draft = draftOf(def);
            await repo.editMetric(
              id(key),
              { ...draft, metric: { ...draft.metric, name: def.metric.name + ' x' } },
              { from: pick(DAYS) },
            );
          },
        ],
        [
          'important',
          async () => {
            const key = pick(KEYS);
            const def = await live(key);
            if (!def) return;
            const draft = draftOf(def);
            const priority = def.metric.priority === 'high' ? 'normal' : 'high';
            await repo.editMetric(id(key), { ...draft, metric: { ...draft.metric, priority } }, { from: TODAY });
          },
        ],
        [
          'undo',
          async () => {
            const key = pick(KEYS);
            if (!(await live(key))) return;
            const [newest] = await repo.getHistory(id(key));
            if (newest) await repo.undoChange(newest.id);
          },
        ],
        ['pause', () => repo.pause({ metric: id(pick(KEYS)) }, pick(DAYS), pick([null, '2026-12-20']))],
        ['pause a category', () => repo.pause({ category: categoryId(pick(['body', 'mood'])) }, pick(DAYS), null)],
        ['resume', () => repo.resume({ metric: id(pick(KEYS)) })],
        ['archive', () => repo.setArchived(id(pick(KEYS)), true)],
        ['unarchive', () => repo.setArchived(id(pick(KEYS)), false)],
        ['archive a category', () => repo.setCategoryArchived(categoryId(pick(['body', 'mood'])), next() < 0.5)],
        [
          'delete',
          async () => {
            const key = pick(KEYS);
            await repo.deleteMetric(id(key), await nameOf(key));
          },
        ],
        ['restore', () => repo.restoreMetric(id(pick(KEYS)))],
        [
          'delete a category',
          async () => {
            const key = pick(['body', 'mood']);
            const row = (await repo.getDefinitions()).categories.find((c) => c.id === categoryId(key));
            if (row) await repo.deleteCategory(row.id, row.name);
          },
        ],
        ['restore a category', () => repo.restoreCategory(categoryId(pick(['body', 'mood'])))],
        [
          'move',
          async () => {
            // Into a category, before one of its metrics or at its end, as a drop on the page asks.
            const to = categoryId(pick(['body', 'mood']));
            const there = (await repo.getDefinitions()).metrics.filter((d) => d.metric.category_id === to);
            await repo.moveMetric(id(pick(KEYS)), pick([null, ...there.map((d) => d.metric.id)]), to);
          },
        ],
      ];

      const done: string[] = [];
      const refused: string[] = [];
      for (let i = 0; i < 120; i++) {
        const [what, step] = pick(steps);
        try {
          await step();
          done.push(what);
        } catch (e) {
          // A refusal (a metric deleted or archived, an undo a later change built on) writes nothing and says why
          // in plain words; a programming error, or one from the database's own rules, is a bug.
          const said = `${what}, step ${i}: ${String(e)}`;
          expect(e, said).toBeInstanceOf(Error);
          for (const bug of [TypeError, RangeError, ReferenceError]) expect(e, said).not.toBeInstanceOf(bug);
          expect((e as Error).message, said).not.toMatch(/constraint|sqlite|undefined|\bnull\b|NaN/i);
          refused.push(what);
        }
        expect(await subject.problems(), `${what}, step ${i}`).toEqual([]);
        expect(await subject.logged(), `${what}, step ${i}`).toEqual(logged);
      }
      expect(new Set(done).size, 'most kinds of step ran').toBeGreaterThan(10);
      expect(done.length, `refused: ${refused.join(', ')}`).toBeGreaterThan(refused.length);
    });
  });
}
