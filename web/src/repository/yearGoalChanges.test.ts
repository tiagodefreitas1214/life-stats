// What may change in a year goal, and its Undo, on the planners alone (yearGoals.ts, yearGoalUndo.ts): each rule of "What can
// change, and what can't" (docs/specs/year-goals.md), then edits by the thousand on made-up goals. What both repositories do
// with a plan is in yearGoals.test.ts.
import { describe, expect, test } from 'vitest';
import { seeded } from '../demo/random';
import type { YearGoalDef } from '../goals/defs';
import { reachedOn } from '../goals/groups';
import { validateYearGoal } from '../goals/validate';
import { addDays } from '../metrics/calendar';
import { newId } from '../model/ids';
import type { YearGoalKind, YearGoalRow } from '../model/types';
import { goalWorld, randomYearGoal, written, yearGoal } from '../testing/yearGoals';
import type { YearGoalDraft } from './types';
import { yearGoalHistoryOf } from './yearGoalHistory';
import { planUndoYearGoal } from './yearGoalUndo';
import {
  goalIn,
  planEditYearGoal,
  YearGoalRefused,
  yearGoalDraftOf,
  yearGoalOf,
  type YearGoalWorld,
} from './yearGoals';

const TODAY = '2027-06-15';

const draftOf = (w: YearGoalWorld, id: string) => yearGoalDraftOf(yearGoalOf(w, id));
/** The problems of a refused plan, or null when it is accepted. */
function refusal(plan: () => unknown): [string, string][] | null {
  try {
    plan();
    return null;
  } catch (e) {
    if (e instanceof YearGoalRefused) return e.issues.map((i) => [i.field, i.code.replace('issue.', '')]);
    throw e;
  }
}
/** Editing a goal: its columns, or its items as [name of one it has, or a new name]. */
function edit(def: YearGoalDef, set: Partial<YearGoalRow>, items?: string[], today = TODAY) {
  const w = goalWorld([def], today);
  const draft = draftOf(w, def.goal.id);
  Object.assign(draft.goal, set);
  if (items) draft.items = items.map((name) => draft.items.find((i) => i.name === name) ?? { id: newId(), name });
  return () => planEditYearGoal(def.goal.id, draft, w);
}

describe('what never changes', () => {
  const each: [YearGoalKind, Partial<YearGoalRow>, Partial<YearGoalRow>, string][] = [
    ['sum', { target: 12 }, { kind: 'average', direction: 'up' }, 'kind'],
    ['average', { target: 8, direction: 'up' }, { direction: 'down' }, 'direction'],
    ['value', { target: 75, direction: 'down', counts: 'any' }, { counts: 'end', start_value: 85 }, 'counts'],
    [
      'value',
      { target: 1470, direction: 'down', counts: 'any', time_format: 'ms' },
      { time_format: null },
      'time_format',
    ],
  ];
  test.each(each)('%s: %o', (kind, over, set, field) => {
    expect(refusal(edit(yearGoal(kind, over), set))).toContainEqual([field, 'yearGoalFixed']);
  });
});

