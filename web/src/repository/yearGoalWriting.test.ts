// Writing in a year goal: entries, ticked items, "I did it", that it was looked at, and what a step would do before it is
// saved. The examples of docs/specs/year-goals.md on both repositories, whose rows are checked after each test; then the
// planners alone, on made-up goals.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { YearGoalDef } from '../goals/defs';
import { reachedOn, standingOf } from '../goals/groups';
import { readYearGoal } from '../goals/reading';
import { validateYearGoal } from '../goals/validate';
import { addDays } from '../metrics/calendar';
import type { YearGoalKind } from '../model/types';
import { fakeToday } from '../testing/clock';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { goalWorld, randomYearGoal, written, yearGoal } from '../testing/yearGoals';
import type { MetricRefused } from './edit';
import type { Repository, YearGoal, YearGoalFields, YearGoalStep } from './types';
import { planSettle } from './yearGoalEvents';
import { goalIn, YearGoalRefused, yearGoalDraftOf, type YearGoalWorld } from './yearGoals';
import { planStep } from './yearGoalWriting';

/** The codes and fields a refusal says. */
const refusal = (work: Promise<unknown>) =>
  work.then(
    () => null,
    (e: MetricRefused) => (e.issues ? e.issues.map((i) => [i.field, i.code.replace('issue.', '')]) : e.message),
  );

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name, () => {
    let subject: Subject;
    let repo: Repository;
    beforeEach(async () => {
      fakeToday('2027-01-07');
      subject = await makeRepository();
      repo = subject.repo;
    });
    afterEach(async () => {
      expect(await subject.problems()).toEqual([]);
    });
    /** A new goal of 2027, with items for a checklist. */
    const make = (kind: YearGoalKind, over: Partial<YearGoalFields>, items: string[] = []) => {
      const { goal } = yearGoalDraftOf({ ...yearGoal(kind, over), tag: null });
      return repo.createYearGoal({ goal, tag: null, items: items.map((i) => ({ id: crypto.randomUUID(), name: i })) });
    };
    const now = async () => (await repo.getYearGoals()).goals[0]!;
    /** How a goal is on a day: its group, since when, and its number. */
    const at = (goal: YearGoal, today: string) => {
      const { group, day, now: n } = readYearGoal(goal, today);
      return [group, day, n];
    };

    test('each press of +1 is an entry of its own, changed or deleted alone, with its Undo', async () => {
      const books = await make('sum', { target: 12 });
      const id = books.goal.id;
      const first = await repo.addGoalEntry(id, { day: '2027-01-07', amount: 1 });
      const second = await repo.addGoalEntry(id, { day: '2027-01-07', amount: 1, note: '  Dune ' });
      expect(second.goal.entries.map((e) => [e.id, e.day, e.amount, e.note])).toEqual([
        [first.entry, '2027-01-07', 1, ''],
        [second.entry, '2027-01-07', 1, 'Dune'],
      ]);
      const changed = await repo.editGoalEntry(second.entry, { day: '2027-01-03', amount: 2, note: 'Dune, both' });
      expect(changed.entries.map((e) => [e.day, e.amount, e.note])).toEqual([
        ['2027-01-03', 2, 'Dune, both'], // by the day each was done
        ['2027-01-07', 1, ''],
      ]);
      expect((await repo.deleteGoalEntry(second.entry)).entries.map((e) => e.id)).toEqual([first.entry]);
      expect(await refusal(repo.deleteGoalEntry(second.entry))).toBe('no such entry');
      expect(await refusal(repo.editGoalEntry(second.entry, { day: '2027-01-03', amount: 1 }))).toBe('no such entry');
      expect((await repo.restoreGoalEntry(second.entry)).entries).toEqual([
        { ...changed.entries[0]!, updated_at: expect.any(String) as string },
        changed.entries[1],
      ]);
      // What is written is not in the History, and the goal's own row isn't touched by it.
      expect((await repo.getYearGoalHistory(id)).map((c) => c.kind)).toEqual(['create']);
      expect((await now()).goal).toEqual(books.goal);
    });

    test('the day it was done counts: kilometres of 30 December written on 2 January make it reached on the 30th', async () => {
      const run = await make('sum', { target: 300, unit: 'km' });
      fakeToday('2027-12-20');
      await repo.addGoalEntry(run.goal.id, { day: '2027-12-19', amount: 290 });
      fakeToday('2028-01-02');
      expect(at(await now(), '2028-01-02')).toEqual(['out_of_time', '2027-12-31', 290]);
      const step: YearGoalStep = { do: 'addEntry', entry: { day: '2027-12-30', amount: 10 } };
      expect(await repo.yearGoalEffect(run.goal.id, step)).toMatchObject({
        reached: 'starts',
        before: { group: 'out_of_time', now: 290 },
        after: { group: 'reached', day: '2027-12-30', now: 300 },
      });
      expect((await now()).entries).toHaveLength(1); // asking saves nothing
      const { goal } = await repo.addGoalEntry(run.goal.id, step.entry);
      expect(at(goal, '2028-01-02')).toEqual(['reached', '2027-12-30', 300]);
      // Out of its term, nothing is taken.
      expect(await refusal(repo.addGoalEntry(run.goal.id, { day: '2028-01-01', amount: 1 }))).toEqual([
        ['day', 'yearGoalOutside'],
      ]);
    });

    test('money taken out weeks later doesn’t undo it, and a mistake corrected the same day never counts', async () => {
      const save = await make('sum', { target: 5000, unit: '€' });
      const wrong = await repo.addGoalEntry(save.goal.id, { day: '2027-01-05', amount: 50_000 });
      expect(at(wrong.goal, '2027-01-07')[0]).toBe('reached');
      expect(
        await repo.yearGoalEffect(save.goal.id, {
          do: 'addEntry',
          entry: { day: '2027-01-05', amount: -49_500 },
        }),
      ).toMatchObject({ reached: 'stops', after: { group: 'active', now: 500 } });
      await repo.addGoalEntry(save.goal.id, { day: '2027-01-05', amount: -49_500 }, 'remove');
      expect(at(await now(), '2027-01-07')).toEqual(['active', null, 500]);
      fakeToday('2027-06-30');
      await repo.addGoalEntry(save.goal.id, { day: '2027-03-01', amount: 4600 });
      const { goal } = await repo.addGoalEntry(save.goal.id, { day: '2027-06-01', amount: -200 });
      expect(at(goal, '2027-06-30')).toEqual(['reached', '2027-03-01', 4900]);
    });

    test('a new total: more is one entry, and less takes back what was written last, with an Undo of exactly that', async () => {
      const books = await make('sum', { target: 12 });
      const id = books.goal.id;
      const amounts = (goal: YearGoal) => goal.entries.map((e) => [e.day, e.amount, e.note]);
      const add = (day: string, amount: number, note = '') => repo.addGoalEntry(id, { day, amount, note });
      await add('2027-01-02', 2);
      await add('2027-01-06', 1, 'Dune');
      await add('2027-01-04', 3);

      const more = await repo.setGoalTotal(id, { total: 9, day: '2027-01-05', note: ' Three at once ' });
      expect(amounts(more.goal)).toEqual([
        ['2027-01-02', 2, ''],
        ['2027-01-04', 3, ''],
        ['2027-01-05', 3, 'Three at once'],
        ['2027-01-06', 1, 'Dune'],
      ]);
      expect(more.undo).toMatchObject({ goalId: id, gone: [], smaller: null });
      const before = await repo.undoGoalTotal(more.undo!);
      expect(before.entries).toHaveLength(3);

      // The page is told which ones go before saving, and those are the ones that go.
      const step: YearGoalStep = { do: 'setTotal', total: { total: 1, day: '2027-01-07' } };
      const { takes, after } = await repo.yearGoalEffect(id, step);
      expect(takes!.gone.map((e) => e.amount)).toEqual([3, 1]);
      expect([takes!.smaller!.entry.amount, takes!.smaller!.amount, after.now]).toEqual([2, 1, 1]);
      const less = await repo.setGoalTotal(id, step.total);
      expect(takes!.smaller!.entry.amount).toBe(2); // what it said doesn't change with the save
      expect(amounts(less.goal)).toEqual([['2027-01-02', 1, '']]);
      expect(less.undo).toMatchObject({ added: null, gone: { length: 2 }, smaller: { from: 2, to: 1 } });
      expect(amounts(await repo.undoGoalTotal(less.undo!))).toEqual(amounts(before));

      // The same total writes nothing, and it isn't in the History.
      expect(await repo.setGoalTotal(id, { total: 6, day: '2027-01-07' })).toEqual({ goal: await now(), undo: null });
      expect((await repo.getYearGoalHistory(id)).map((c) => c.kind)).toEqual(['create']);
    });

    test('the Undo of a new total leaves alone what was changed since', async () => {
      const books = await make('sum', { target: 12 });
      const id = books.goal.id;
      const add = async (amount: number) => (await repo.addGoalEntry(id, { day: '2027-01-02', amount })).entry;
      const [first, second] = [await add(5), await add(2)];
      const { undo } = await repo.setGoalTotal(id, { total: 4, day: '2027-01-07' });
      await repo.editGoalEntry(first, { day: '2027-01-02', amount: 8 });
      await repo.restoreGoalEntry(second);
      await repo.editGoalEntry(second, { day: '2027-01-02', amount: 1 });
      expect((await repo.undoGoalTotal(undo!)).entries.map((e) => e.amount)).toEqual([8, 1]);
    });

    test('a new total that reaches the goal, or takes it back, does what any step does with its event', async () => {
      const books = await make('sum', { target: 3 });
      const id = books.goal.id;
      await repo.addGoalEntry(id, { day: '2027-01-02', amount: 1 });
      const up = await repo.setGoalTotal(id, { total: 4, day: '2027-01-05' });
      expect(at(up.goal, '2027-01-07')).toEqual(['reached', '2027-01-05', 4]);
      expect((await repo.listEvents()).map((e) => e.day)).toEqual(['2027-01-05']);
      const down = { total: 2, day: '2027-01-07' };
      expect(await repo.yearGoalEffect(id, { do: 'setTotal', total: down })).toMatchObject({ asksEvent: true });
      expect(await refusal(repo.setGoalTotal(id, down))).toEqual([['event', 'yearGoalEvent']]);
      expect(await refusal(repo.undoGoalTotal(up.undo!))).toEqual([['event', 'yearGoalEvent']]);
      expect((await now()).entries.map((e) => e.amount)).toEqual([1, 3]); // refused, nothing is written
      expect(at(await repo.undoGoalTotal(up.undo!, 'remove'), '2027-01-07')).toEqual(['active', null, 1]);
      expect(await repo.listEvents()).toEqual([]);
    });

    test('a total that can’t be is refused where it is written', async () => {
      const { goal } = await make('sum', { target: 12, decimals: 1 });
      await repo.addGoalEntry(goal.id, { day: '2027-01-02', amount: 1.5 });
      const total = (n: number, day = '2027-01-07', id = goal.id) => refusal(repo.setGoalTotal(id, { total: n, day }));
      expect(await total(-1)).toEqual([['total', 'yearGoalTotalBelow']]);
      expect(await total(NaN)).toEqual([['total', 'yearGoalLimit']]);
      expect(await total(1e12)).toEqual([['total', 'yearGoalLimit']]);
      expect(await total(1.25)).toEqual([['total', 'yearGoalDecimals']]);
      expect(await total(3, '2027-01-08')).toEqual([['day', 'yearGoalFuture']]);
      expect(await total(3, '2026-12-31')).toEqual([['day', 'yearGoalOutside']]);
      const weight = await make('value', { target: 75, direction: 'down', counts: 'any' });
      expect(await total(80, '2027-01-07', weight.goal.id)).toEqual([['total', 'yearGoalNotForKind']]);
    });

    test('of two values on one day, the one written last is the last', async () => {
      const weight = await make('value', {
        target: 75,
        direction: 'down',
        counts: 'end',
        start_value: 85,
        decimals: 1,
      });
      await repo.addGoalEntry(weight.goal.id, { day: '2027-01-06', amount: 80 });
      const { goal } = await repo.addGoalEntry(weight.goal.id, { day: '2027-01-06', amount: 79.5 });
      expect(readYearGoal(goal, '2027-01-07')).toMatchObject({ now: 79.5, share: 0.55 });
      // An older one written later doesn't take its place.
      await repo.addGoalEntry(weight.goal.id, { day: '2027-01-02', amount: 84 });
      expect(readYearGoal(await now(), '2027-01-07').now).toBe(79.5);
    });

    test('before saving a result, what the average would be', async () => {
      const course = await make('average', { target: 8, direction: 'up', decimals: 2 });
      const id = course.goal.id;
      for (const amount of [8.4, 8]) await repo.addGoalEntry(id, { day: '2027-01-07', amount });
      const effect = await repo.yearGoalEffect(id, { do: 'addEntry', entry: { day: '2027-01-07', amount: 7.78 } });
      expect([effect.before.now, effect.after.now, effect.reached]).toEqual([8.2, 8.06, null]);
    });

    test('an item is ticked on its day, with its note; unticked, it has neither', async () => {
      const dishes = await make('checklist', { target: 2 }, ['Paella', 'Ramen', 'Curry']);
      const [paella, ramen] = dishes.items as unknown as [{ id: string }, { id: string }];
      await repo.tickGoalItem(paella.id, { day: '2027-01-02', note: ' With Ana ' });
      const effect = await repo.yearGoalEffect(dishes.goal.id, {
        do: 'tick',
        item: ramen.id,
        done: { day: '2027-01-01' },
      });
      // The day of the tick that made enough: the latest of the two, whichever was written last.
      expect(effect).toMatchObject({ reached: 'starts', after: { day: '2027-01-02', now: 2, share: 1 } });
      const done = await repo.tickGoalItem(ramen.id, { day: '2027-01-01' });
      expect(done.items.map((i) => [i.done_on, i.note])).toEqual([
        ['2027-01-02', 'With Ana'],
        ['2027-01-01', ''],
        [null, ''],
      ]);
      const moved = await repo.tickGoalItem(ramen.id, { day: '2027-01-05', note: 'At home' }); // the day or the note, later
      expect(at(moved, '2027-01-07')).toEqual(['reached', '2027-01-05', 2]);
      const back = await repo.untickGoalItem(paella.id, 'keep');
      expect([back.items[0]!.done_on, back.items[0]!.note]).toEqual([null, '']);
      expect(at(back, '2027-01-07')).toEqual(['active', null, 1]);
      expect(await refusal(repo.tickGoalItem('nothing', { day: '2027-01-05' }))).toBe('no such item');
    });

    test('"I did it": its day and its words, said again, and taken back', async () => {
      const marathon = await make('once', { last_day: null });
      const id = marathon.goal.id;
      const done = await repo.finishYearGoal(id, { day: '2027-01-03', words: ' I ran a marathon ' });
      expect([done.goal.done_on, done.goal.done_words]).toEqual(['2027-01-03', 'I ran a marathon']);
      expect(at(done, '2027-01-07')).toEqual(['reached', '2027-01-03', null]);
      const again = await repo.finishYearGoal(id, { day: '2027-01-04', words: '  ' });
      expect([again.goal.done_on, again.goal.done_words]).toEqual(['2027-01-04', null]);
      const back = await repo.unfinishYearGoal(id, 'remove');
      expect([back.goal.done_on, at(back, '2027-01-07')[0]]).toEqual([null, 'active']);
      expect(await refusal(repo.finishYearGoal(id, { day: '2027-01-08' }))).toEqual([['done_on', 'yearGoalFuture']]);
      expect(await refusal(repo.finishYearGoal(id, { day: '2027-01-04', words: 'x'.repeat(121) }))).toEqual([
        ['done_words', 'textLength'],
      ]);
      const books = await make('sum', { target: 12 });
      expect(await refusal(repo.finishYearGoal(books.goal.id, { day: '2027-01-04' }))).toEqual([
        ['done_on', 'yearGoalNotForKind'],
      ]);
    });

    test('its day is within the term, both ends included, and never after today', async () => {
      const goal = await make('sum', { target: 12, first_day: '2027-01-02', last_day: '2027-01-08' });
      const add = (day: string) => refusal(repo.addGoalEntry(goal.goal.id, { day, amount: 1 }));
      expect(await add('2027-01-01')).toEqual([['day', 'yearGoalOutside']]);
      expect(await add('2027-01-02')).toBeNull();
      expect(await add('2027-01-07')).toBeNull();
      expect(await add('2027-01-08')).toEqual([['day', 'yearGoalFuture']]);
      expect(await add('2027-01-09')).toEqual([['day', 'yearGoalOutside']]);
      expect(await add('2027-02-30')).toEqual([['day', 'yearGoalDay']]);
      fakeToday('2027-01-08');
      expect(await add('2027-01-08')).toBeNull();
      const later = await make('sum', { target: 12, first_day: '2027-03-01' });
      expect(await refusal(repo.addGoalEntry(later.goal.id, { day: '2027-01-08', amount: 1 }))).toEqual([
        ['day', 'yearGoalOutside'],
      ]);
    });

    test('a book finished on 31 December at 23:30, or at 2:00 that night, counts for the year that ends', async () => {
      const books = await make('sum', { target: 2 });
      const id = books.goal.id;
      fakeToday('2027-12-31', 23, 30);
      await repo.addGoalEntry(id, { day: '2027-12-31', amount: 1 });
      fakeToday('2028-01-01', 2); // still the 31st for the user, whose day starts at 4:00
      expect(await refusal(repo.addGoalEntry(id, { day: '2028-01-01', amount: 1 }))).toEqual([
        ['day', 'yearGoalOutside'],
      ]);
      const next = await make('sum', { target: 2, first_day: '2028-01-01', last_day: '2028-12-31' });
      expect(await refusal(repo.addGoalEntry(next.goal.id, { day: '2028-01-01', amount: 1 }))).toEqual([
        ['day', 'yearGoalFuture'],
      ]);
      const effect = await repo.yearGoalEffect(id, { do: 'addEntry', entry: { day: '2027-12-31', amount: 1 } });
      expect([effect.before.group, effect.after.group, effect.after.day]).toEqual(['active', 'reached', '2027-12-31']);
      fakeToday('2028-01-01', 5);
      expect((await repo.yearGoalEffect(id, { do: 'edit', draft: yearGoalDraftOf(await now()) })).after.group).toBe(
        'out_of_time',
      );
      expect(await refusal(repo.addGoalEntry(next.goal.id, { day: '2028-01-01', amount: 1 }))).toBeNull();
    });

    test('a number that doesn’t fit the goal is refused where it is, and nothing is written', async () => {
      const sum = await make('sum', { target: 12 });
      const add = (id: string, amount: number) => refusal(repo.addGoalEntry(id, { day: '2027-01-07', amount }));
      expect(await add(sum.goal.id, 0)).toEqual([['amount', 'yearGoalZero']]);
      expect(await add(sum.goal.id, 1.5)).toEqual([['amount', 'yearGoalDecimals']]);
      expect(await add(sum.goal.id, 1e12)).toEqual([['amount', 'yearGoalLimit']]);
      expect(await add(sum.goal.id, NaN)).toEqual([['amount', 'yearGoalLimit']]);
      const race = await make('value', {
        target: 1470,
        direction: 'down',
        counts: 'any',
        time_format: 'ms',
      });
      expect(await add(race.goal.id, -5)).toEqual([['amount', 'yearGoalTimeBelow']]);
      const dishes = await make('checklist', {}, ['Paella']);
      expect(await add(dishes.goal.id, 1)).toEqual([['amount', 'yearGoalNotForKind']]);
      expect((await repo.getYearGoals()).goals.flatMap((g) => g.entries)).toEqual([]);
      expect(await add('nothing', 1)).toBe('no such goal');
    });

    test('opening a goal that waits stores the day; opening one that doesn’t stores nothing', async () => {
      const books = await make('sum', { target: 12, reminders: 'half' });
      const id = books.goal.id;
      expect(await repo.seeYearGoal(id)).toEqual(books);
      fakeToday('2027-07-03');
      const seen = await repo.seeYearGoal(id);
      expect(seen.goal).toEqual({ ...books.goal, checked_on: '2027-07-03', updated_at: seen.goal.updated_at });
      expect(seen.goal.updated_at).not.toBe(books.goal.updated_at);
      expect(await repo.seeYearGoal(id)).toEqual(seen);
      fakeToday('2028-01-01'); // it ended: it waits once more
      expect((await repo.seeYearGoal(id)).goal.checked_on).toBe('2028-01-01');
      expect((await repo.getYearGoalHistory(id)).map((c) => c.kind)).toEqual(['create']);
    });

    test('making a goal can be undone until something is written in it, and again once it is taken out', async () => {
      const books = await make('sum', { target: 12 });
      const [create] = await repo.getYearGoalHistory(books.goal.id);
      const { entry } = await repo.addGoalEntry(books.goal.id, { day: '2027-01-07', amount: 1 });
      const dishes = await make('checklist', {}, ['Paella', 'Ramen']);
      const [made] = await repo.getYearGoalHistory(dishes.goal.id);
      await repo.tickGoalItem(dishes.items[0]!.id, { day: '2027-01-07' });
      for (const change of [create!, made!])
        expect(await refusal(repo.undoYearGoalChange(change.id))).toEqual([['history', 'yearGoalUndoWritten']]);
      await repo.deleteGoalEntry(entry);
      expect(await repo.undoYearGoalChange(create!.id)).toBeNull();
      expect(await refusal(repo.restoreGoalEntry(entry))).toBe('no such goal');
    });
  });
}

