// Writing in the goals, on both repositories: quick presses, a tick, the box and what closing it loses, the Undo of each,
// the question about the event of a goal that stops being reached, and what is said when something can't be saved.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { goalReading, today } from '../../data';
import type { Piece } from '../../editor/entries';
import { live } from '../../goals/defs';
import type { YearGoalKind } from '../../model/types';
import { answer, getQuestion } from '../../parts/ask';
import type { Repository, YearGoal, YearGoalFields } from '../../repository/types';
import { yearGoalDraftOf } from '../../repository/yearGoals';
import type { Notice } from '../../shell/notice';
import { fakeToday } from '../../testing/clock';
import { REPOSITORIES } from '../../testing/repositories';
import { yearGoal } from '../../testing/yearGoals';
import { goalsSession, type Box, type GoalsSession } from './session';

const TODAY = '2027-07-17';
let repo: Repository;
let goals: Map<string, YearGoal>;
let eventsOf: Set<string>;
let session: GoalsSession;
/** What the page was told, each message with its button. */
let said: { text: string; button: Notice['undo'] | undefined }[];
const show = vi.fn(() => Promise.resolve());

const last = () => said.at(-1)!;
const texts = () => said.map((s) => s.text);
const plain = (words: Piece[]) => words.map((p) => p.text).join('');
const of = (goal: YearGoal) => goals.get(goal.goal.id)!;
const now = (goal: YearGoal) => goalReading(of(goal)).now;
/** Everything asked so far is written, or has failed. */
const settled = () => vi.waitFor(() => expect([session.isUnsaved(), session.get().taps]).toEqual([false, {}]));
const open = () => session.get().open;

async function make(kind: YearGoalKind, over: Partial<YearGoalFields>, items: string[] = []) {
  const { goal } = yearGoalDraftOf({ ...yearGoal(kind, over), tag: null });
  const made = await repo.createYearGoal({ goal, tag: null, items: items.map((name) => ({ id: crypto.randomUUID(), name })) }); // prettier-ignore
  goals.set(made.goal.id, made);
  return made;
}
/** Changes what the open box holds. */
const type = (over: Partial<Box>) => session.changeBox({ ...open()!.box, ...over } as Box);
async function asked() {
  await vi.waitFor(() => expect(getQuestion()).not.toBeNull());
  return getQuestion()!;
}

