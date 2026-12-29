// The event a reached goal has on the Timeline (docs/specs/year-goals.md, "The event on the Timeline"), on both repositories,
// whose rows are checked after each test: made with what reached the goal or as a day begins, once, in the user's hands
// afterwards, and never lost or left without asking.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { reachedOn } from '../goals/groups';
import { derivedId } from '../model/ids';
import type { YearGoalKind } from '../model/types';
import { fakeToday } from '../testing/clock';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { goalWorld, yearGoal } from '../testing/yearGoals';
import type { MetricRefused } from './edit';
import { beginDay } from './newDay';
import type { Repository, YearGoal, YearGoalDraft, YearGoalFields } from './types';
import { planSettle } from './yearGoalEvents';
import { yearGoalDraftOf } from './yearGoals';

/** The codes and fields a refusal says. */
const refusal = (work: Promise<unknown>) =>
  work.then(
    () => null,
    (e: MetricRefused) => (e.issues ? e.issues.map((i) => [i.field, i.code]) : e.message),
  );
const TODAY = '2027-06-15';

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name, () => {
    let subject: Subject;
    let repo: Repository;
    beforeEach(async () => {
      fakeToday(TODAY);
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
    const books = (over: Partial<YearGoalFields> = {}, tag: string | null = null) =>
      make('sum', { name: 'Read 2 books', target: 2, ...over }, tag);
    const add = (goal: YearGoal, day: string, amount = 1) => repo.addGoalEntry(goal.goal.id, { day, amount });
    const edit = async (goal: YearGoal, set: (d: YearGoalDraft) => void) => {
      const draft = yearGoalDraftOf((await repo.getYearGoals()).goals.find((g) => g.goal.id === goal.goal.id)!);
      set(draft);
      return repo.editYearGoal(goal.goal.id, draft);
    };
    /** The events there are: each one's day and words. */
    const shown = async () => (await repo.listEvents()).map((e) => [e.day, e.title]);
    const event = async () => (await repo.listEvents())[0]!;
    /** Change the event of a goal on the Timeline. */
    const change = async (set: Partial<{ day: string; title: string; text: string; tags: string[] }>) => {
      const { id, day, title, text, tags } = await event();
      return repo.updateEvent(id, { day, title, text, tags, ...set });
    };

    test('it comes with what reached the goal: its day, its name, its tag; one, whatever is added later', async () => {
      const goal = await books({}, 'reading');
      await add(goal, '2027-05-01');
      expect(await shown()).toEqual([]);
      await add(goal, '2027-06-01');
      expect(await repo.listEvents()).toMatchObject([
        {
          id: derivedId('goal_reached', goal.goal.id),
          day: '2027-06-01',
          title: 'Read 2 books',
          text: '',
          tags: ['reading'],
          kind: 'goal_reached',
          goal: goal.goal.id,
        },
      ]);
      const before = await repo.listEvents();
      await add(goal, '2027-06-10', 3);
      expect(await repo.listEvents()).toEqual(before);
      const note = await repo.createEvent({ day: '2027-06-02', title: 'Moved', text: '', tags: [] });
      expect([note.kind, note.goal]).toEqual(['note', null]);
    });

    test('it comes for each kind reached on a day', async () => {
      const race = await make('value', {
        name: '5 km',
        target: 1470,
        direction: 'down',
        counts: 'any',
        time_format: 'ms',
      });
      await add(race, '2027-03-01', 1465);
      const dishes = await make('checklist', { name: 'Dishes', target: 1 }, null, 2);
      await repo.tickGoalItem(dishes.items[1]!.id, { day: '2027-04-01' });
      const marathon = await make('once', { name: 'Run a marathon' });
      await repo.finishYearGoal(marathon.goal.id, { day: '2027-05-01', words: 'I ran a marathon' });
      expect(await shown()).toEqual([
        ['2027-03-01', '5 km'],
        ['2027-04-01', 'Dishes'],
        ['2027-05-01', 'I ran a marathon'],
      ]);
    });

    test('an average, or a value at the end, gets it as the day after its last one begins, dated on the last', async () => {
      const course = await make('average', { name: 'The course', target: 8, direction: 'up', last_day: '2027-06-30' });
      await add(course, '2027-06-01', 9);
      fakeToday('2027-06-30', 23, 30);
      expect(await beginDay(repo)).toEqual({ erased: [], settled: [] });
      fakeToday('2027-07-01', 2); // the same day still, until 4:00
      expect(await beginDay(repo)).toEqual({ erased: [], settled: [] });
      expect(await shown()).toEqual([]);
      fakeToday('2027-07-01', 5);
      expect(await beginDay(repo)).toEqual({ erased: [], settled: [course.goal.id] });
      expect(await shown()).toEqual([['2027-06-30', 'The course']]);
      const before = await repo.listEvents();
      expect(await repo.settleYearGoals()).toEqual([]); // nothing more to write
      expect(await repo.listEvents()).toEqual(before);
    });

    test('a book finished on 31 December, at 23:30 or at 2:00, has its event on the 31st', async () => {
      for (const [day, hour, minute] of [
        ['2027-12-31', 23, 30],
        ['2028-01-01', 2, 0],
      ] as const) {
        fakeToday(day, hour, minute);
        await add(await books({ name: `At ${hour}` }), '2027-12-31', 2);
      }
      fakeToday('2028-01-01', 9);
      await beginDay(repo);
      expect(await shown()).toEqual([
        ['2027-12-31', 'At 23'],
        ['2027-12-31', 'At 2'],
      ]);
    });

    test('renaming the goal, or giving it another tag, doesn’t change it', async () => {
      const goal = await books({}, 'reading');
      await add(goal, '2027-06-01', 2);
      const before = await repo.listEvents();
      await edit(goal, (d) => {
        d.goal.name = 'Read';
        d.tag = 'skills';
      });
      expect(await repo.listEvents()).toEqual(before);
    });

    test('its day follows the goal’s, unless the user had changed it', async () => {
      const goal = await books();
      await add(goal, '2027-05-01');
      await add(goal, '2027-06-01');
      await add(goal, '2027-04-01'); // written late: it was reached on 1 May
      expect((await event()).day).toBe('2027-05-01');
      await change({ title: 'Two books!' }); // its words are the user's; its day still follows
      const { entry } = await add(goal, '2027-04-02');
      expect(await shown()).toEqual([['2027-04-02', 'Two books!']]);
      await change({ day: '2027-04-10' });
      await repo.deleteGoalEntry(entry);
      expect(await shown()).toEqual([['2027-04-10', 'Two books!']]);
      expect(await repo.settleYearGoals()).toEqual([]);
    });

    test('what the user said when it was done can be corrected while nobody changed the event', async () => {
      const marathon = await make('once', { name: 'Run a marathon', last_day: null });
      const say = (words: string | null) => repo.finishYearGoal(marathon.goal.id, { day: '2027-05-01', words });
      await say('I ran a maraton');
      await say('I ran a marathon');
      expect((await event()).title).toBe('I ran a marathon');
      await say(null);
      expect((await event()).title).toBe('Run a marathon');
      await change({ title: 'Valencia, at last' });
      await say('I did it');
      expect((await event()).title).toBe('Valencia, at last');
    });

    test('back under its number, the one that saves says whether the event stays; without it, nothing is saved', async () => {
      const goal = await books();
      await add(goal, '2027-05-01');
      const { entry } = await add(goal, '2027-06-01');
      const id = goal.goal.id;
      expect(await repo.yearGoalEffect(id, { do: 'deleteEntry', id: entry })).toMatchObject({
        reached: 'stops',
        asksEvent: true,
      });
      expect(await refusal(repo.deleteGoalEntry(entry))).toEqual([['event', 'issue.yearGoalEvent']]);
      expect((await repo.getYearGoals()).goals[0]!.entries).toHaveLength(2);

      await repo.deleteGoalEntry(entry, 'keep');
      expect(await shown()).toEqual([['2027-06-01', 'Read 2 books']]);
      expect(await repo.settleYearGoals()).toEqual([]); // it stays: nobody asks again
      await repo.restoreGoalEntry(entry);
      expect(await shown()).toEqual([['2027-06-01', 'Read 2 books']]);

      const kept = await event();
      await repo.deleteGoalEntry(entry, 'remove');
      expect(await shown()).toEqual([]);
      expect(await repo.yearGoalEffect(id, { do: 'restoreEntry', id: entry })).toMatchObject({
        reached: 'starts',
        asksEvent: false,
      });
      await repo.restoreGoalEntry(entry);
      expect(await event()).toEqual({ ...kept, updatedAt: expect.any(String) as string });
    });

    test('every step that can take a goal back asks, and none of them does when there is no event to ask about', async () => {
      const sum = await books();
      const { entry } = await add(sum, '2027-06-01', 2);
      const dishes = await make('checklist', {}, null, 1);
      const item = dishes.items[0]!.id;
      await repo.tickGoalItem(item, { day: '2027-06-01' });
      const once = await make('once');
      await repo.finishYearGoal(once.goal.id, { day: '2027-06-01' });
      const asks = [['event', 'issue.yearGoalEvent']];
      expect(await refusal(repo.addGoalEntry(sum.goal.id, { day: '2027-06-01', amount: -1 }))).toEqual(asks);
      expect(await refusal(repo.editGoalEntry(entry, { day: '2027-06-01', amount: 1 }))).toEqual(asks);
      expect(await refusal(repo.untickGoalItem(item))).toEqual(asks);
      expect(await refusal(repo.unfinishYearGoal(once.goal.id))).toEqual(asks);
      for (const e of await repo.listEvents()) await repo.deleteEvent(e.id);
      await repo.untickGoalItem(item);
      await repo.unfinishYearGoal(once.goal.id);
      await repo.editGoalEntry(entry, { day: '2027-06-01', amount: 1 });
      expect(await shown()).toEqual([]);
    });

    test('taken away and reached again: the one there was, with the user’s words or the ones of now', async () => {
      const marathon = await make('once', { name: 'Run a marathon', last_day: null });
      const id = marathon.goal.id;
      await repo.finishYearGoal(id, { day: '2027-05-01', words: 'I ran a marathon' });
      const first = await event();
      await repo.unfinishYearGoal(id, 'remove');
      await repo.finishYearGoal(id, { day: '2027-06-01', words: 'Another one' });
      expect(await event()).toMatchObject({ id: first.id, day: '2027-06-01', title: 'Another one' });
      await change({ title: 'Valencia, at last', text: 'With Ana.' });
      await repo.unfinishYearGoal(id, 'remove');
      await repo.finishYearGoal(id, { day: '2027-06-01', words: 'Another one' }); // as its Undo does
      expect(await event()).toMatchObject({ id: first.id, title: 'Valencia, at last', text: 'With Ana.' });
      expect(await repo.listEvents()).toHaveLength(1);
    });

    test('deleted on the Timeline: what was done stays, the switch goes off, and it doesn’t come back; Undo brings both', async () => {
      const goal = await books();
      await add(goal, '2027-06-01', 2);
      const before = await event();
      await repo.deleteEvent(before.id);
      const off = (await repo.getYearGoals()).goals[0]!;
      expect([off.goal.on_timeline, off.entries.length, reachedOn(off, TODAY)]).toEqual([0, 1, '2027-06-01']);
      await add(goal, '2027-06-02');
      expect(await repo.settleYearGoals()).toEqual([]);
      expect(await shown()).toEqual([]);
      const back = await repo.restoreEvent(before.id);
      expect(back).toEqual({ ...before, updatedAt: back.updatedAt });
      expect((await repo.getYearGoals()).goals[0]!.goal.on_timeline).toBe(1);
      // Each turn of the switch is in the goal's History, and one can be undone from there too.
      const [on, turnedOff] = await repo.getYearGoalHistory(goal.goal.id);
      expect([turnedOff!.fields, on!.fields]).toEqual([
        [{ field: 'on_timeline', before: 1, after: 0 }],
        [{ field: 'on_timeline', before: 0, after: 1 }],
      ]);
      await repo.undoYearGoalChange(on!.id);
      expect(await shown()).toEqual([]);
      // Any other event is deleted and brought back as always.
      const note = await repo.createEvent({ day: '2027-06-02', title: 'Moved', text: '', tags: [] });
      await repo.deleteEvent(note.id);
      expect((await repo.restoreEvent(note.id)).title).toBe('Moved');
    });

    test('the switch by hand: off takes the event of a reached goal away, on brings the same one back', async () => {
      const goal = await books();
      await add(goal, '2027-06-01', 2);
      await change({ title: 'Two books!', day: '2027-06-03' });
      await edit(goal, (d) => (d.goal.on_timeline = 0));
      expect(await shown()).toEqual([]);
      await edit(goal, (d) => (d.goal.on_timeline = 1));
      expect(await shown()).toEqual([['2027-06-03', 'Two books!']]);
    });

    test('off from the start, there is none until it is on, with the tag given in that same edit', async () => {
      const goal = await books({ on_timeline: 0 });
      await add(goal, '2027-06-01', 2);
      expect(await repo.settleYearGoals()).toEqual([]);
      expect(await shown()).toEqual([]);
      await edit(goal, (d) => {
        d.goal.on_timeline = 1;
        d.tag = 'reading';
      });
      expect(await repo.listEvents()).toMatchObject([{ day: '2027-06-01', tags: ['reading'] }]);
    });
  });
}

test('a deleted goal makes no event as a day begins, nor changes the one it has', () => {
  const reached = yearGoal('sum', { target: 1 }, [['2027-02-01', 1]]);
  const w = goalWorld([reached], TODAY);
  expect(planSettle(w).goals).toEqual([reached.goal.id]);
  const gone = { ...reached, goal: { ...reached.goal, deleted_at: '2027-03-01T08:00:00.000Z' } };
  expect(planSettle(goalWorld([gone], TODAY))).toEqual({ writes: [], goals: [] });
});
