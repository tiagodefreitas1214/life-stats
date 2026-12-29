// All that a year goal says on a day, in one reading, and what a change would do to it: what the page asks before saving
// ("it is reached", "it stops being reached", "the average goes from 8.2 to 8.06").
import type { Day } from '../model/types';
import type { YearGoalDef } from './defs';
import { standingOf, type Standing } from './groups';
import { paceOf, type PaceReading } from './pace';
import { progressOf, type Progress } from './progress';

export interface GoalReading extends Standing, Progress {
  /** Null when nothing is judged. */
  pace: PaceReading | null;
}

export const readYearGoal = (def: YearGoalDef, today: Day): GoalReading => ({
  ...standingOf(def, today),
  ...progressOf(def),
  pace: paceOf(def, today),
});

export interface Effect {
  before: GoalReading;
  after: GoalReading;
  /** It wasn't reached and it is, or the other way; null when that doesn't change. */
  reached: 'starts' | 'stops' | null;
}

export function effectOf(before: YearGoalDef, after: YearGoalDef, today: Day): Effect {
  const [a, b] = [readYearGoal(before, today), readYearGoal(after, today)];
  const [was, is] = [a.group === 'reached', b.group === 'reached'];
  return { before: a, after: b, reached: was === is ? null : is ? 'starts' : 'stops' };
}
