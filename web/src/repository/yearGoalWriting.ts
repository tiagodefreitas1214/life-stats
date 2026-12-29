// Writing in a year goal (docs/specs/year-goals.md, "What is written: entries"): what was added, a value or a result, a ticked
// item, "I did it", and that it was looked at. Each is a step both repositories carry out on the same plan, and the page can
// ask what one would do before saving it (`planStep`, then goals/reading.ts). No I/O.
//
// - What was done has the day it was done, in the goal's term and never after today.
// - Nothing is written in an abandoned goal. One that is reached or out of time still takes what was done in its term.
// - What is written is not in the goal's History: a deleted entry stays marked, and is restored.
import type { YearGoalDef } from '../goals/defs';
import { standingOf } from '../goals/groups';
import { effectOf, type Effect } from '../goals/reading';
import { waitingFor } from '../goals/reminders';
import { validateYearGoal } from '../goals/validate';
import type { Issue } from '../metrics/validate';
import { makeRows } from '../model/rows';
import type { Day, GoalEntryRow, GoalItemRow, TableName } from '../model/types';
import type { GoalDone, GoalEntryDraft, YearGoalStep } from './types';
import { rowsChanged } from './yearGoalHistory';
import { planUndoYearGoal } from './yearGoalUndo';
import { goalIn, planEditYearGoal, refuseFirst, refuseGoal, type YearGoalPlan, type YearGoalWorld } from './yearGoals';

/** The goal of the entry or the item a step names, deleted ones too. */
export function goalOf(w: YearGoalWorld, step: YearGoalStep): string {
  const row =
    'item' in step ? w.items.find((i) => i.id === step.item) : w.entries.find((e) => 'id' in step && e.id === step.id);
  if (!row) throw new Error('item' in step ? 'no such item' : 'no such entry');
  return row.goal_id;
}

/** What a step of a goal writes, checked. */
export function planStep(goalId: string, step: YearGoalStep, w: YearGoalWorld): YearGoalPlan {
  const def = goalIn(w, goalId);
  switch (step.do) {
    case 'edit':
      return planEditYearGoal(goalId, step.draft, w);
    case 'undo': {
      if (!w.changes.some((c) => c.id === step.change && c.goal_id === goalId)) throw new Error('no such change');
      return planUndoYearGoal(step.change, w);
    }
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

/** What a step would do to a goal: how it is before and after. */
export const effectOfStep = (goalId: string, step: YearGoalStep, w: YearGoalWorld): Effect =>
  effectOf(goalIn(w, goalId), planStep(goalId, step, w).next, w.today);