describe('the planners alone', () => {
  const TODAY = '2027-06-15';
  const steps = (def: YearGoalDef): YearGoalStep[] => [
    { do: 'addEntry', entry: { day: TODAY, amount: 1 } },
    ...def.entries.flatMap((e): YearGoalStep[] => [
      { do: 'editEntry', id: e.id, entry: { day: e.day, amount: 2 } },
      { do: 'deleteEntry', id: e.id },
    ]),
    ...def.items.flatMap((i): YearGoalStep[] => [
      { do: 'tick', item: i.id, done: { day: TODAY } },
      { do: 'untick', item: i.id },
    ]),
    { do: 'finish', done: { day: TODAY } },
    { do: 'unfinish' },
  ];
  const codes = (def: YearGoalDef, step: YearGoalStep) => {
    try {
      planStep(def.goal.id, step, goalWorld([def], TODAY));
      return null;
    } catch (e) {
      return (e as YearGoalRefused).issues.map((i) => i.code);
    }
  };

  test('nothing is written in an abandoned goal, and one reached before it was abandoned still takes it', () => {
    const abandoned = { abandoned_on: '2027-06-01' };
    const goals = [
      yearGoal('sum', { target: 12, ...abandoned }, [['2027-02-01', 3]]),
      yearGoal('average', { target: 8, direction: 'up', ...abandoned }, [['2027-02-01', 9]]),
      yearGoal('checklist', abandoned, [
        ['Paella', '2027-02-01'],
        ['Ramen', null],
      ]),
    ];
    for (const def of goals)
      for (const step of steps(def).filter((s) => !s.do.includes('finish')))
        expect(codes(def, step), JSON.stringify(step)).toEqual(['issue.yearGoalAbandoned']);
    expect(codes(yearGoal('once', abandoned), { do: 'finish', done: { day: TODAY } })).toEqual([
      'issue.yearGoalAbandoned',
    ]);
    const reached = yearGoal('sum', { target: 3, ...abandoned }, [['2027-02-01', 3]]);
    expect(codes(reached, { do: 'addEntry', entry: { day: TODAY, amount: 1 } })).toBeNull();
  });

  test('2,000 made-up goals: a step leaves a goal the validator accepts, with its event if it is reached, and its opposite leaves it as it read', () => {
    const { next: random } = seeded(515);
    const seen: Record<string, number> = {};
    for (let n = 0; n < 2000; n++) {
      const def = randomYearGoal(random);
      const { goal } = def;
      // No earlier than what is written in it: no day is still to come.
      const days = [...def.entries.map((e) => e.day), ...def.items.map((i) => i.done_on), goal.done_on];
      const today = [addDays(goal.first_day, Math.floor(random() * 500)), ...days].reduce<string>(
        (a, b) => (b !== null && b > a ? b : a),
        goal.first_day,
      );
      const start = goalWorld([def], today);
      const w = written(start, planSettle(start).writes);
      const all = steps(def);
      const step = structuredClone(all[Math.floor(random() * all.length)]!);
      const day = addDays(goal.first_day, Math.floor(random() * 120));
      if ('entry' in step) step.entry.day = day;
      if ('done' in step) step.done.day = day;
      let plan;
      try {
        plan = planStep(goal.id, step, w, 'remove');
      } catch (e) {
        if (!(e instanceof YearGoalRefused)) throw e;
        continue;
      }
      seen[step.do] = (seen[step.do] ?? 0) + 1;
      const after = written(w, plan.writes);
      const next = goalIn(after, goal.id);
      const what = JSON.stringify({ n, today, step, def });
      expect(validateYearGoal(next), what).toEqual([]);
      expect(readYearGoal(next, today), what).toEqual(readYearGoal(plan.next, today));
      expect(eventShown(after), what).toBe(eventDue(next, today));
      const opposite = undoing(def, step, next);
      // One reached on a device and abandoned on another is abandoned once it isn't reached: then it is taken up first.
      if (!opposite || standingOf(next, today).group === 'abandoned') continue;
      const undone = written(after, planStep(goal.id, opposite, after, 'remove').writes);
      const back = goalIn(undone, goal.id);
      expect(readYearGoal(back, today), what).toEqual(readYearGoal(def, today));
      expect(eventShown(undone), what).toBe(eventDue(back, today));
      expect(planSettle(undone).goals, what).toEqual([]);
    }
    expect(Object.keys(seen).sort()).toEqual([
      'addEntry',
      'deleteEntry',
      'editEntry',
      'finish',
      'tick',
      'unfinish',
      'untick',
    ]);
  });
});

/** The day of the goal's event on the Timeline, or null; and the day it should have. */
const eventShown = (w: YearGoalWorld) => w.events.find((e) => e.deleted_at === null)?.day ?? null;
const eventDue = (def: YearGoalDef, today: string) => (def.goal.on_timeline ? reachedOn(def, today) : null);

/** The step that takes another back, as the page's Undo sends it; null when the goal can't take it (a day still to come). */
function undoing(def: YearGoalDef, step: YearGoalStep, next: YearGoalDef): YearGoalStep | null {
  switch (step.do) {
    case 'addEntry':
      return { do: 'deleteEntry', id: next.entries.at(-1)!.id };
    case 'deleteEntry':
      return { do: 'restoreEntry', id: step.id };
    case 'tick':
      return def.items.find((i) => i.id === step.item)!.done_on === null ? { do: 'untick', item: step.item } : null;
    case 'finish':
      return def.goal.done_on === null ? { do: 'unfinish' } : null;
    default:
      return null;
  }
}
