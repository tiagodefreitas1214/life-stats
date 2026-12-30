// The end of a goal and after it (docs/specs/year-goals.md, "What can be done with a goal"), on both repositories, whose rows
// are checked after each test: more time, do it again, abandon, take up, delete, restore, and the erase 7 days later.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { standingOf } from '../goals/groups';
import { inAlphabet } from '../goals/order';
import { waitingFor } from '../goals/reminders';
import type { YearGoalKind } from '../model/types';
import { fakeToday } from '../testing/clock';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { goalWorld, written, yearGoal } from '../testing/yearGoals';
import type { MetricRefused } from './edit';
import type { Repository, YearGoal, YearGoalFields } from './types';
import { planStep } from './yearGoalWriting';
import { goalIn, yearGoalDraftOf } from './yearGoals';

const refusal = (work: Promise<unknown>) =>
  work.then(
    () => null,
    (e: MetricRefused) => (e.issues ? e.issues.map((i) => [i.field, i.code.replace('issue.', '')]) : e.message),
  );
const TODAY = '2027-06-15';

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name, () => {
    let subject: Subject;
    let repo: Repository;
    let today: string;
    /** The day it is from here on. */
    const on = (day: string, hour?: number) => fakeToday((today = day), hour);
    beforeEach(async () => {
      on(TODAY);
      subject = await makeRepository();
      repo = subject.repo;
    });
    afterEach(async () => {
      expect(await subject.problems()).toEqual([]);
    });
    const make = (kind: YearGoalKind, over: Partial<YearGoalFields> = {}, tag: string | null = null, items = 0) => {
      const { goal } = yearGoalDraftOf({ ...yearGoal(kind, over), tag: null });
      const list = Array.from({ length: items }, (_, i) => ({ id: crypto.randomUUID(), name: `Item ${i + 1}` }));
      return repo.createYearGoal({ goal, tag, items: list });
    };
    const at = (goal: YearGoal) => {
      const { group, day } = standingOf(goal, today);
      return [group, day];
    };
    const add = async (goal: YearGoal, day: string, amount: number) =>
      (await repo.addGoalEntry(goal.goal.id, { day, amount })).goal;
    const get = async (goal: YearGoal) => (await repo.getYearGoals()).goals.find((g) => g.goal.id === goal.goal.id)!;
    const kinds = async (goal: YearGoal) => (await repo.getYearGoalHistory(goal.goal.id)).map((c) => c.kind);
    const events = async () => (await repo.listEvents()).map((e) => [e.day, e.goal]);
    const average = (over: Partial<YearGoalFields> = {}) =>
      make('average', { target: 8, direction: 'up', last_day: '2027-06-30', ...over });

    test('more time: a goal out of time goes on with what was done, from its first day to the new last one', async () => {
      const books = await add(
        await make('sum', { target: 12, last_day: '2027-06-30', reminders: 'half' }),
        '2027-06-01',
        9,
      );
      const id = books.goal.id;
      expect(await refusal(repo.giveMoreTime(id, '2027-12-31'))).toEqual([['last_day', 'yearGoalMoreTime']]);
      on('2027-07-10');
      expect(at(books)).toEqual(['out_of_time', '2027-06-30']);
      expect(waitingFor(books, today)).not.toBeNull();
      expect(await refusal(repo.giveMoreTime(id, '2027-07-09'))).toEqual([['last_day', 'yearGoalLastPast']]);
      expect(await refusal(repo.giveMoreTime(id, '2027-11-31'))).toEqual([['last_day', 'yearGoalDay']]);
      expect(await repo.yearGoalEffect(id, { do: 'moreTime', last_day: '2027-12-31' })).toMatchObject({
        reached: null,
        before: { group: 'out_of_time' },
        after: { group: 'active', now: 9, share: 0.75 },
      });
      const more = await repo.giveMoreTime(id, '2027-12-31');
      expect([at(more), more.goal.first_day, more.goal.last_day]).toEqual([
        ['active', null],
        '2027-01-01',
        '2027-12-31',
      ]);
      expect([more.goal.reminders_from, waitingFor(more, today)]).toEqual(['2027-07-10', null]);
      const [change] = await repo.getYearGoalHistory(id);
      expect([change!.kind, change!.fields]).toEqual([
        'more_time',
        [{ field: 'last_day', before: '2027-06-30', after: '2027-12-31' }],
      ]);
      // Its Undo gives back a day already past; and not once something is written after it.
      const back = await repo.undoYearGoalChange(change!.id);
      expect([at(back!), back!.goal.last_day]).toEqual([['out_of_time', '2027-06-30'], '2027-06-30']);
      await repo.giveMoreTime(id, '2027-12-31');
      await add(back!, '2027-07-05', 1);
      const [again] = await repo.getYearGoalHistory(id);
      expect(await refusal(repo.undoYearGoalChange(again!.id))).toEqual([['last_day', 'yearGoalWritten']]);
      expect(at(await add(back!, '2027-07-10', 2))).toEqual(['reached', '2027-07-10']);
      expect(await refusal(repo.giveMoreTime(id, '2028-01-31'))).toEqual([['last_day', 'yearGoalMoreTime']]);
    });

    test('an average with more time is judged at its new end', async () => {
      const course = await add(await average(), '2027-06-01', 7);
      on('2027-07-01');
      await repo.giveMoreTime(course.goal.id, '2027-07-31');
      expect(at(await add(course, '2027-07-01', 10))).toEqual(['active', null]);
      on('2027-08-01');
      expect(await repo.settleYearGoals()).toEqual([course.goal.id]);
      expect([at(await get(course)), await events()]).toEqual([
        ['reached', '2027-07-31'],
        [['2027-07-31', course.goal.id]],
      ]);
    });

    test('abandoned and taken up again: from active and from out of time, never once reached', async () => {
      const books = await add(await make('sum', { target: 12 }), '2027-06-01', 9);
      const id = books.goal.id;
      expect(at(await repo.setYearGoalAbandoned(id, true))).toEqual(['abandoned', TODAY]);
      on('2027-07-01');
      expect(at(await repo.setYearGoalAbandoned(id, true))).toEqual(['abandoned', TODAY]); // it was already
      expect(await refusal(repo.giveMoreTime(id, '2028-06-30'))).toEqual([['last_day', 'yearGoalMoreTime']]);
      const taken = await repo.setYearGoalAbandoned(id, false);
      expect([at(taken), taken.goal.checked_on]).toEqual([['active', null], '2027-07-01']);
      await repo.setYearGoalAbandoned(id, false); // nothing to take up
      expect(await kinds(books)).toEqual(['take_up', 'abandon', 'create']);
      on('2028-02-01');
      expect(at(await repo.setYearGoalAbandoned(id, true))).toEqual(['abandoned', '2028-02-01']);
      expect(at(await repo.setYearGoalAbandoned(id, false))).toEqual(['out_of_time', '2027-12-31']);
      const done = await add(books, '2027-12-01', 3);
      expect(at(done)).toEqual(['reached', '2027-12-01']);
      expect(await refusal(repo.setYearGoalAbandoned(id, true))).toEqual([['goal', 'yearGoalAbandonReached']]);
      // Abandoning is undone by taking up, never from the History.
      const abandoned = (await repo.getYearGoalHistory(id)).find((c) => c.kind === 'abandon')!;
      expect(await refusal(repo.undoYearGoalChange(abandoned.id))).toEqual([['history', 'yearGoalUndoState']]);
    });

    test('taken up after its last day, it is judged then, and the page knows it before saving', async () => {
      const good = await add(await average(), '2027-06-01', 9);
      const bad = await add(await average(), '2027-06-01', 7);
      for (const goal of [good, bad]) await repo.setYearGoalAbandoned(goal.goal.id, true);
      on('2027-07-05');
      expect(await repo.settleYearGoals()).toEqual([]);
      expect([at(await get(good)), at(await get(bad))]).toEqual([
        ['abandoned', TODAY],
        ['abandoned', TODAY],
      ]);
      expect(await repo.yearGoalEffect(good.goal.id, { do: 'takeUp' })).toMatchObject({
        reached: 'starts',
        after: { group: 'reached', day: '2027-06-30' },
        asksEvent: false,
      });
      expect(await repo.yearGoalEffect(bad.goal.id, { do: 'takeUp' })).toMatchObject({
        reached: null,
        after: { group: 'out_of_time', day: '2027-06-30' },
      });
      expect(await events()).toEqual([]);
      expect(at(await repo.setYearGoalAbandoned(good.goal.id, false))).toEqual(['reached', '2027-06-30']);
      expect(at(await repo.setYearGoalAbandoned(bad.goal.id, false))).toEqual(['out_of_time', '2027-06-30']);
      expect(await events()).toEqual([['2027-06-30', good.goal.id]]);
    });

    test('deleted only when abandoned or reached, restored as it was, and its event is left alone', async () => {
      const books = await add(await make('sum', { target: 12 }, 'reading'), '2027-06-01', 9);
      const id = books.goal.id;
      expect(await refusal(repo.deleteYearGoal(id))).toEqual([['goal', 'yearGoalDelete']]);
      const reached = await add(books, '2027-06-02', 3);
      const [event] = await repo.listEvents();
      const gone = await repo.deleteYearGoal(id);
      expect([gone.goal, gone.eraseDueAt?.slice(0, 10)]).toEqual([
        { ...reached, goal: { ...reached.goal, deleted_at: gone.deletedAt, updated_at: expect.any(String) as string } },
        '2027-06-22',
      ]);
      expect(await repo.deleteYearGoal(id)).toEqual(gone); // it was already
      expect((await repo.getYearGoals()).goals).toEqual([]);
      expect(await repo.listEvents()).toEqual([event]);
      expect(await refusal(repo.addGoalEntry(id, { day: TODAY, amount: 1 }))).toBe('no such goal');
      expect(await refusal(repo.setYearGoalAbandoned(id, true))).toBe('no such goal');
      const back = await repo.restoreYearGoal(id);
      expect(back).toEqual({ ...reached, goal: { ...reached.goal, updated_at: back.goal.updated_at } });
      expect(await repo.restoreYearGoal(id)).toEqual(back);
      expect(await kinds(books)).toEqual(['restore', 'delete', 'create']);
      expect(await repo.listEvents()).toEqual([event]);
      expect(await repo.eraseDue(new Date('2028-01-01T12:00:00Z'))).toEqual([]); // the erase was cancelled
      expect(at(await get(books))).toEqual(['reached', '2027-06-02']);
    });

    test('7 days later nothing of it is left but its event, with no goal behind it', async () => {
      const course = await add(await average({ name: 'The course' }), '2027-06-01', 9);
      const id = course.goal.id;
      await repo.addGoalEntry(id, { day: '2027-06-02', amount: 9 });
      const other = await add(await make('sum', { target: 12 }), '2027-06-01', 9);
      on('2027-07-01');
      await repo.settleYearGoals();
      await repo.deleteYearGoal(id);
      expect((await subject.naming(id)).length).toBeGreaterThan(4);
      on('2027-07-08', 11);
      expect(await repo.eraseDue()).toEqual([]);
      on('2027-07-08', 13);
      expect(await repo.eraseDue()).toEqual([id]);
      expect(await subject.naming(id)).toEqual(['erase_requests']);
      const left = await repo.getYearGoals();
      expect([left.goals.map((g) => [g.goal.id, g.entries.length]), left.deleted]).toEqual([[[other.goal.id, 1]], []]);
      const [event] = await repo.listEvents();
      expect([event!.day, event!.title, event!.kind, event!.goal]).toEqual([
        '2027-06-30',
        'The course',
        'goal_reached',
        null,
      ]);
      expect(await refusal(repo.restoreYearGoal(id))).toBe('no such goal');
      // It is the user's now, as any other.
      await repo.deleteEvent(event!.id);
      expect((await repo.restoreEvent(event!.id)).title).toBe('The course');
      expect(await repo.settleYearGoals()).toEqual([]);
    });

    test('done again: the same definition and a new term, with nothing done; the old one doesn’t change', async () => {
      const books = await make(
        'sum',
        {
          name: 'Read',
          why: 'I like it',
          target: 12,
          unit: 'books',
          color: 'gold',
          reminders: 'thirds',
          last_day: '2027-06-30',
        },
        'reading',
      );
      const id = books.goal.id;
      const again = { first_day: '2028-01-01', last_day: '2028-12-31' };
      expect(await refusal(repo.repeatYearGoal(id, again))).toEqual([['goal', 'yearGoalRepeat']]);
      await repo.setYearGoalAbandoned(id, true);
      expect(await refusal(repo.repeatYearGoal(id, again))).toEqual([['goal', 'yearGoalRepeat']]);
      await repo.setYearGoalAbandoned(id, false);
      const reached = await add(books, '2027-06-01', 12);
      const next = await repo.repeatYearGoal(id, again);
      expect(yearGoalDraftOf(next)).toEqual({
        ...yearGoalDraftOf(books),
        goal: { ...yearGoalDraftOf(books).goal, ...again },
      });
      expect([next.goal.id === id, next.entries, at(next)]).toEqual([false, [], ['active', null]]);
      expect(await get(books)).toEqual(reached);
      const more = await repo.repeatYearGoal(id, { ...again, last_day: null, target: 24 });
      expect([more.goal.target, more.goal.last_day, more.goal.reminders]).toEqual([24, null, 'none']);
      const finer = await repo.repeatYearGoal(id, { ...again, target: 12.5, decimals: 1, reminders: 'half' });
      expect([finer.goal.target, finer.goal.decimals, finer.goal.reminders]).toEqual([12.5, 1, 'half']);
      expect(await refusal(repo.repeatYearGoal(id, { ...again, target: 12.5 }))).toHaveLength(1);
      expect(await refusal(repo.repeatYearGoal(id, { ...again, last_day: '2027-06-01' }))).toEqual([
        ['last_day', 'yearGoalLastPast'],
        ['last_day', 'yearGoalEndsFirst'],
      ]);
    });

    test('a checklist done again has its items, unticked, and "I did it" is still to say', async () => {
      const dishes = await make('checklist', { target: 1 }, null, 3);
      const done = await repo.tickGoalItem(dishes.items[1]!.id, { day: '2027-06-01', note: 'With Ana' });
      const term = { first_day: TODAY, last_day: null };
      const next = await repo.repeatYearGoal(dishes.goal.id, term);
      expect(inAlphabet(next.items, 'en').map((i) => [i.name, i.done_on, i.note])).toEqual([
        ['Item 1', null, ''],
        ['Item 2', null, ''],
        ['Item 3', null, ''],
      ]);
      expect(next.items.some((i) => done.items.some((d) => d.id === i.id))).toBe(false);
      const marathon = await make('once', { last_day: null });
      await repo.finishYearGoal(marathon.goal.id, { day: '2027-06-01', words: 'I ran a marathon' });
      const once = await repo.repeatYearGoal(marathon.goal.id, term);
      expect([once.goal.done_on, once.goal.done_words, at(once)]).toEqual([null, null, ['active', null]]);
    });

    test('a value done again starts from the last one written; past the number, the user says from where', async () => {
      const weight = await make('value', {
        target: 75,
        direction: 'down',
        counts: 'end',
        start_value: 82,
        last_day: '2027-06-30',
      });
      const id = weight.goal.id;
      await add(weight, '2027-06-01', 78);
      const term = { first_day: '2027-07-01', last_day: '2027-12-31' };
      on('2027-07-01');
      const next = await repo.repeatYearGoal(id, term);
      expect([next.goal.start_value, next.goal.target]).toEqual([78, 75]);
      await add(weight, '2027-06-30', 74);
      expect(at(await get(weight))).toEqual(['reached', '2027-06-30']);
      expect(await refusal(repo.repeatYearGoal(id, term))).toEqual([['start_value', 'yearGoalStartAgain']]);
      const lower = await repo.repeatYearGoal(id, { ...term, target: 72 });
      expect([lower.goal.start_value, lower.goal.target]).toEqual([74, 72]);
      const said = await repo.repeatYearGoal(id, { ...term, start_value: 80 });
      expect([said.goal.start_value, said.goal.target]).toEqual([80, 75]);
      expect(await refusal(repo.repeatYearGoal(id, { ...term, start_value: 70 }))).toEqual([
        ['start_value', 'yearGoalStartPast'],
      ]);
      // With nothing written, it starts where it did.
      const nothing = await make('value', { target: 24, direction: 'up', counts: 'any', start_value: 20 });
      on('2028-01-01');
      const same = await repo.repeatYearGoal(nothing.goal.id, { first_day: '2028-01-01', last_day: null });
      expect(same.goal.start_value).toBe(20);
    });
  });
}

describe('restored', () => {
  test('its event is brought up to date in the same transaction', () => {
    // Two devices: one deleted it, the other wrote what makes it reached before.
    const reached = yearGoal('sum', { target: 2 }, [
      ['2027-02-01', 1],
      ['2027-03-01', 1],
      ['2027-04-01', 1],
    ]);
    const gone = { ...reached, goal: { ...reached.goal, deleted_at: '2027-05-01T08:00:00.000Z' } };
    const w = goalWorld([gone], TODAY);
    const { writes } = planStep(reached.goal.id, { do: 'restore' }, w);
    const after = written(w, writes);
    expect(goalIn(after, reached.goal.id).goal.deleted_at).toBeNull();
    expect(after.events.map((e) => [e.day, e.deleted_at])).toEqual([['2027-03-01', null]]);
  });
});
