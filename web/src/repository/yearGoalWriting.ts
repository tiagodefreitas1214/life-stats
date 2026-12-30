// Writing in a year goal (docs/specs/year-goals.md, "What is written: entries"): what was added, a value or a result, a ticked
// item, "I did it", and that it was looked at. Each is a step both repositories carry out on the same plan, and the page can
// ask what one would do before saving it (`planStep`, then goals/reading.ts). No I/O.
//
// - What was done has the day it was done, in the goal's term and never after today.
// - A new total for a sum is one step, and so one save: an entry of what is missing, or what was written last taken back
//   (goals/total.ts), with an Undo that puts back exactly that.
// - What ends a goal, or brings it back, is a step too (yearGoalEnds.ts), as an edit and an Undo are.
// - Nothing is written in an abandoned goal. One that is reached or out of time still takes what was done in its term.
// - What is written is not in the goal's History: a deleted entry stays marked, and is restored.
// - Every step passes through `planStep`, the one place that also writes the goal's event (yearGoalEvents.ts).
import type { YearGoalDef } from '../goals/defs';
import { fromUnits, sumUnits, toUnits } from '../goals/done';
import { standingOf } from '../goals/groups';
import { effectOf } from '../goals/reading';
import { waitingFor } from '../goals/reminders';
import { takenBack } from '../goals/total';
import { fitsDecimals, validateYearGoal } from '../goals/validate';
import type { Issue } from '../metrics/validate';
import { MAX_AMOUNT } from '../model/limits';
import { makeRows } from '../model/rows';
import type { Day, GoalEntryRow, GoalItemRow, TableName } from '../model/types';
import type {
  EventChoice,
  GoalDone,
  GoalEntryDraft,
  GoalTotal,
  TotalUndo,
  YearGoalEffect,
  YearGoalStep,
} from './types';
import { asksAboutEvent, eventWrites } from './yearGoalEvents';
import { rowsChanged } from './yearGoalHistory';
import { planAbandon, planDeleteYearGoal, planMoreTime, planRestoreYearGoal, planTakeUp } from './yearGoalEnds';
import { planUndoYearGoal } from './yearGoalUndo';
import { goalIn, planEditYearGoal, refuseFirst, refuseGoal, type YearGoalPlan, type YearGoalWorld } from './yearGoals';

/** The goal of the entry, the item or the change a step names, deleted ones too. */
export function goalOf(w: YearGoalWorld, step: YearGoalStep): string {
  if (step.do === 'undoTotal') return step.undo.goalId;
  const [what, rows, id] =
    'item' in step
      ? ['item', w.items, step.item]
      : 'change' in step
        ? ['change', w.changes, step.change]
        : ['entry', w.entries, 'id' in step ? step.id : ''];
  const row = rows.find((r) => r.id === id);
  if (!row) throw new Error('no such ' + what);
  return row.goal_id;
}

/**
 * All a step of a goal writes, checked, its event on the Timeline included. `choice` says whether that one stays when the step
 * takes the goal back under its number; without it, such a step is refused.
 */
export function planStep(goalId: string, step: YearGoalStep, w: YearGoalWorld, choice?: EventChoice): YearGoalPlan {
  const { writes, next } = goalAfter(goalId, step, w);
  const was = goalIn(w, goalId, true);
  const made = writes.flatMap((x) => (x.table === 'tags' && 'insert' in x ? [x.insert] : []));
  return {
    writes: [...writes, ...eventWrites(was.goal.deleted_at === null ? was : null, next, w, choice, made)],
    next,
  };
}

