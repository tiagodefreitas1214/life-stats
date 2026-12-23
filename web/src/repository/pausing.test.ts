// What every Repository does when metrics are paused and resumed (step 5.11a), run on the fake and on
// LocalRepository: one transaction, one History entry per metric it changes, no value touched, and checkRows /
// checkModel clean after every write. Today is 20 Dec 2026. The suite is in this test file, not in a helper module:
// see contract.test.ts.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Row } from '../db/driver';
import { pausedOn } from '../metrics/defs';
import { readDays } from '../metrics/reading';
import type { MetricPauseRow } from '../model/types';
import { fakeToday } from '../testing/clock';
import { TEST_DEFS } from '../testing/definitions';
import { memoryRepository } from '../testing/fixtures';
import { categoryId, localRepository, metricId } from '../testing/local';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { MetricRefused } from './edit';
import type { PauseResult, Repository } from './types';

const id = metricId;
const TODAY = '2026-12-20';
const span = (p: MetricPauseRow) => [p.from_day, p.to_day];
/** The test metrics with days that start at 4 a.m., as the demo's do. */
const EARLY = { ...TEST_DEFS, dayStartsAtHour: 4 };

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name + ' keeps the contract of pausing', () => {
    let subject: Subject;
    let repo: Repository;
    let logged: Row[];

    /** A write, then the rows underneath checked: every write keeps the model's rules. */
    async function write<T>(action: () => Promise<T>): Promise<T> {
      const result = await action();
      expect(await subject.problems()).toEqual([]);
      return result;
    }
    /** The message of a refusal; nothing was written then. */
    async function refusal(action: () => Promise<unknown>): Promise<string> {
      const before = await repo.getDefinitions();
      const error = await action().then(
        () => null,
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(Error);
      expect(await repo.getDefinitions()).toEqual(before);
      return (error as Error).message;
    }
    const def = async (key: string) => (await repo.getDefinitions()).metrics.find((d) => d.metric.id === id(key))!;
    const pauses = async (key: string) => (await def(key)).pauses.filter((p) => p.deleted_at === null).map(span);
    const kinds = async (key: string) => (await repo.getHistory(id(key))).map((c) => c.kind);

    beforeEach(async () => {
      fakeToday(TODAY);
      subject = await makeRepository();
      repo = subject.repo;
      // Sleep has a value before, during and after the days a test pauses (5 to 7 Dec).
      for (const day of ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'])
        await repo.saveValues(day, { [id('sleep')]: { value: 7 } });
      logged = await subject.logged();
    });

    afterEach(async () => {
      expect(await subject.problems()).toEqual([]);
      expect(await subject.logged(), 'no pause touches a logged value').toEqual(logged);
    });

    test('a past pause: one History entry, every value still read and counted, the days in it paused', async () => {
      const result = await write(() => repo.pause({ metric: id('sleep') }, '2026-12-05', '2026-12-07'));
      expect(result).toMatchObject({ changed: [id('sleep')], already: [] });
      expect(await pauses('sleep')).toEqual([['2026-12-05', '2026-12-07']]);
      const [entry] = await repo.getHistory(id('sleep'));
      expect(entry).toMatchObject({
        kind: 'pause',
        from: '2026-12-05',
        fields: [{ field: 'pause', before: null, after: { from: '2026-12-05', to: '2026-12-07' } }],
      });
      const sleep = await def('sleep');
      const log = new Map((await repo.getLog()).map((d) => [d.day, { value: d.values[id('sleep')] }]));
      const days = readDays(sleep, '2026-12-04', '2026-12-08', log, TODAY);
      expect(days.map((r) => [r.kind, r.counts, r.paused])).toEqual([
        ['logged', true, false],
        ['logged', true, true],
        ['logged', true, true],
        ['logged', true, true],
        ['logged', true, false],
      ]);
    });

    test('a pause starts today or before, ends on or after its start, on real days; refused otherwise', async () => {
      expect(await refusal(() => repo.pause({ metric: id('sleep') }, '2026-12-21', null))).toMatch(
        /today or on a past/,
      );
      expect(await refusal(() => repo.pause({ metric: id('sleep') }, '2026-12-10', '2026-12-09'))).toMatch(
        /on or after/,
      );
      expect(await refusal(() => repo.pause({ metric: id('sleep') }, '2026-02-30', null))).toMatch(/real date/);
      // Its end may be a later day.
      await write(() => repo.pause({ metric: id('sleep') }, TODAY, '2027-01-05'));
      expect(await pauses('sleep')).toEqual([[TODAY, '2027-01-05']]);
    });

    test('an archived metric is not paused; a category pauses its active metrics; everything, every active one', async () => {
      await write(() => repo.setArchived(id('screen'), true));
      expect(await refusal(() => repo.pause({ metric: id('screen') }, TODAY, null))).toMatch(/archived/);
      await write(() => repo.pause({ metric: id('sleep') }, '2026-12-10', null));
      const body = await write(() => repo.pause({ category: categoryId('body') }, '2026-12-15', null));
      // Sleep is already paused then, and stays as it was; Screen time is archived.
      expect(body.changed).toEqual([id('gym'), id('coffee')]);
      expect(body.already).toEqual([id('sleep')]);
      expect(await pauses('sleep')).toEqual([['2026-12-10', null]]);
      const all = await write(() => repo.pause({ everything: true }, TODAY, '2026-12-31'));
      expect(all.changed.sort()).toEqual([id('happy'), id('energy'), id('anger'), id('read')].sort());
      expect(all.already.sort()).toEqual([id('sleep'), id('gym'), id('coffee')].sort());
      expect(await kinds('gym')).toEqual(['pause']);
    });

    test('resume: yesterday ends the pause; one begun today goes whole; one not paused today is left as it is', async () => {
      await write(() => repo.pause({ metric: id('sleep') }, '2026-12-10', null));
      await write(() => repo.pause({ metric: id('gym') }, TODAY, '2026-12-28'));
      await write(() => repo.pause({ metric: id('coffee') }, '2026-12-01', '2026-12-03'));
      const result = await write(() => repo.resume({ category: categoryId('body') }));
      expect(result.changed).toEqual([id('sleep'), id('gym')]);
      expect(result.already).toEqual([id('coffee'), id('screen')]);
      expect(await pauses('sleep')).toEqual([['2026-12-10', '2026-12-19']]);
      expect(await pauses('gym')).toEqual([]);
      expect(await pauses('coffee')).toEqual([['2026-12-01', '2026-12-03']]);
      const [entry] = await repo.getHistory(id('sleep'));
      expect(entry).toMatchObject({
        kind: 'resume',
        fields: [
          { field: 'pause', before: { from: '2026-12-10', to: null }, after: { from: '2026-12-10', to: '2026-12-19' } },
        ],
      });
      // Resumed, today is asked for again.
      const sleep = await def('sleep');
      expect(readDays(sleep, TODAY, TODAY, new Map(), TODAY)[0]).toMatchObject({ kind: 'unanswered', paused: false });
    });

    test('the Undo after a pause takes it back; the Undo after a resume puts the end back', async () => {
      const paused = await write(() => repo.pause({ everything: true }, '2026-12-18', null));
      const undone = await write(() => repo.undoPause(paused));
      expect(undone.changed.sort()).toEqual(paused.changed.sort());
      for (const key of ['sleep', 'happy']) expect(await pauses(key)).toEqual([]);
      expect(await kinds('sleep')).toEqual(['resume', 'pause']);

      await write(() => repo.pause({ metric: id('sleep') }, '2026-12-10', null));
      const resumed = await write(() => repo.resume({ metric: id('sleep') }));
      expect(await pauses('sleep')).toEqual([['2026-12-10', '2026-12-19']]);
      const back: PauseResult = await write(() => repo.undoPause(resumed));
      expect(back.changed).toEqual([id('sleep')]);
      expect(await pauses('sleep')).toEqual([['2026-12-10', null]]);
      expect((await kinds('sleep'))[0]).toBe('pause');
    });

    test('a pause has no Undo in History: its opposite takes it back', async () => {
      await write(() => repo.pause({ metric: id('sleep') }, TODAY, null));
      const [entry] = await repo.getHistory(id('sleep'));
      const before = await repo.getDefinitions();
      const error = await repo.undoChange(entry!.id).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(MetricRefused);
      expect((error as MetricRefused).issues.map((i) => i.code)).toEqual(['issue.undoState']);
      expect(await repo.getDefinitions()).toEqual(before);
    });

    test('a pause made since on the same days is not overlapped by an Undo', async () => {
      await write(() => repo.pause({ metric: id('sleep') }, TODAY, null));
      const resumed = await write(() => repo.resume({ metric: id('sleep') }));
      await write(() => repo.pause({ metric: id('sleep') }, TODAY, '2026-12-25'));
      const back = await write(() => repo.undoPause(resumed));
      expect(back).toMatchObject({ changed: [], already: [id('sleep')] });
      expect(await pauses('sleep')).toEqual([[TODAY, '2026-12-25']]);
    });
  });
}

