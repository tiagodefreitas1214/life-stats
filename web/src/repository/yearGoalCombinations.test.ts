// All that can be done with year goals, together: made, changed, written in, undone, given more time, abandoned, deleted,
// restored, their events and tags touched and days going by, in a random order from a fixed seed. The same steps go to both
// repositories, which have to answer the same each time; after each one the rows are checked, a goal reached with its
// switch on has its one event, and what `yearGoalEffect` said before saving is what happened.
import { expect, test } from 'vitest';
import { seeded } from '../demo/random';
import { reachedOn } from '../goals/groups';
import { inAlphabet } from '../goals/order';
import { progressOf } from '../goals/progress';
import { readYearGoal } from '../goals/reading';
import { waitingGoals } from '../goals/reminders';
import { addDays } from '../metrics/calendar';
import { newId } from '../model/ids';
import type { Day } from '../model/types';
import { fakeToday } from '../testing/clock';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { randomYearGoal } from '../testing/yearGoals';
import type { MetricRefused } from './edit';
import { beginDay } from './newDay';
import type {
  EventChoice,
  Repository,
  TotalUndo,
  YearGoal,
  YearGoalDraft,
  YearGoalEffect,
  YearGoalStep,
} from './types';
import { yearGoalDraftOf } from './yearGoals';

/** What a step gave: "done", or why it was refused. */
const outcome = (work: Promise<unknown>) =>
  work.then(
    () => 'done',
    (e: MetricRefused) => (e.issues ? e.issues.map((i) => `${i.field}: ${i.code}`).join(', ') : e.message),
  );

/** What the page is told before a step is saved, or why it would be refused. */
async function foreseen(repo: Repository, id: string, step: YearGoalStep): Promise<[YearGoalEffect | null, string]> {
  let effect: YearGoalEffect | null = null;
  const why = await outcome(repo.yearGoalEffect(id, step).then((e) => (effect = e)));
  return [effect, why];
}

/** Carry out a step of a goal as the page does, each through its own method. */
function carryOut(repo: Repository, id: string, step: YearGoalStep, event?: EventChoice): Promise<unknown> {
  switch (step.do) {
    case 'addEntry':
      return repo.addGoalEntry(id, step.entry, event);
    case 'editEntry':
      return repo.editGoalEntry(step.id, step.entry, event);
    case 'deleteEntry':
      return repo.deleteGoalEntry(step.id, event);
    case 'restoreEntry':
      return repo.restoreGoalEntry(step.id, event);
    case 'setTotal':
      return repo.setGoalTotal(id, step.total, event);
    case 'undoTotal':
      return repo.undoGoalTotal(step.undo, event);
    case 'tick':
      return repo.tickGoalItem(step.item, step.done);
    case 'untick':
      return repo.untickGoalItem(step.item, event);
    case 'finish':
      return repo.finishYearGoal(id, step.done);
    case 'unfinish':
      return repo.unfinishYearGoal(id, event);
    case 'edit':
      return repo.editYearGoal(id, step.draft);
    case 'undo':
      return repo.undoYearGoalChange(step.change);
    case 'moreTime':
      return repo.giveMoreTime(id, step.last_day);
    case 'abandon':
    case 'takeUp':
      return repo.setYearGoalAbandoned(id, step.do === 'abandon');
    case 'delete':
      return repo.deleteYearGoal(id);
    case 'restore':
      return repo.restoreYearGoal(id);
  }
}

/** One of the two, with the last entry deleted in it and the last new total, which only an Undo knows. */
interface Side {
  subject: Subject;
  repo: Repository;
  gone: { goal: string; entry: string } | null;
  total: TotalUndo | null;
}

/** What is done to a goal, each as often as it is here. */
const DO = [
  ...['add', 'add', 'add', 'add', 'add', 'change', 'take', 'give back', 'say done', 'say done', 'unsay'],
  ...['name', 'switch', 'target', 'last day', 'tag', 'items', 'undo', 'undo', 'more time', 'abandon', 'take up'],
  ...['take up', 'delete'],
] as const;