describe('the days', () => {
  const books = yearGoal('sum', { target: 12 }, [
    ['2027-02-10', 1],
    ['2027-06-01', 2],
  ]);
  test('the last day can be today or later, never before', () => {
    expect(refusal(edit(books, { last_day: TODAY }))).toBeNull();
    expect(refusal(edit(books, { last_day: '2030-12-31' }))).toBeNull();
    expect(refusal(edit(books, { last_day: null }))).toBeNull();
    expect(refusal(edit(books, { last_day: '2027-06-14' }))).toEqual([['last_day', 'yearGoalLastPast']]);
  });
  test('the first day can move, but not after something written', () => {
    expect(refusal(edit(books, { first_day: '2026-11-01' }))).toBeNull();
    expect(refusal(edit(books, { first_day: '2027-02-10' }))).toBeNull();
    expect(refusal(edit(books, { first_day: '2027-02-11' }))).toEqual([['first_day', 'yearGoalWritten']]);
    const dishes = yearGoal('checklist', {}, [
      ['Paella', '2027-03-01'],
      ['Ramen', null],
    ]);
    expect(refusal(edit(dishes, { first_day: '2027-03-02' }))).toEqual([['first_day', 'yearGoalWritten']]);
  });
  test('a goal already out of time keeps its last day in any other edit', () => {
    const over = yearGoal('sum', { target: 12, last_day: '2027-03-31' }, [['2027-02-10', 1]]);
    const next = edit(over, { name: 'Read more' })().next;
    expect([next.goal.name, next.goal.last_day]).toEqual(['Read more', '2027-03-31']);
  });
  test('a new last day spreads the reminders again from today; without one, there are none', () => {
    const goal = yearGoal('sum', { target: 12, reminders: 'half', checked_on: '2027-01-01' });
    expect(edit(goal, { last_day: '2028-03-31' })().next.goal).toMatchObject({
      reminders_from: TODAY,
      checked_on: TODAY,
    });
    expect(edit(goal, { last_day: null, reminders: 'none' })().next.goal.reminders_from).toBeNull();
    expect(refusal(edit(goal, { last_day: null }))).toEqual([['reminders', 'yearGoalReminders']]);
  });
  test('a reminder over before it was chosen never waits; another edit is no look at the goal', () => {
    const goal = yearGoal('sum', { target: 12, checked_on: '2027-01-01' });
    expect(edit(goal, { reminders: 'thirds' })().next.goal.checked_on).toBe(TODAY); // 3 May is over
    expect(edit(goal, { name: 'Read' })().next.goal.checked_on).toBe('2027-01-01');
  });
});

describe('the number stays past what is already done', () => {
  test('a sum: more than it has, and than the most it had at the end of a day', () => {
    const saved = yearGoal('sum', { target: 5000 }, [['2027-02-01', 3500]]);
    expect(refusal(edit(saved, { target: 3500 }))).toEqual([['target', 'yearGoalAlready']]);
    expect(refusal(edit(saved, { target: 3501 }))).toBeNull();
    const taken = yearGoal('sum', { target: 5000 }, [
      ['2027-02-01', 4000],
      ['2027-03-01', -500],
    ]);
    expect(refusal(edit(taken, { target: 4000 }))).toEqual([['target', 'yearGoalAlready']]);
    expect(refusal(edit(taken, { target: 4001 }))).toBeNull();
  });
  test('a value: the best at some point, the last at the end', () => {
    const over = { target: 75, direction: 'down', start_value: 85 } as const;
    const rows: [string, number][] = [
      ['2027-02-01', 78],
      ['2027-03-01', 80],
    ];
    const any = yearGoal('value', { ...over, counts: 'any' }, rows);
    expect(refusal(edit(any, { target: 78 }))).toEqual([['target', 'yearGoalAlready']]);
    expect(refusal(edit(any, { target: 77 }))).toBeNull();
    const end = yearGoal('value', { ...over, counts: 'end' }, rows);
    expect(refusal(edit(end, { target: 80 }))).toEqual([['target', 'yearGoalAlready']]);
    expect(refusal(edit(end, { target: 78 }))).toBeNull();
  });
  test('an average: free while its term runs, and not once it is over, unless it gets more time', () => {
    const course = yearGoal('average', { target: 8, direction: 'up' }, [['2027-02-01', 8.2]]);
    course.goal.decimals = 1;
    expect(refusal(edit(course, { target: 5 }))).toBeNull();
    const over: YearGoalDef = { ...course, goal: { ...course.goal, target: 9, last_day: '2027-05-31' } };
    expect(refusal(edit(over, { target: 8 }))).toEqual([['target', 'yearGoalJudged']]);
    expect(refusal(edit(over, { target: 8, last_day: '2027-07-31' }))).toBeNull();
  });
  test('its decimals can change while what is written fits, and its start while it is short of the number', () => {
    const run = yearGoal('sum', { target: 300, decimals: 2 }, [['2027-02-01', 5.25]]);
    expect(refusal(edit(run, { decimals: 1 }))).toEqual([['decimals', 'yearGoalDecimalsUsed']]);
    expect(refusal(edit(run, { decimals: 3 }))).toBeNull();
    const weight = yearGoal('value', { target: 75, direction: 'down', counts: 'end', start_value: 85 });
    expect(refusal(edit(weight, { start_value: 90 }))).toBeNull();
    expect(refusal(edit(weight, { start_value: 75 }))).toEqual([['start_value', 'yearGoalStartPast']]);
  });
});