/** The goal after a step, and what it writes of the goal itself. */
function goalAfter(goalId: string, step: YearGoalStep, w: YearGoalWorld): YearGoalPlan {
  // Only these two know a deleted goal: one is already so, and the other brings it back.
  const def = goalIn(w, goalId, step.do === 'delete' || step.do === 'restore');
  switch (step.do) {
    case 'edit':
      return planEditYearGoal(goalId, step.draft, w);
    case 'undo':
      if (goalOf(w, step) !== goalId) throw new Error('no such change');
      return planUndoYearGoal(step.change, w);
    case 'moreTime':
      return planMoreTime(goalId, step.last_day, w);
    case 'abandon':
      return planAbandon(goalId, w);
    case 'takeUp':
      return planTakeUp(goalId, w);
    case 'delete':
      return planDeleteYearGoal(goalId, w);
    case 'restore':
      return planRestoreYearGoal(goalId, w);
    case 'addEntry': {
      const { day, amount, note } = cleanEntry(step.entry);
      const entry = makeRows(w.profileId, w.now).goalEntry(goalId, day, amount, { note });
      return write(def, { ...def, entries: [...def.entries, entry] }, w, { table: 'goal_entries', id: entry.id, day });
    }
    case 'editEntry':
      return withEntry(def, step.id, false, cleanEntry(step.entry), w);
    case 'deleteEntry':
      return withEntry(def, step.id, false, { deleted_at: w.now }, w);
    case 'restoreEntry':
      return withEntry(def, step.id, true, { deleted_at: null }, w);
    case 'setTotal':
      return withTotal(def, step.total, w);
    case 'undoTotal':
      return withoutTotal(def, step.undo, w);
    case 'tick':
      return withItem(def, step.item, { done_on: step.done.day, note: step.done.note?.trim() ?? '' }, w);
    case 'untick':
      return withItem(def, step.item, { done_on: null, note: '' }, w);
    case 'finish':
      return withDone(def, step.done, w);
    case 'unfinish':
      return withDone(def, null, w);
  }
}

/** That the goal was looked at: stored only when it was waiting to be checked. */
export function planSee(goalId: string, w: YearGoalWorld): YearGoalPlan {
  const def = goalIn(w, goalId);
  if (!waitingFor(def, w.today)) return { writes: [], next: def };
  const next = { ...def, goal: { ...def.goal, checked_on: w.today } };
  return { writes: rowsChanged(def, next, w.now).writes, next };
}

const cleanEntry = ({ day, amount, note }: GoalEntryDraft) => ({ day, amount, note: note?.trim() ?? '' });

/** An entry with some columns changed: a live one, or with `deleted` one that is to come back. */
function withEntry(def: YearGoalDef, id: string, deleted: boolean, set: Partial<GoalEntryRow>, w: YearGoalWorld) {
  const row = def.entries.find((e) => e.id === id && (deleted || e.deleted_at === null));
  if (!row) throw new Error('no such entry');
  const next = { ...row, ...set };
  const at: At = { table: 'goal_entries', id, day: next.deleted_at === null ? next.day : null };
  return write(def, { ...def, entries: def.entries.map((e) => (e.id === id ? next : e)) }, w, at);
}

/** A sum brought to a new total: one entry more, or what was written last taken back. */
function withTotal(def: YearGoalDef, { total, day, note }: GoalTotal, w: YearGoalWorld): YearGoalPlan {
  const { goal } = def;
  const refuse = (...why: [code: string, reason: string, values?: Issue['values']]) =>
    refuseGoal(goal.id, 'total', ...why);
  if (goal.kind !== 'sum') refuse('issue.yearGoalNotForKind', 'only a sum has a total to write');
  if (!Number.isFinite(total) || total > MAX_AMOUNT)
    refuse('issue.yearGoalLimit', `must be a number up to ${MAX_AMOUNT}`, { max: MAX_AMOUNT });
  if (total < 0) refuse('issue.yearGoalTotalBelow', 'a total is 0 or more');
  const decimals = goal.decimals ?? 0;
  if (!fitsDecimals(total, decimals))
    refuse('issue.yearGoalDecimals', `must have at most ${decimals} decimals`, { max: decimals });

  const more = toUnits(def, total) - sumUnits(def);
  if (more > 0) return goalAfter(goal.id, { do: 'addEntry', entry: { day, amount: fromUnits(def, more), note } }, w);
  const { gone, smaller } = takenBack(def, total);
  const entries = def.entries.map((e) =>
    gone.includes(e) ? { ...e, deleted_at: w.now } : e === smaller?.entry ? { ...e, amount: smaller.amount } : e,
  );
  return write(def, { ...def, entries }, w, { table: 'goal_entries', id: goal.id, day: null });
}

