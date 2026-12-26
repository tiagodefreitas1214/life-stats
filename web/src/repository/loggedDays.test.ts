// The days on which something was logged that same day (ADR 0021), what the logging streak counts, run on the fake and on
// LocalRepository: the first thing logged for the user's today adds the day, whatever it is; filling in or deleting a
// past day changes nothing; and taking everything back that same day removes it. After each write the rows underneath
// pass checkRows / checkModel, which hold each row's id to the one two devices would share. The suite is in this test
// file, not in a helper module: see contract.test.ts.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fakeToday } from '../testing/clock';
import { localRepository, metricId } from '../testing/local';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { draftOf } from './edit';
import type { Answer, Repository } from './types';

const id = metricId;
const n = (value: number): Answer => ({ value });
const [YESTERDAY, TODAY, TOMORROW] = ['2026-12-19', '2026-12-20', '2026-12-21'] as const;

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name + ' keeps the days logged that same day', () => {
    let subject: Subject;
    let repo: Repository;
    const days = () => repo.getSameDayLogs();

    beforeEach(async () => {
      fakeToday(TODAY);
      subject = await makeRepository();
      repo = subject.repo;
    });
    afterEach(async () => expect(await subject.problems()).toEqual([]));

    test('the first thing logged today counts the day; a second or a tenth changes nothing', async () => {
      expect(await days()).toEqual([]);
      await repo.saveValues(TODAY, { [id('sleep')]: n(7) });
      expect(await days()).toEqual([TODAY]);
      await repo.saveValues(TODAY, { [id('sleep')]: n(8), [id('gym')]: n(1) });
      await repo.saveValues(TODAY, { [id('sleep')]: n(8) });
      expect(await days()).toEqual([TODAY]);
    });

    test('any answer counts, a “no” pressed on purpose and the lowest level too', async () => {
      await repo.saveValues(TODAY, { [id('gym')]: n(0) });
      expect(await days()).toEqual([TODAY]);
      fakeToday(TOMORROW);
      const defs = await repo.getDefinitions();
      const none = defs.metrics.find((m) => m.metric.id === id('anger'))!.levels[0]!;
      await repo.saveValues(TOMORROW, { [id('anger')]: { level: none.id } });
      expect(await days()).toEqual([TODAY, TOMORROW]);
    });

    test('a +1 counts, and taking the only one back takes the day back; Clear too, and its Undo brings it back', async () => {
      const coffee = draftOf((await repo.getDefinitions()).metrics.find((m) => m.metric.id === id('coffee'))!);
      const answer = { ...coffee.answer, input: 'increment', increment: 1 } as const;
      await repo.editMetric(id('coffee'), { ...coffee, answer }, { from: coffee.firstDay });
      await repo.tap(TODAY, id('coffee'));
      await repo.tap(TODAY, id('coffee'));
      expect(await days()).toEqual([TODAY]);
      await repo.saveValues(TODAY, { [id('coffee')]: n(1) });
      expect(await days()).toEqual([TODAY]);
      await repo.saveValues(TODAY, { [id('coffee')]: n(0) });
      expect(await days()).toEqual([]);
      await repo.tap(YESTERDAY, id('coffee'));
      expect(await days()).toEqual([]);
      await repo.tap(TODAY, id('coffee'));
      const { cleared } = await repo.clearValue(TODAY, id('coffee'));
      expect(await days()).toEqual([]);
      await repo.undoClear(cleared!);
      expect(await days()).toEqual([TODAY]);
      const past = await repo.clearValue(YESTERDAY, id('coffee'));
      await repo.undoClear(past.cleared!);
      expect(await days()).toEqual([TODAY]);
    });

    test('skipping doesn’t count, nor a value the metric refuses', async () => {
      await repo.skip(TODAY, [id('sleep')]);
      await repo.skipDays([TODAY]);
      await expect(repo.saveValues(TODAY, { [id('gym')]: n(1), [id('sleep')]: n(99) })).rejects.toThrow('between');
      expect(await days()).toEqual([]);
    });

    test('filling in a past day counts for no day, and deleting one that counted keeps it', async () => {
      await repo.saveValues(YESTERDAY, { [id('sleep')]: n(7) });
      expect(await days()).toEqual([]);
      await repo.saveValues(TODAY, { [id('sleep')]: n(7) });
      fakeToday(TOMORROW);
      await repo.saveValues(TODAY, { [id('sleep')]: null });
      expect(await repo.getLog({ from: TODAY })).toEqual([]);
      expect(await days()).toEqual([TODAY]);
      await repo.saveValues(TODAY, { [id('sleep')]: n(6) });
      await repo.deleteDay(TODAY);
      expect(await days()).toEqual([TODAY]);
    });

    test('taking back everything that same day stops counting it, and logging again counts it again', async () => {
      await repo.saveValues(TODAY, { [id('sleep')]: n(7), [id('gym')]: n(1) });
      await repo.saveValues(TODAY, { [id('sleep')]: null });
      expect(await days()).toEqual([TODAY]); // the gym is still there
      await repo.saveValues(TODAY, { [id('gym')]: null });
      expect(await days()).toEqual([]);
      await repo.saveValues(TODAY, { [id('gym')]: n(1) });
      expect(await days()).toEqual([TODAY]);
      await repo.deleteDay(TODAY);
      expect(await days()).toEqual([]);
    });

    test('a value replaced and one cleared in the same save: the day still counts', async () => {
      await repo.saveValues(TODAY, { [id('sleep')]: n(7) });
      await repo.saveValues(TODAY, { [id('sleep')]: null, [id('happy')]: n(6) });
      expect(await days()).toEqual([TODAY]);
    });

    test('an archived metric’s value outlives the day’s deletion, so the day keeps counting', async () => {
      await repo.saveValues(TODAY, { [id('sleep')]: n(7), [id('gym')]: n(1) });
      await repo.setArchived(id('sleep'), true);
      await repo.deleteDay(TODAY);
      expect(await days()).toEqual([TODAY]);
    });

    test('the day is the user’s, from 4:00: at 3:59 a log is still the day before’s', async () => {
      vi.setSystemTime(new Date(2026, 11, 21, 3, 59));
      await repo.saveValues(TOMORROW, { [id('sleep')]: n(7) });
      expect(await days()).toEqual([]); // the calendar's date, not yet the user's day
      await repo.saveValues(TODAY, { [id('sleep')]: n(7) });
      expect(await days()).toEqual([TODAY]);
      vi.setSystemTime(new Date(2026, 11, 21, 4, 0));
      await repo.saveValues(TODAY, { [id('gym')]: n(1) });
      expect(await days()).toEqual([TODAY]);
      await repo.saveValues(TOMORROW, { [id('gym')]: n(1) });
      expect(await days()).toEqual([TODAY, TOMORROW]);
      // A whole day is skipped by the same clock: tomorrow, at 3:59, is still to come.
      vi.setSystemTime(new Date(2026, 11, 22, 3, 59));
      await expect(repo.skipDays(['2026-12-22'])).rejects.toThrow('still to come');
    });
  });
}

test('LocalRepository writes the value and the day’s row in one transaction', async () => {
  fakeToday(TODAY);
  const { repo, db } = await localRepository();
  const batch = vi.spyOn(db, 'batch');
  await repo.saveValues(TODAY, { [id('sleep')]: n(7) });
  expect(batch).toHaveBeenCalledTimes(1);
  expect(batch.mock.calls[0]![0].map((s) => /INTO (\w+)/.exec(s.sql)?.[1])).toEqual(['metric_values', 'logged_days']);
  // Failing whole, it leaves neither.
  batch.mockRejectedValueOnce(new Error('disk full'));
  await expect(repo.deleteDay(TODAY)).rejects.toThrow('disk full');
  expect(await repo.getSameDayLogs()).toEqual([TODAY]);
});