test('a reached goal keeps its number and its days, and the rest can change', () => {
  const books = yearGoal('sum', { target: 6 }, [['2027-05-01', 6]]);
  expect(refusal(edit(books, { target: 12 }))).toEqual([['target', 'yearGoalReached']]);
  expect(refusal(edit(books, { first_day: '2026-12-01' }))).toEqual([['first_day', 'yearGoalReached']]);
  expect(refusal(edit(books, { last_day: '2028-12-31' }))).toEqual([['last_day', 'yearGoalReached']]);
  expect(
    refusal(edit(books, { name: 'Read', why: 'I like it', icon: 'book', color: 'teal', unit: 'books' })),
  ).toBeNull();
  const once = yearGoal('once', { done_on: '2027-04-04' });
  expect(refusal(edit(once, { first_day: '2027-05-01' }))).toEqual([['first_day', 'yearGoalReached']]);
});

describe('a checklist', () => {
  const [some, all, five] = [
    yearGoal('checklist', {}, [
      ['Paella', '2027-02-01'],
      ['Ramen', null],
      ['Curry', null],
    ]),
    yearGoal('checklist', {}, [
      ['Paella', '2027-02-01'],
      ['Ramen', '2027-03-01'],
    ]),
    yearGoal('checklist', { target: 1 }, [
      ['Paella', '2027-02-01'],
      ['Ramen', null],
    ]),
  ];
  test('items are added, moved, and taken out unless they are ticked', () => {
    expect(refusal(edit(some, {}, ['Curry', 'Paella', 'Ramen', 'Pizza']))).toBeNull();
    expect(refusal(edit(some, {}, ['Paella', 'Curry']))).toBeNull();
    expect(refusal(edit(some, {}, ['Ramen', 'Curry']))).toEqual([['items', 'yearGoalItemTicked']]);
  });
  test('taking out the last one not ticked would make it reached: refused', () => {
    expect(refusal(edit(some, {}, ['Paella']))).toEqual([['items', 'yearGoalLastItem']]);
    expect(refusal(edit(some, {}, ['Paella', 'Pizza']))).toBeNull();
  });
  test('adding to one reached with every item would take it back: refused, and not in a "1 of these 2"', () => {
    expect(refusal(edit(all, {}, ['Paella', 'Ramen', 'Curry']))).toEqual([['items', 'yearGoalNoMoreItems']]);
    expect(refusal(edit(five, {}, ['Paella', 'Ramen', 'Curry']))).toBeNull();
  });
  test('one at least, and never fewer than the user asked for', () => {
    const none = yearGoal('checklist', { target: 2 }, [
      ['Paella', null],
      ['Ramen', null],
    ]);
    expect(refusal(edit(none, {}, ['Paella']))).toEqual([['target', 'yearGoalAsked']]);
    expect(refusal(edit(none, { target: null }, []))).toEqual([['items', 'yearGoalItems']]);
    expect(refusal(edit(none, { target: 1 }, ['Paella']))).toBeNull();
  });
  test('asking for as many as are ticked already is refused', () => {
    expect(refusal(edit(some, { target: 1 }))).toEqual([['target', 'yearGoalAlready']]);
    expect(refusal(edit(some, { target: 2 }))).toBeNull();
  });
});

