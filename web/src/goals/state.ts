// How a year goal is going, as one state for the page to say with its sign and its word (docs/specs/design/goals.md, "How it
// is going"): its group, that it hasn't started, its pace, or that nothing is judged and why.
import type { Day } from '../model/types';
import { isJudgedAtTheEnd, type YearGoalDef } from './defs';
import { entriesOf } from './done';
import type { Pace } from './pace';
import { percentOf } from './progress';
import type { GoalReading } from './reading';
import { partsJudged, partsOf } from './term';

export type GoalState =
  /** Its group, and since when. */
  | { is: 'reached' | 'abandoned' | 'out_of_time'; day: Day }
  /** It begins on `day`. */
  | { is: 'not_started'; day: Day }
  /** Judged: a sum, a checklist or a value at the end, by its parts. */
  | { is: Pace }
  /** An average so far: whether it meets the number as it is now. */
  | { is: 'on_target' | 'off_target' }
  /** No part of it is judged yet. */
  | { is: 'just_started' }
  /** A value or an average with nothing written, so with nothing to judge. */
  | { is: 'nothing_written' }
  /** Never judged: no last day, or a value that counts at some point. */
  | { is: 'own_pace'; percent: number | null }
  /** Done or not, and not yet. */
  | { is: 'not_yet' };

export function stateOf(def: YearGoalDef, reading: GoalReading, today: Day): GoalState {
  const { goal } = def;
  const { group, day, pace } = reading;
  if (group !== 'active') return { is: group, day: day! };
  if (today < goal.first_day) return { is: 'not_started', day: goal.first_day };
  if (goal.kind === 'once') return { is: 'not_yet' };
  if ((goal.kind === 'value' || goal.kind === 'average') && !entriesOf(def).length) return { is: 'nothing_written' };
  if (goal.last_day === null || (goal.kind === 'value' && !isJudgedAtTheEnd(goal)))
    return { is: 'own_pace', percent: percentOf(def) };
  if (!pace) return { is: 'just_started' };
  if (goal.kind === 'average') return { is: pace.pace === 'well' ? 'on_target' : 'off_target' };
  // A value is judged on the day it was written: one of the first days is still fine long after the start.
  const started = partsJudged(goal.first_day, partsOf(goal.first_day, goal.last_day), today) > 0;
  return started ? { is: pace.pace } : { is: 'just_started' };
}