/** What a new total did, from the goal before it and after; null when it changed nothing. */
export function totalUndo(before: YearGoalDef, after: YearGoalDef): TotalUndo | null {
  const was = new Map(before.entries.map((e) => [e.id, e]));
  const undo: TotalUndo = { goalId: before.goal.id, added: null, gone: [], smaller: null };
  for (const { id, amount, deleted_at } of after.entries) {
    const old = was.get(id);
    if (!old) undo.added = id;
    else if (old.deleted_at === null && deleted_at !== null) undo.gone.push(id);
    else if (old.amount !== amount) undo.smaller = { id, from: old.amount, to: amount };
  }
  return undo.added || undo.gone.length || undo.smaller ? undo : null;
}

/** The Undo of a new total. An entry that was deleted, restored or changed since then stays as it is now. */
function withoutTotal(def: YearGoalDef, { added, gone, smaller }: TotalUndo, w: YearGoalWorld): YearGoalPlan {
  const entries = def.entries.map((e) => {
    if (e.deleted_at !== null) return gone.includes(e.id) ? { ...e, deleted_at: null } : e;
    if (e.id === added) return { ...e, deleted_at: w.now };
    return e.id === smaller?.id && e.amount === smaller.to ? { ...e, amount: smaller.from } : e;
  });
  return write(def, { ...def, entries }, w, { table: 'goal_entries', id: def.goal.id, day: null });
}

function withItem(def: YearGoalDef, id: string, set: Partial<GoalItemRow>, w: YearGoalWorld) {
  const row = def.items.find((i) => i.id === id && i.deleted_at === null);
  if (!row) throw new Error('no such item');
  const items = def.items.map((i) => (i.id === id ? { ...row, ...set } : i));
  return write(def, { ...def, items }, w, { table: 'goal_items', id, day: set.done_on ?? null });
}

/** "I did it", on a day and maybe in words; null takes it back. */
function withDone(def: YearGoalDef, done: GoalDone | null, w: YearGoalWorld) {
  if (def.goal.kind !== 'once')
    refuseGoal(def.goal.id, 'done_on', 'issue.yearGoalNotForKind', 'only "done or not" is done by saying so');
  const goal = { ...def.goal, done_on: done?.day ?? null, done_words: done?.words?.trim() || null };
  return write(def, { ...def, goal }, w, { table: 'year_goals', id: goal.id, day: goal.done_on });
}

/** The row a step writes, and the day it says something was done, if it does. */
interface At {
  table: TableName;
  id: string;
  day: Day | null;
}

/** The rows of a step, once it may be written: the goal isn't abandoned, the day isn't to come, and the goal stays valid. */
function write(def: YearGoalDef, next: YearGoalDef, w: YearGoalWorld, { table, id, day }: At): YearGoalPlan {
  const { goal } = def;
  if (standingOf(def, w.today).group === 'abandoned')
    refuseGoal(goal.id, 'goal', 'issue.yearGoalAbandoned', 'an abandoned goal is taken up before writing in it');
  const issues: Issue[] = validateYearGoal(next);
  const field = table === 'goal_entries' ? 'day' : 'done_on';
  if (day !== null && day > w.today && !issues.some((i) => i.id === id && i.field === field))
    issues.unshift({ field, code: 'issue.yearGoalFuture', reason: `${day} is still to come`, table, id });
  refuseFirst(issues);
  return { writes: rowsChanged(def, next, w.now).writes, next };
}

/** What a step would do to a goal: how it is before and after, and whether it has to ask about its event. */
export function effectOfStep(goalId: string, step: YearGoalStep, w: YearGoalWorld): YearGoalEffect {
  const [def, { next }] = [goalIn(w, goalId, true), goalAfter(goalId, step, w)];
  // Copies, as every answer of a repository: what it says mustn't change once the step is saved.
  const takes = step.do === 'setTotal' ? structuredClone(takenBack(def, step.total.total)) : null;
  return { ...effectOf(def, next, w.today), asksEvent: asksAboutEvent(def, next, w), takes };
}