// Between midnight and the hour the user's day starts, today is still the day before, on the page and in the
// repository alike: a Resume then ends the pause before the page's today, not on it, and a pause from the page's
// today is not a day ahead of it. Found at 00:40 on 24 Dec, with the demo's day starting at 4.
for (const [name, start] of [
  ['MemoryRepository', async () => ({ repo: memoryRepository(EARLY) })],
  ['LocalRepository', async () => ({ repo: (await localRepository(EARLY)).repo })],
] as const) {
  describe(name + ' counts today from the hour the day starts', () => {
    test('at 1 a.m. with days starting at 4, a pause from today and a Resume leave today not paused', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 21, 1)); // 21 Dec, 01:00: the user's day is still the 20th
      const { repo } = await start();
      await repo.pause({ metric: id('sleep') }, '2026-12-20', null);
      const paused = (await repo.getDefinitions()).metrics.find((d) => d.metric.id === id('sleep'))!;
      expect(pausedOn(paused, '2026-12-20')).toBe(true);
      await repo.resume({ metric: id('sleep') });
      const resumed = (await repo.getDefinitions()).metrics.find((d) => d.metric.id === id('sleep'))!;
      expect(pausedOn(resumed, '2026-12-20'), 'Resume ends the pause before the user’s today').toBe(false);
      expect(resumed.pauses.filter((p) => p.deleted_at === null)).toEqual([]); // begun today: taken back whole
    });
  });
}