/** The step the numbers pick for a goal as a repository has it: the same one in both, whatever their ids. */
async function stepFor(side: Side, goal: YearGoal, today: Day, u: readonly number[]): Promise<YearGoalStep | null> {
  const [which, when, one, much] = u as [number, number, number, number];
  const at = <T>(list: readonly T[], n: number): T | undefined => list[Math.floor(n * list.length)];
  const { goal: row, entries } = goal;
  // By name: the ids are each repository's own, and so is the order it gives them in.
  const items = inAlphabet(goal.items, 'en');
  const day = addDays(today, 1 - Math.floor(when * 50)); // now and then a day still to come, or before the goal began
  const target = row.target ?? 1;
  const amount = Number(
    (row.kind === 'sum' ? (much - 0.2) * target : target + (much - 0.5) * 6).toFixed(row.decimals!),
  );
  const entry = { day, amount };
  const [some, item] = [at(entries, one), at(items, one)];
  const change = (set: Partial<YearGoalDraft['goal']>, rest: Partial<YearGoalDraft> = {}): YearGoalStep => {
    const draft = yearGoalDraftOf(goal);
    return { do: 'edit', draft: { ...draft, ...rest, goal: { ...draft.goal, ...set } } };
  };
  switch (at(DO, which)!) {
    case 'add':
    case 'say done':
      if (row.kind === 'once' && row.done_on && one < 0.8) return { do: 'unfinish' };
      if (row.kind === 'once') return { do: 'finish', done: { day, words: much < 0.5 ? 'Done!' : null } };
      if (item) return { do: 'tick', item: item.id, done: { day } };
      if (row.kind !== 'sum' || one < 0.5) return { do: 'addEntry', entry };
      // Beside "+1", its total: up or down.
      return { do: 'setTotal', total: { total: Number((much * 1.5 * target).toFixed(row.decimals!)), day } };
    case 'change':
      return some ? { do: 'editEntry', id: some.id, entry } : null;
    case 'take':
    case 'unsay':
      if (row.kind === 'once') return { do: 'unfinish' };
      if (item) return { do: 'untick', item: item.id };
      if (side.total?.goalId === row.id) return { do: 'undoTotal', undo: side.total };
      return some ? { do: 'deleteEntry', id: some.id } : null;
    case 'give back':
      return side.gone?.goal === row.id ? { do: 'restoreEntry', id: side.gone.entry } : null;
    case 'name':
      return change({ name: row.name.split(' again')[0] + (much < 0.5 ? ' again' : '') });
    case 'switch':
      return change({ on_timeline: row.on_timeline ? 0 : 1 });
    case 'target':
      if (row.kind === 'once') return null;
      return change({ target: item ? 1 + Math.floor(much * items.length) : target + Math.ceil(much * 5) });
    case 'last day':
      return change({ last_day: row.last_day && addDays(row.last_day, Math.floor((much - 0.4) * 60)) });
    case 'tag':
      return change({}, { tag: at(['reading', 'sport', null], much)! });
    case 'items': {
      if (!item) return null;
      const kept = inAlphabet(yearGoalDraftOf(goal).items, 'en');
      return change(
        {},
        { items: much < 0.5 ? kept.slice(1) : [...kept, { id: newId(), name: `More ${kept.length}` }] },
      );
    }
    case 'undo':
      return { do: 'undo', change: at((await side.repo.getYearGoalHistory(row.id)).slice(0, 3), one)!.id };
    case 'more time':
      return { do: 'moreTime', last_day: addDays(today, Math.floor(much * 60) - 3) };
    case 'abandon':
      return { do: 'abandon' };
    case 'take up':
      return { do: 'takeUp' };
    case 'delete':
      return { do: 'delete' };
  }
}

/** All the page would show of the goals, with names in place of ids. */
async function shown({ repo }: Side, today: Day) {
  const { goals, deleted } = await repo.getYearGoals();
  const names = new Map([...goals, ...deleted.map((d) => d.goal)].map((g) => [g.goal.id, g.goal.name]));
  return {
    goals: goals.map((g) => [
      g.goal.name,
      g.tag,
      g.goal.on_timeline,
      readYearGoal(g, today),
      inAlphabet(g.items, 'en').map((i) => [i.name, i.done_on]),
    ]),
    deleted: deleted.map((d) => [d.goal.goal.name, d.eraseDueAt?.slice(0, 16)]),
    waiting: waitingGoals(goals, today).map((w) => [names.get(w.goalId), w.why, w.day]),
    events: (await repo.listEvents()).map((e) => [e.day, e.title, e.tags, e.kind, e.goal && names.get(e.goal)]),
    histories: await Promise.all(
      goals.map(async (g) => (await repo.getYearGoalHistory(g.goal.id)).map((c) => [c.kind, c.fields])),
    ),
  };
}

