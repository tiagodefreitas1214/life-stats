// The end of a year goal, and after it (docs/specs/year-goals.md, "What can be done with a goal"): more time, abandon, take up
// again, delete and restore, each a step planned by `planStep` (yearGoalWriting.ts) with its entry in the goal's History; and
// do it again, which makes another goal and leaves this one as it is. No I/O.
//
// - Each is for some groups only, and is refused in the others. One that is already done writes nothing.
// - A goal taken up after its last day is judged then: reached on its last day, or out of time.
// - A deleted goal can be restored until it is erased, 7 days later (erase.ts). What its event missed is written then.
import { meets, type YearGoalDef } from '../goals/defs';
import { entriesOf } from '../goals/done';
import { standingOf } from '../goals/groups';
import { newId } from '../model/ids';
import type { Day } from '../model/types';
import { cancelErase } from './erase';
import type { YearGoal, YearGoalAgain, YearGoalDraft } from './types';
import {
  checkChange,
  checkedAsChanged,
  goalIn,
  planCreateYearGoal,
  planRemove,
  recorded,
  refuseGoal,
  spreadFrom,
  yearGoalDraftOf,
  yearGoalOf,
  type YearGoalPlan,
  type YearGoalWorld,
} from './yearGoals';

/** A new last day for a goal that is out of time: what was done stays, and its number is still to reach. */
export function planMoreTime(id: string, last_day: Day, w: YearGoalWorld): YearGoalPlan {
  const def = goalIn(w, id);
  if (standingOf(def, w.today).group !== 'out_of_time')
    refuseGoal(id, 'last_day', 'issue.yearGoalMoreTime', 'only a goal that is out of time takes more time');
  const goal = { ...def.goal, last_day };
  goal.reminders_from = spreadFrom(goal, w.today);
  checkedAsChanged(def.goal, goal, w.today);
  const next: YearGoalDef = { ...def, goal };
  checkChange(def, next, w.today);
  return recorded(def, next, 'more_time', w);
}

/** A goal given up, for now. */
export function planAbandon(id: string, w: YearGoalWorld): YearGoalPlan {
  const def = goalIn(w, id);
  const { group } = standingOf(def, w.today);
  if (group === 'reached') refuseGoal(id, 'goal', 'issue.yearGoalAbandonReached', 'it is already reached');
  if (group === 'abandoned') return { writes: [], next: def };
  return recorded(def, { ...def, goal: { ...def.goal, abandoned_on: w.today } }, 'abandon', w);
}

/** An abandoned goal taken up again, and looked at then: no reminder it missed waits. */
export function planTakeUp(id: string, w: YearGoalWorld): YearGoalPlan {
  const def = goalIn(w, id);
  if (standingOf(def, w.today).group !== 'abandoned') return { writes: [], next: def };
  const checked_on = def.goal.checked_on < w.today ? w.today : def.goal.checked_on;
  return recorded(def, { ...def, goal: { ...def.goal, abandoned_on: null, checked_on } }, 'take_up', w);
}

/** A goal deleted, with its erase asked for: abandoning it, or reaching it, was a step before. */
export function planDeleteYearGoal(id: string, w: YearGoalWorld): YearGoalPlan {
  const def = goalIn(w, id, true);
  if (def.goal.deleted_at !== null) return { writes: [], next: def };
  const { group } = standingOf(def, w.today);
  if (group !== 'abandoned' && group !== 'reached')
    refuseGoal(id, 'goal', 'issue.yearGoalDelete', 'only an abandoned or a reached goal can be deleted');
  return planRemove(def, w);
}

/** A deleted goal back as it was, and its erase cancelled. */
export function planRestoreYearGoal(id: string, w: YearGoalWorld): YearGoalPlan {
  const def = goalIn(w, id, true);
  if (def.goal.deleted_at === null) return { writes: [], next: def };
  const { writes, next } = recorded(def, { ...def, goal: { ...def.goal, deleted_at: null } }, 'restore', w);
  return { writes: [...writes, ...cancelErase(w.requests, 'year_goal', id, w.now)], next };
}

// ------------------------------------------------------------------ do it again

/**
 * The draft of a goal done again: the same definition, the term `again` says, and nothing done. A value starts from the last one
 * written while that is short of the number; past it, the user says where it starts (`start_value`), and usually a new number.
 */
export function draftAgain(goal: YearGoal, again: YearGoalAgain): YearGoalDraft {
  const { goal: fields, tag, items } = yearGoalDraftOf(goal);
  const { first_day, last_day } = again;
  const { target = fields.target, decimals = fields.decimals, reminders = fields.reminders } = again;
  const next = { ...fields, first_day, last_day, target, decimals, reminders };
  if (last_day === null) next.reminders = 'none';
  if (again.start_value !== undefined) next.start_value = again.start_value;
  else if (next.kind === 'value') {
    const last = entriesOf(goal).at(-1);
    if (last && meets(next, last.amount))
      refuseGoal(goal.goal.id, 'start_value', 'issue.yearGoalStartAgain', 'the last value written is past the number');
    if (last) next.start_value = last.amount;
  }
  return { goal: next, tag, items: items.map(({ name }) => ({ id: newId(), name })) };
}

/** A new goal like one that is out of time or reached, which doesn't change. */
export function planRepeatYearGoal(id: string, again: YearGoalAgain, w: YearGoalWorld): YearGoalPlan {
  const { group } = standingOf(goalIn(w, id), w.today);
  if (group !== 'out_of_time' && group !== 'reached')
    refuseGoal(id, 'goal', 'issue.yearGoalRepeat', 'only a goal that is out of time or reached is done again');
  return planCreateYearGoal(draftAgain(yearGoalOf(w, id), again), w);
}