describe('the Undo of a change', () => {
  /** A goal through some edits, a day apart; answers the world and each change's id, the first first. */
  function through(def: YearGoalDef, sets: ((d: YearGoalDraft) => void)[], days = sets.map(() => TODAY)) {
    let w = goalWorld([def], TODAY);
    for (const [i, set] of sets.entries()) {
      w = { ...w, today: days[i]! };
      const draft = draftOf(w, def.goal.id);
      set(draft);
      w = written(w, planEditYearGoal(def.goal.id, draft, w).writes);
    }
    return {
      w,
      ids: yearGoalHistoryOf(w.changes, def.goal.id)
        .map((c) => c.id)
        .reverse(),
    };
  }
  const undo = (w: YearGoalWorld, id: string) => written(w, planUndoYearGoal(id, w).writes);

  test('a last day already past comes back, when nothing was written after it', () => {
    const over = yearGoal('sum', { target: 12, last_day: '2027-03-31', reminders: 'half' }, [['2027-02-10', 1]]);
    const { w, ids } = through(over, [(d) => (d.goal.last_day = '2027-12-31')]);
    const back = goalIn(undo(w, ids[0]!), over.goal.id).goal;
    expect([back.last_day, back.reminders_from]).toEqual(['2027-03-31', null]);
    const entry = yearGoal('sum', {}, [['2027-06-10', 1]]).entries[0]!;
    const later = { ...w, entries: [...w.entries, { ...entry, goal_id: over.goal.id }] };
    expect(refusal(() => planUndoYearGoal(ids[0]!, later))).toEqual([['last_day', 'yearGoalWritten']]);
  });
  test('a number goes back with its last day, for what is judged at the end, unless that makes it reached', () => {
    const course = yearGoal('average', { target: 8, direction: 'up', last_day: '2027-05-31' }, [['2027-02-01', 7]]);
    const { w, ids } = through(course, [(d) => Object.assign(d.goal, { last_day: '2027-07-31', target: 7 })]);
    expect(undo(w, ids[0]!).goals[0]).toMatchObject({ last_day: '2027-05-31', target: 8 });
    const better = { ...w, entries: w.entries.map((e) => ({ ...e, amount: 9 })) };
    expect(refusal(() => planUndoYearGoal(ids[0]!, better))).toEqual([['target', 'yearGoalAlready']]);
  });
  test('a field a later change wrote stays; with nothing left to take back, it is refused', () => {
    const { w, ids } = through(yearGoal('sum', { target: 12 }), [
      (d) => Object.assign(d.goal, { name: 'Read', color: 'teal' }),
      (d) => (d.goal.name = 'Read more'),
    ]);
    const once = undo(w, ids[0]!);
    expect(goalIn(once, once.goals[0]!.id).goal).toMatchObject({ name: 'Read more', color: null });
    const both = through(yearGoal('sum', { target: 12 }), [
      (d) => (d.goal.name = 'Read'),
      (d) => (d.goal.name = 'Read more'),
    ]);
    expect(refusal(() => planUndoYearGoal(both.ids[0]!, both.w))).toEqual([['history', 'yearGoalUndoLater']]);
  });
  test('the last day changed twice in a day: undoing the first leaves the second, its reminders too', () => {
    const { w, ids } = through(yearGoal('sum', { target: 12, reminders: 'half' }), [
      (d) => (d.goal.last_day = '2028-01-31'),
      (d) => Object.assign(d.goal, { last_day: '2028-02-29', name: 'Read' }),
    ]);
    expect(refusal(() => planUndoYearGoal(ids[0]!, w))).toEqual([['history', 'yearGoalUndoLater']]);
    const back = undo(w, ids[1]!);
    expect(back.goals[0]).toMatchObject({ last_day: '2028-01-31', reminders_from: TODAY, name: 'A goal' });
    expect(undo(back, ids[0]!).goals[0]).toMatchObject({ last_day: '2027-12-31', reminders_from: null });
  });
  test('the rules of today hold: a number already done, an item ticked since, one that would make it reached', () => {
    const { w, ids } = through(yearGoal('sum', { target: 12 }), [(d) => (d.goal.target = 20)]);
    const goal_id = w.goals[0]!.id;
    const entry = { ...yearGoal('sum', {}, [['2027-06-10', 15]]).entries[0]!, goal_id };
    expect(refusal(() => planUndoYearGoal(ids[0]!, { ...w, entries: [entry] }))).toEqual([
      ['target', 'yearGoalAlready'],
    ]);

    const dishes = yearGoal('checklist', {}, [
      ['Paella', '2027-02-01'],
      ['Ramen', null],
    ]);
    const added = through(dishes, [(d) => (d.items = [...d.items, { id: newId(), name: 'Curry' }])]);
    const tick = (name: string) => ({
      ...added.w,
      items: added.w.items.map((i) => (i.name === name ? { ...i, done_on: '2027-06-01' } : i)),
    });
    expect(refusal(() => planUndoYearGoal(added.ids[0]!, tick('Curry')))).toEqual([['items', 'yearGoalItemTicked']]);
    expect(refusal(() => planUndoYearGoal(added.ids[0]!, tick('Ramen')))).toEqual([['items', 'yearGoalLastItem']]);
    expect(refusal(() => planUndoYearGoal(added.ids[0]!, added.w))).toBeNull();
  });
});