/** How many times each step was carried out, in all the orders. */
const seen: Record<string, number> = {};

for (const seed of [1, 2, 3, 4, 5, 6])
  test(`120 steps in a random order (${seed}): both repositories say the same, and every rule holds`, async () => {
    const random = seeded(2700 + seed);
    let today = '2027-06-01';
    fakeToday(today);
    const sides: Side[] = [];
    for (const [, make] of REPOSITORIES) {
      const subject = await make();
      sides.push({ subject, repo: subject.repo, gone: null, total: null });
    }
    const both = async <T>(work: (side: Side) => Promise<T>): Promise<T> => {
      const [one, other] = [await work(sides[0]!), await work(sides[1]!)];
      expect(other).toEqual(one);
      return one;
    };
    /** The goals whose event the user put on another day: it doesn't follow any more. */
    const moved = new Set<string>();
    const count = (what: string) => void (seen[what] = (seen[what] ?? 0) + 1);
    let made = 0;

    for (let n = 0; n < 120; n++) {
      const u = Array.from({ length: 9 }, random.next);
      const { goals, deleted } = await sides[0]!.repo.getYearGoals();
      const what = u[4]!;
      const which = Math.floor(u[0]! * 1000);
      let said = `${n}, ${today}: `;

      if (goals.length < 4 || what < 0.05) {
        const def = randomYearGoal(random.next);
        const { goal, items } = yearGoalDraftOf({ ...def, tag: null });
        const first_day = addDays(today, 5 - Math.floor(u[1]! * 60));
        const last_day = goal.last_day === null ? null : addDays(today, Math.floor(u[2]! * 90));
        const name = `Goal ${++made}`;
        const draft: YearGoalDraft = { goal: { ...goal, name, first_day, last_day }, tag: 'reading', items };
        const own = () => draft.items.map((i) => ({ ...i, id: newId() }));
        said += 'create: ' + (await both((s) => outcome(s.repo.createYearGoal({ ...draft, items: own() }))));
        count('create');
      } else if (what < 0.17) {
        today = addDays(today, 1 + Math.floor(u[1]! * 12));
        fakeToday(today);
        const { erased, settled } = await both(async (s) => {
          const { erased, settled } = await beginDay(s.repo);
          return { erased: erased.length, settled: settled.length };
        });
        said += `a new day, ${erased} erased, ${settled} settled`;
        if (erased) count('erased');
        if (settled) count('settled');
      } else if (what < 0.21 && deleted.length) {
        const name = deleted[which % deleted.length]!.goal.goal.name;
        said += `restore ${name}`;
        await both(async (s) => {
          const gone = (await s.repo.getYearGoals()).deleted.find((d) => d.goal.goal.name === name)!;
          return outcome(s.repo.restoreYearGoal(gone.goal.goal.id));
        });
        count('restore');
      } else if (what < 0.25) {
        const events = await sides[0]!.repo.listEvents();
        if (!events.length) continue;
        const index = which % events.length;
        const event = events[index]!;
        const name = goals.find((g) => g.goal.id === event.goal)?.goal.name;
        const deleting = u[1]! < 0.5;
        said += deleting ? `delete the event of ${name}, and maybe Undo` : `move the event of ${name}`;
        if (!deleting && name) moved.add(name);
        await both(async (s) => {
          const { id, title, text, tags, day } = (await s.repo.listEvents())[index]!;
          if (!deleting) return void (await s.repo.updateEvent(id, { day: addDays(day, -1), title, text, tags }));
          await s.repo.deleteEvent(id);
          if (u[2]! < 0.5) await s.repo.restoreEvent(id);
        });
        count(deleting ? 'event deleted' : 'event moved');
      } else if (what < 0.31) {
        const name = goals[which % goals.length]!.goal.name;
        said += `do ${name} again`;
        const again = { first_day: today, last_day: addDays(today, 30), ...(u[1]! < 0.5 ? { target: 7 } : {}) };
        const result = await both(async (s) => {
          const goal = (await s.repo.getYearGoals()).goals.find((g) => g.goal.name === name)!;
          const result = await outcome(s.repo.repeatYearGoal(goal.goal.id, again));
          // A name of its own, so the two repositories can be told apart by it.
          const [last] = (await s.repo.getYearGoals()).goals.slice(-1);
          if (result === 'done') {
            const draft = yearGoalDraftOf(last!);
            await s.repo.editYearGoal(last!.goal.id, { ...draft, goal: { ...draft.goal, name: `Goal ${made + 1}` } });
          }
          return result;
        });
        if (result === 'done') made++;
        count(result === 'done' ? 'repeat' : 'refused');
      } else {
        const name = goals[which % goals.length]!.goal.name;
        const choice = u[0]! < 0.4 ? undefined : u[0]! < 0.7 ? 'keep' : 'remove';
        const result = await both(async (s) => {
          const goal = (await s.repo.getYearGoals()).goals.find((g) => g.goal.name === name)!;
          const step = await stepFor(s, goal, today, u.slice(5));
          if (!step) return 'nothing';
          const { id } = goal.goal;
          const [effect, why] = await foreseen(s.repo, id, step);
          const result = await outcome(carryOut(s.repo, id, step, choice));
          // What it said is what happened: refused for the same reason, or to say what to do with the event.
          if (!effect) expect(result, said).toBe(why);
          else if (effect.asksEvent && !choice) expect(result, said).toBe('event: issue.yearGoalEvent');
          else {
            expect(result, said + step.do).toBe('done');
            const all = await s.repo.getYearGoals();
            const now = [...all.goals, ...all.deleted.map((d) => d.goal)].find((g) => g.goal.id === id)!;
            expect(readYearGoal(now, today), said + step.do).toEqual(effect.after);
            if (step.do === 'deleteEntry') s.gone = { goal: id, entry: step.id };
            if (step.do === 'setTotal') {
              expect(progressOf(now).now, said).toBe(step.total.total);
              // What it said would go is what went, and nothing else.
              const { gone, smaller } = effect.takes!;
              const went = goal.entries.filter((e) => !now.entries.some((x) => x.id === e.id));
              expect(went.map((e) => e.id).sort(), said).toEqual(gone.map((e) => e.id).sort());
              if (smaller) expect(now.entries.find((e) => e.id === smaller.entry.id)?.amount).toBe(smaller.amount);
              s.total = {
                goalId: id,
                added: now.entries.find((e) => !goal.entries.some((x) => x.id === e.id))?.id ?? null,
                gone: gone.map((e) => e.id),
                smaller: smaller && { id: smaller.entry.id, from: smaller.entry.amount, to: smaller.amount },
              };
            } else expect(effect.takes, said).toBeNull();
            if (step.do === 'undoTotal') s.total = null;
          }
          return `${step.do}: ${result}`;
        });
        said += `${name}, ${result}`;
        count(result.endsWith(': done') ? result.split(':')[0]! : 'refused');
      }

      const now = await both((s) => shown(s, today));
      for (const { subject, repo } of sides) {
        expect(await subject.problems(), said).toEqual([]);
        const events = await repo.listEvents();
        const { goals } = await repo.getYearGoals();
        for (const g of goals) {
          const own = events.filter((e) => e.goal === g.goal.id);
          const day = reachedOn(g, today);
          if (!g.goal.on_timeline) expect(own, said).toEqual([]);
          else if (day !== null) {
            expect(own.length, said + ` ${g.goal.name} has its event`).toBe(1);
            const name = g.goal.name.split(' again')[0]!;
            if (![...moved].some((m) => m.split(' again')[0] === name)) expect(own[0]!.day, said).toBe(day);
          } else expect(own.length, said).toBeLessThanOrEqual(1);
        }
        expect(await repo.settleYearGoals(), said + ': nothing was left to write').toEqual([]);
      }
      expect(now.goals.length).toBeGreaterThan(0);
    }
  });

test('every step was tried, and carried out more than once', () => {
  const steps = ['addEntry', 'editEntry', 'deleteEntry', 'restoreEntry', 'tick', 'untick', 'finish', 'unfinish'];
  steps.push(
    'setTotal',
    'undoTotal',
    'edit',
    'undo',
    'moreTime',
    'abandon',
    'takeUp',
    'delete',
    'create',
    'restore',
    'repeat',
    'erased',
  );
  steps.push('settled', 'event deleted', 'event moved', 'refused');
  expect(
    steps.filter((step) => (seen[step] ?? 0) < 2),
    JSON.stringify(seen),
  ).toEqual([]);
});
