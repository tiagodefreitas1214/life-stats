// When a year goal asks to be checked, and which goals are waiting for it (docs/specs/year-goals.md, "Reminders").
import { addDays, daysFrom } from '../metrics/calendar';
import type { Day, YearGoalReminders } from '../model/types';
import { isJudgedAtTheEnd, type YearGoalDef } from './defs';
import { goalsByGroup, GROUPS, isOver, standingOf } from './groups';

/** In how many pieces each choice divides the term. */
const PIECES: Record<YearGoalReminders, number> = { none: 1, half: 2, thirds: 3, quarters: 4 };

/**
 * The days a goal asks to be checked, in order: spread over its term, or over what was left of it when its last day was
 * changed. Two on one day are one, and none falls on the first or the last day.
 */
export function reminderDays({ goal }: YearGoalDef): Day[] {
  if (goal.last_day === null) return [];
  const from =
    goal.reminders_from !== null && goal.reminders_from > goal.first_day ? goal.reminders_from : goal.first_day;
  const days = daysFrom(from, goal.last_day) + 1;
  const pieces = PIECES[goal.reminders];
  const out = new Set<Day>();
  for (let k = 1; k < pieces; k++) {
    const day = addDays(from, Math.round((days * k) / pieces));
    if (day > from && day < goal.last_day) out.add(day);
  }
  return [...out];
}

/** A goal that waits to be checked: since which day, and whether for a reminder or because its term ended. */
export interface Waiting {
  goalId: string;
  why: 'reminder' | 'ended';
  day: Day;
}

/**
 * What a goal waits for, one thing at most; null when it doesn't. The latest reminder since it was last checked, while it
 * is active; or that its last day is over, when it wasn't reached before, reminders or not: how it ended has to be said.
 */
export function waitingFor(def: YearGoalDef, today: Day): Waiting | null {
  const { goal } = def;
  if (goal.abandoned_on !== null) return null;
  const { group } = standingOf(def, today);
  if (isOver(def, today)) {
    const unsaid = group === 'out_of_time' || (group === 'reached' && isJudgedAtTheEnd(goal));
    const day = addDays(goal.last_day!, 1);
    return unsaid && goal.checked_on < day ? { goalId: goal.id, why: 'ended', day } : null;
  }
  if (group !== 'active') return null;
  const day = reminderDays(def)
    .filter((d) => d <= today)
    .at(-1);
  return day !== undefined && day > goal.checked_on ? { goalId: goal.id, why: 'reminder', day } : null;
}

/** Every goal that waits to be checked, in the order the goals are shown. */
export function waitingGoals(defs: readonly YearGoalDef[], today: Day): Waiting[] {
  const groups = goalsByGroup(defs, today);
  return GROUPS.flatMap((g) => groups[g]).flatMap((def) => waitingFor(def, today) ?? []);
}
