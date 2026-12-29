// Taking a change of a year goal back, as a change of its own (ADR 0016, 0026). No I/O.
//
// - Each column the change wrote goes back, if it still holds what the change wrote: a later change of it stays. An item it
//   added is taken out, and one it took out comes back. From when the reminders are spread goes with the last day.
// - The goal it leaves goes through the same rules as an edit, so an Undo that would break one of today's is refused, and says
//   why. Only the last day may be one already past, because it is one the goal had.
// - Undoing an undo puts the first change back.
// - Making a goal is undone by deleting it, while nothing is written in it.
import { live, type YearGoalDef } from '../goals/defs';
import type { Day } from '../model/types';
import { undoneBy } from './history';
import { same } from './rowset';
import type { YearGoalChangeKind } from './types';
import { goalChangesOf, rowIn } from './yearGoalHistory';
import {
  checkChange,
  checkedAsChanged,
  goalIn,
  planRemove,
  recorded,
  refuseGoal,
  type YearGoalPlan,
  type YearGoalWorld,
} from './yearGoals';

/** The changes an Undo takes back column by column. The rest are undone by their opposite. */
const UNDOABLE: ReadonlySet<YearGoalChangeKind> = new Set(['edit', 'undo', 'more_time']);

export function planUndoYearGoal(changeId: string, w: YearGoalWorld): YearGoalPlan {
  const goalId = w.changes.find((c) => c.id === changeId)?.goal_id;
  if (!goalId) throw new Error('no such change');
  const def = goalIn(w, goalId);
  const history = goalChangesOf(w.changes, goalId);
  const change = history.find((c) => c.row.id === changeId)!;
  const refuse = (code: string, reason: string) => refuseGoal(goalId, 'history', code, reason);

  if (change.kind === 'create') {
    if (isWrittenIn(def))
      refuse('issue.yearGoalUndoWritten', "something is written in it, so making it can't be undone");
    return planRemove(def, w);
  }
  if (!UNDOABLE.has(change.kind))
    refuse('issue.yearGoalUndoState', 'abandoning, taking up, deleting and restoring are undone by their opposite');
  if (undoneBy(history).get(changeId)) refuse('issue.undoTwice', 'this change was already undone');

  const next = structuredClone(def);
  for (const [key, is] of Object.entries(change.after.rows)) {
    const row = rowIn(next, key) as unknown as Record<string, unknown> | undefined;
    if (!row || !is) continue;
    const was = change.before.rows[key];
    if (was) {
      for (const [column, value] of Object.entries(was)) if (same(row[column], is[column])) row[column] = value;
    } else if (row.deleted_at === null) row.deleted_at = w.now;
  }
  const from = change.before.rows['year_goals/' + goalId]?.reminders_from;
  next.goal.reminders_from =
    next.goal.last_day === def.goal.last_day || from === undefined ? def.goal.reminders_from : (from as Day | null);
  checkedAsChanged(def.goal, next.goal, w.today);
  checkChange(def, next, w.today, true);
  const plan = recorded(def, next, 'undo', w, { undoes: changeId });
  if (!plan.writes.length) refuse('issue.yearGoalUndoLater', 'a later change wrote it again: undo that one first');
  return plan;
}

/** Whether anything was done in a goal and is still there. */
const isWrittenIn = ({ goal, entries, items }: YearGoalDef): boolean =>
  goal.done_on !== null || live(entries).length > 0 || live(items).some((i) => i.done_on !== null);