for (const [name, makeRepository] of REPOSITORIES)
  describe(name, () => {
    beforeEach(async () => {
      fakeToday(TODAY);
      repo = (await makeRepository()).repo;
      goals = new Map();
      eventsOf = new Set();
      said = [];
      show.mockClear();
      session = goalsSession({
        today,
        find: (id) => goals.get(id),
        repository: () => repo,
        hasEvent: (id) => eventsOf.has(id),
        put: async (goal, reached) => {
          goals.set(goal.goal.id, goal);
          if (reached) eventsOf = new Set((await repo.listEvents()).flatMap((e) => e.goal ?? []));
        },
        say: (words, undo) => void said.push({ text: plain(words), button: undo }),
        show,
      });
    });
    afterEach(() => answer(null));

    describe('one press', () => {
      test('twenty quick ones are twenty, each an entry of today, and Undo takes back only the last', async () => {
        const books = await make('sum', { target: 24, unit: 'books' });
        for (let i = 0; i < 20; i++) session.plusOne(books.goal.id);
        expect(session.get().taps).toEqual({ [books.goal.id]: 20 });
        expect(session.isUnsaved()).toBe(true);
        await settled();
        expect(of(books).entries.map((e) => [e.day, e.amount])).toEqual(Array(20).fill([TODAY, 1]));
        expect(texts()).toHaveLength(20);
        expect(last().text).toBe('20 of 24 books');
        expect(last().button?.label).toBe('Undo what was written last in A goal');
        await last().button!.run();
        expect(now(books)).toBe(19);
        expect(last()).toEqual({ text: 'Undone: 19 of 24 books', button: undefined });
        expect((await repo.getYearGoals()).goals[0]!.entries).toHaveLength(19);
      });

      test('on two goals at once, each keeps its own', async () => {
        const [a, b] = [await make('sum', { target: 24 }), await make('sum', { target: 5 })];
        for (const g of [a, b, a, a, b]) session.plusOne(g.goal.id);
        await settled();
        expect([now(a), now(b)]).toEqual([3, 2]);
      });

      test('ticks an item today, once however many times it is pressed, and Undo leaves it to do', async () => {
        const list = await make('checklist', {}, ['Dublin', 'Oslo']);
        const dublin = list.items.find((i) => i.name === 'Dublin')!;
        await Promise.all([session.tickItem(list.goal.id, dublin.id), session.tickItem(list.goal.id, dublin.id)]);
        expect(live(of(list).items).map((i) => [i.name, i.done_on]).sort()).toEqual([['Dublin', TODAY], ['Oslo', null]]); // prettier-ignore
        expect(texts()).toEqual(['Dublin, done today']);
        await last().button!.run();
        expect(now(list)).toBe(0);
        expect(last().text).toBe('Dublin, still to do');
      });

      test('an item on another day says which, and its Undo puts back the day and the note it had', async () => {
        const list = await make('checklist', {}, ['Dublin', 'Oslo']);
        const { id } = list.items.find((i) => i.name === 'Dublin')!;
        const item = () => of(list).items.find((i) => i.id === id)!;
        session.openBox(list.goal.id, id);
        expect(open()!.box).toEqual({ kind: 'item', day: TODAY, note: '' });
        type({ day: '2027-07-10', note: 'With Ana' });
        await session.saveBox();
        expect(last().text).toBe('Dublin, done on 10 July');
        session.openBox(list.goal.id, id);
        expect(open()!.box).toEqual({ kind: 'item', day: '2027-07-10', note: 'With Ana' });
        type({ day: '2027-07-12', note: '' });
        await session.saveBox();
        expect([item().done_on, item().note, open()]).toEqual(['2027-07-12', '', null]);
        await last().button!.run();
        expect([item().done_on, item().note]).toEqual(['2027-07-10', 'With Ana']);
      });

      test('a second press on a done item leaves it to do, and Undo puts back its day and its note', async () => {
        const list = await make('checklist', {}, ['Dublin', 'Oslo']);
        const { id } = list.items.find((i) => i.name === 'Dublin')!;
        const item = () => of(list).items.find((i) => i.id === id)!;
        goals.set(list.goal.id, await repo.tickGoalItem(id, { day: '2027-07-10', note: 'With Ana' }));
        await session.untickItem(list.goal.id, id);
        expect([item().done_on, item().note, last().text]).toEqual([null, '', 'Dublin, still to do']);
        await last().button!.run();
        expect([item().done_on, item().note, last().text]).toEqual(['2027-07-10', 'With Ana', 'Dublin, done on 10 July']); // prettier-ignore
      });

      test('out of time, the box of an item starts on the last day of the term', async () => {
        fakeToday('2027-07-05');
        const list = await make('checklist', { last_day: '2027-07-10' }, ['Dublin', 'Oslo']);
        fakeToday(TODAY);
        session.openBox(list.goal.id, list.items[0]!.id);
        expect(open()!.box).toEqual({ kind: 'item', day: '2027-07-10', note: '' });
      });
    });

    describe('the box', () => {
      test('writes only on Done, with its day and its note, and closes', async () => {
        const saved = await make('sum', { target: 5000, unit: '€' });
        session.openBox(saved.goal.id);
        type({ n: 200, day: '2027-07-10', note: ' June ' });
        expect(now(saved)).toBe(0);
        expect(session.isUnsaved()).toBe(true);
        await session.saveBox();
        expect(of(saved).entries.map((e) => [e.day, e.amount, e.note])).toEqual([['2027-07-10', 200, 'June']]);
        expect(open()).toBeNull();
        expect(last().text).toBe('200 € of 5,000 €');
        session.openBox(saved.goal.id);
        type({ way: -1, n: 50 } as Partial<Box>);
        await session.saveBox();
        expect(now(saved)).toBe(150);
      });

      test('with no number it says so and stays, and what can’t be saved says why', async () => {
        const saved = await make('sum', { target: 5000, unit: '€' });
        session.openBox(saved.goal.id);
        await session.saveBox();
        expect(open()!.problem).toBe('Write a number.');
        type({ n: 1.5 });
        expect(open()!.problem).toBeNull();
        await session.saveBox();
        expect(open()).toMatchObject({ problem: expect.stringMatching(/decimal/) as string, saving: false });
        expect(of(saved).entries).toEqual([]);
        expect(said).toEqual([]);
      });

      test('a value nobody touched is the last one, kept for today', async () => {
        const weight = await make('value', { target: 75, start_value: 82, direction: 'down', counts: 'end', unit: 'kg', decimals: 1 }); // prettier-ignore
        session.openBox(weight.goal.id);
        await session.saveBox();
        expect(open()!.problem).toBe('Write a number.');
        type({ n: 77.6, day: '2027-07-01' });
        await session.saveBox();
        session.openBox(weight.goal.id);
        await session.saveBox();
        expect(of(weight).entries.map((e) => [e.day, e.amount])).toEqual([['2027-07-01', 77.6], [TODAY, 77.6]]); // prettier-ignore
      });

      test('the total goes down by taking back what was written last, in one save, and Undo brings back exactly that', async () => {
        const trips = await make('sum', { target: 5 });
        for (const note of ['Malta', 'Chile', 'Norway']) await repo.addGoalEntry(trips.goal.id, { day: '2027-06-01', amount: 1, note }); // prettier-ignore
        goals.set(trips.goal.id, (await repo.getYearGoals()).goals[0]!);
        session.openBox(trips.goal.id);
        expect(open()!.box).toMatchObject({ kind: 'total', n: 3 });
        type({ n: 1 });
        await session.saveBox();
        expect(of(trips).entries.map((e) => e.note)).toEqual(['Malta']);
        expect(last().text).toBe('1 of 5');
        await last().button!.run();
        expect(
          of(trips)
            .entries.map((e) => e.note)
            .sort(),
        ).toEqual(['Chile', 'Malta', 'Norway']);
        // The same total writes nothing, and says nothing.
        const before = said.length;
        session.openBox(trips.goal.id);
        await session.saveBox();
        expect(open()).toBeNull();
        expect(said).toHaveLength(before);
      });

      test('closed any other way it stores nothing and says so; Recover opens it again as it was', async () => {
        const [saved, other] = [await make('sum', { target: 5000, unit: '€' }), await make('once', {})];
        session.openBox(saved.goal.id);
        session.closeBox();
        expect(said).toEqual([]); // nothing was in it
        session.openBox(saved.goal.id);
        type({ n: 200, note: 'June' });
        session.openBox(other.goal.id); // another one closes it
        expect(open()!.goal).toBe(other.goal.id);
        expect(last()).toMatchObject({ text: '200 € wasn’t saved in A goal', button: { word: 'Recover', label: 'Recover 200 € in A goal' } }); // prettier-ignore
        await last().button!.run();
        expect(show).toHaveBeenCalledOnce();
        expect(open()).toMatchObject({ goal: saved.goal.id, box: { n: 200, note: 'June', day: TODAY } });
        expect(of(saved).entries).toEqual([]);
      });

      test('what can’t go back in its goal says so', async () => {
        const saved = await make('sum', { target: 5000, unit: '€' });
        session.openBox(saved.goal.id);
        type({ n: 200 });
        session.closeBox();
        goals.set(saved.goal.id, await repo.setYearGoalAbandoned(saved.goal.id, true));
        await last().button!.run();
        expect(open()).toBeNull();
        expect(last().text).toBe('200 € can’t go back in A goal: the goal changed since');
      });

      test('"I did it" keeps the words only when they are others', async () => {
        const [a, b] = [await make('once', {}), await make('once', {})];
        session.openBox(a.goal.id);
        await session.saveBox();
        session.openBox(b.goal.id);
        type({ words: ' At last ' });
        await session.saveBox();
        expect([of(a), of(b)].map((g) => [g.goal.done_on, g.goal.done_words])).toEqual([[TODAY, null], [TODAY, 'At last']]); // prettier-ignore
        expect(last().text).toBe('A goal, done today');
        await last().button!.run();
        expect(of(b).goal.done_on).toBeNull();
      });
    });

    describe('what was already written', () => {
      const saving = async () => {
        const goal = await make('sum', { target: 5000, unit: '€' });
        await repo.addGoalEntry(goal.goal.id, { day: '2027-06-01', amount: 300, note: 'June' });
        const { goal: now } = await repo.addGoalEntry(goal.goal.id, { day: '2027-06-18', amount: -100, note: 'The bike' }); // prettier-ignore
        goals.set(goal.goal.id, now);
        return { goal, id: (note: string) => now.entries.find((e) => e.note === note)!.id };
      };
      const rows = (goal: YearGoal) =>
        of(goal)
          .entries.map((e) => `${e.day} ${e.amount} ${e.note}`)
          .sort();

      test('opens as it was written, changes with Done, and Undo puts it back', async () => {
        const { goal, id } = await saving();
        session.openBox(goal.goal.id, id('The bike'));
        expect(open()).toMatchObject({ on: id('The bike'), box: { kind: 'amount', way: -1, n: 100, day: '2027-06-18', note: 'The bike' } }); // prettier-ignore
        await session.saveBox(); // nothing in it is new
        expect([open(), said]).toEqual([null, []]);
        session.openBox(goal.goal.id, id('The bike'));
        type({ n: 150, day: '2027-06-20', note: 'The bike, whole' });
        await session.saveBox();
        expect(rows(goal)).toEqual(['2027-06-01 300 June', '2027-06-20 -150 The bike, whole']);
        expect([open(), last().text]).toEqual([null, '150 € of 5,000 €']);
        await last().button!.run();
        expect(rows(goal)).toEqual(['2027-06-01 300 June', '2027-06-18 -100 The bike']);
      });

      test('is deleted from its box, with Undo', async () => {
        const { goal, id } = await saving();
        session.openBox(goal.goal.id, id('June'));
        await session.removeInBox();
        expect([rows(goal), open(), last().text]).toEqual([['2027-06-18 -100 The bike'], null, '-100 € of 5,000 €']);
        await last().button!.run();
        expect(rows(goal)).toHaveLength(2);
      });

      test('what was typed in it isn’t lost: Recover opens the same one', async () => {
        const { goal, id } = await saving();
        session.openBox(goal.goal.id, id('June'));
        session.closeBox();
        expect(said).toEqual([]);
        session.openBox(goal.goal.id, id('June'));
        type({ n: 350 });
        session.closeBox();
        await last().button!.run();
        expect(show).toHaveBeenCalledWith({ goal: goal.goal.id, on: id('June') });
        expect(open()).toMatchObject({ on: id('June'), box: { n: 350, note: 'June' } });
        // One that was deleted since has no box to go back to.
        session.closeBox();
        goals.set(goal.goal.id, await repo.deleteGoalEntry(id('June')));
        await said.at(-1)!.button!.run();
        expect([open(), last().text]).toEqual([null, '350 € can’t go back in A goal: the goal changed since']);
      });

      test('“I did it” can change its day and its words, or be taken back', async () => {
        const goal = await make('once', { on_timeline: 0 });
        session.openBox(goal.goal.id, goal.goal.id);
        expect(open()).toBeNull(); // not said yet
        session.openBox(goal.goal.id);
        await session.saveBox();
        session.openBox(goal.goal.id, goal.goal.id);
        type({ day: '2027-07-10', words: 'At last' });
        await session.saveBox();
        expect([of(goal).goal.done_on, of(goal).goal.done_words]).toEqual(['2027-07-10', 'At last']);
        await last().button!.run();
        expect([of(goal).goal.done_on, of(goal).goal.done_words]).toEqual([TODAY, null]);
        session.openBox(goal.goal.id, goal.goal.id);
        await session.removeInBox();
        expect([of(goal).goal.done_on, last().text]).toEqual([null, 'A goal, still to do']);
        await last().button!.run();
        expect(of(goal).goal.done_on).toBe(TODAY);
      });
    });

    describe('opening a goal', () => {
      test('is what checks it, once, and says nothing', async () => {
        const goal = await make('sum', { target: 5, reminders: 'half' });
        goals.set(goal.goal.id, { ...goal, goal: { ...goal.goal, checked_on: '2027-01-01' } });
        const see = vi.spyOn(repo, 'seeYearGoal').mockResolvedValue({ ...goal, goal: { ...goal.goal, checked_on: TODAY } }); // prettier-ignore
        session.see(goal.goal.id);
        await vi.waitFor(() => expect(of(goal).goal.checked_on).toBe(TODAY));
        session.see(goal.goal.id);
        await settled();
        expect([see.mock.calls.length, said]).toEqual([1, []]);
      });
    });

    describe('a goal that is reached', () => {
      const near = async () => {
        const goal = await make('sum', { target: 5, on_timeline: 1 });
        await repo.addGoalEntry(goal.goal.id, { day: '2027-06-01', amount: 4 });
        goals.set(goal.goal.id, (await repo.getYearGoals()).goals[0]!);
        return goal;
      };

      test('stays in its place until the user goes elsewhere, or another day begins', async () => {
        const goal = await near();
        session.plusOne(goal.goal.id);
        await settled();
        expect([...session.staying()]).toEqual([goal.goal.id]);
        fakeToday('2027-07-18');
        expect(session.staying().size).toBe(0);
        fakeToday(TODAY);
        session.leave();
        expect(session.staying().size).toBe(0);
      });

      test('the Undo of the press that reached it asks nothing, and takes its event off', async () => {
        const goal = await near();
        session.plusOne(goal.goal.id);
        await settled();
        expect(eventsOf.has(goal.goal.id)).toBe(true);
        await last().button!.run();
        expect(getQuestion()).toBeNull();
        expect([now(goal), eventsOf.has(goal.goal.id)]).toEqual([4, false]);
      });

      test('an event that was there before that press stays', async () => {
        const goal = await near();
        session.plusOne(goal.goal.id);
        session.plusOne(goal.goal.id);
        await settled();
        await last().button!.run();
        expect([now(goal), eventsOf.has(goal.goal.id)]).toEqual([5, true]);
      });

      test.each([
        ['keep it', 'yes', true],
        ['take it off', 'second', false],
      ] as const)('any other step back asks about its event first: %s', async (_, reply, stays) => {
        const goal = await near();
        session.plusOne(goal.goal.id);
        await settled();
        session.openBox(goal.goal.id);
        type({ n: 3 });
        const saving = session.saveBox();
        expect((await asked()).title).toBe('It stops being reached');
        expect([now(goal), open()!.saving]).toEqual([5, true]);
        answer(reply);
        await saving;
        expect([now(goal), eventsOf.has(goal.goal.id), open()]).toEqual([3, stays, null]);
        // Undo leaves all as it was, with no question.
        await last().button!.run();
        expect([now(goal), eventsOf.has(goal.goal.id), getQuestion()]).toEqual([5, true, null]);
      });

      test.each([
        ['an entry deleted', (goal: YearGoal) => [goal.entries[0]!.id, () => session.removeInBox()] as const],
        [
          'an entry made smaller',
          (goal: YearGoal) =>
            [
              goal.entries[0]!.id,
              () => {
                type({ n: 1 });
                return session.saveBox();
              },
            ] as const,
        ],
      ])('%s asks too', async (_, act) => {
        const goal = await near();
        session.plusOne(goal.goal.id);
        await settled();
        const [on, run] = act({ ...of(goal), entries: of(goal).entries.filter((e) => e.amount === 4) });
        session.openBox(goal.goal.id, on);
        const saving = run();
        await asked();
        answer('second');
        await saving;
        expect(goalReading(of(goal)).group).toBe('active');
        expect([eventsOf.has(goal.goal.id), open()]).toEqual([false, null]);
      });

      test('an item unticked asks too, and “no” leaves it ticked', async () => {
        const list = await make('checklist', { on_timeline: 1 }, ['Dublin']);
        const { id } = list.items[0]!;
        await session.tickItem(list.goal.id, id);
        for (const [reply, left] of [
          [null, 1],
          ['yes', 0],
        ] as const) {
          const doing = session.untickItem(list.goal.id, id);
          await asked();
          answer(reply);
          await doing;
          expect(now(list)).toBe(left);
        }
        expect(eventsOf.has(list.goal.id)).toBe(true);
      });

      test('closing that question saves nothing, and the box is still open with what it held', async () => {
        const goal = await near();
        session.plusOne(goal.goal.id);
        await settled();
        session.openBox(goal.goal.id);
        type({ n: 3 });
        const saving = session.saveBox();
        await asked();
        answer(null);
        await saving;
        expect(now(goal)).toBe(5);
        expect(open()).toMatchObject({ box: { n: 3 }, saving: false, problem: null });
      });
    });

    describe('when it can’t be saved', () => {
      test('the presses that were lost come back with Retry, every one', async () => {
        const books = await make('sum', { target: 24 });
        const add = vi.spyOn(repo, 'addGoalEntry').mockRejectedValueOnce(new Error('disk full'));
        for (let i = 0; i < 3; i++) session.plusOne(books.goal.id);
        await settled();
        expect(now(books)).toBe(0);
        expect(last()).toMatchObject({ text: 'Not saved: disk full', button: { word: 'Retry' } });
        await last().button!.run();
        expect([now(books), add.mock.calls.length]).toEqual([3, 4]);
      });

      test('the box says why and keeps what it holds, and Done tries again', async () => {
        const saved = await make('sum', { target: 5000 });
        vi.spyOn(repo, 'addGoalEntry').mockRejectedValueOnce(new Error('disk full'));
        session.openBox(saved.goal.id);
        type({ n: 200 });
        await session.saveBox();
        expect(open()).toMatchObject({ box: { n: 200 }, problem: 'Not saved: disk full', saving: false });
        await session.saveBox();
        expect([now(saved), open()]).toEqual([200, null]);
      });

      test('a tick says so, with Retry', async () => {
        const list = await make('checklist', {}, ['Dublin']);
        vi.spyOn(repo, 'tickGoalItem').mockRejectedValueOnce(new Error('disk full'));
        await session.tickItem(list.goal.id, list.items[0]!.id);
        expect([now(list), last().text]).toEqual([0, 'Not saved: disk full']);
        await last().button!.run();
        expect(now(list)).toBe(1);
      });
    });
  });