/** A change picked at random: some of a goal's columns, or its items. */
function shake(draft: YearGoalDraft, def: YearGoalDef, today: string, random: () => number) {
  const whole = (from: number, to: number) => from + Math.floor(random() * (to - from + 1));
  const chance = (p: number) => random() < p;
  const { goal } = draft;
  if (chance(0.3)) goal.name = 'Name ' + whole(1, 9);
  if (chance(0.2)) goal.why = chance(0.5) ? '' : 'Because';
  if (chance(0.2)) goal.first_day = addDays(goal.first_day, whole(-20, 20));
  if (chance(0.3)) goal.last_day = chance(0.2) ? null : addDays(today, whole(-3, 400));
  if (chance(0.3) && goal.target !== null) goal.target += whole(-5, 5);
  if (chance(0.1) && goal.start_value !== null) goal.start_value += whole(-3, 3);
  if (chance(0.1) && goal.decimals !== null) goal.decimals = whole(0, 3);
  if (chance(0.2)) goal.reminders = (['none', 'half', 'thirds', 'quarters'] as const)[whole(0, 3)]!;
  if (chance(0.2)) goal.on_timeline = goal.on_timeline ? 0 : 1;
  if (def.goal.kind !== 'checklist') return;
  if (chance(0.4)) draft.items.splice(whole(0, draft.items.length - 1), 1);
  if (chance(0.3)) draft.items.splice(whole(0, draft.items.length), 0, { id: newId(), name: 'New' });
  if (chance(0.2)) draft.items.reverse();
}

/** A goal without when each row was last written, its items in any order. */
const unstamped = ({ items, ...rest }: YearGoalDef) =>
  JSON.parse(
    JSON.stringify({ ...rest, items: [...items].sort((a, b) => (a.id < b.id ? -1 : 1)) }, (key, value: unknown) =>
      key === 'updated_at' ? undefined : value,
    ),
  ) as unknown;

test('3,000 made-up goals edited at random: what is accepted is a goal the validator accepts, no edit makes one reached or stops it, and its Undo leaves it as it was', () => {
  const { next: random } = seeded(20271);
  const seen = { accepted: 0, refused: 0, undone: 0 };
  for (let n = 0; n < 3000; n++) {
    const def = randomYearGoal(random);
    const today = addDays(def.goal.first_day, Math.floor(random() * 500));
    const w = goalWorld([def], today);
    const id = def.goal.id;
    const draft = draftOf(w, id);
    shake(draft, def, today, random);
    const what = JSON.stringify({ n, today, def, draft });
    let plan;
    try {
      plan = planEditYearGoal(id, draft, w);
    } catch (e) {
      if (!(e instanceof YearGoalRefused)) throw e;
      seen.refused++;
      continue;
    }
    seen.accepted++;
    const after = written(w, plan.writes);
    const next = goalIn(after, id);
    expect(unstamped(next), what).toEqual(unstamped(plan.next)); // the rows written are the goal the plan says
    expect(validateYearGoal(next), what).toEqual([]);
    expect(reachedOn(next, today), what).toBe(reachedOn(def, today));
    const [change] = yearGoalHistoryOf(after.changes, id);
    if (!change) {
      expect(plan.writes, what).toEqual([]);
      continue;
    }
    const back = goalIn(written(after, planUndoYearGoal(change.id, after).writes), id);
    seen.undone++;
    const said = (d: YearGoalDef) => draftOf(goalWorld([d], today), id);
    expect(said(back), what).toEqual(said(def));
    expect(back.goal.reminders_from, what).toBe(def.goal.reminders_from);
  }
  expect(Math.min(...Object.values(seen))).toBeGreaterThan(500);
});
