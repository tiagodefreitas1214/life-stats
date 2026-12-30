// The term of a year goal and the parts it is judged by: months counted from its first day, or weeks when it lasts three
// months or less (docs/specs/year-goals.md, "The pace").
import { addDays, daysFrom } from '../metrics/calendar';
import type { Day, YearGoalRow } from '../model/types';
import { PACE } from './numbers';

export type PartUnit = 'week' | 'month';

/**
 * How many parts a term has, as a fraction, because its last piece may not be whole: 1 January to 15 September is 8 months
 * and 15 of 30 days, 255/30. Kept in whole numbers so that nothing is decided by a rounding.
 */
export interface Parts {
  unit: PartUnit;
  /** The parts that are whole. */
  whole: number;
  /** All of them, times `of`. */
  all: number;
  of: number;
}

/** The day `n` months after `day`, or the last of that month when it is shorter: 31 January, 28 February, 31 March. */
export function addMonths(day: Day, n: number): Day {
  const month = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 + n;
  const [y, m] = [Math.floor(month / 12), (month % 12) + 1];
  const first = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`;
  const last = daysFrom(
    first,
    m === 12 ? `${String(y + 1).padStart(4, '0')}-01-01` : first.slice(0, 5) + `${String(m + 1).padStart(2, '0')}-01`,
  );
  return addDays(first, Math.min(Number(day.slice(8)), last) - 1);
}

/** The first day of part `n` (0 is the first one), always counted from the first day itself, so it never drifts. */
export const partStart = (first: Day, unit: PartUnit, n: number): Day =>
  unit === 'week' ? addDays(first, 7 * n) : addMonths(first, n);

/** The parts of a term, both days included: weeks up to three months, months when it is longer. */
export const partsOf = (first: Day, last: Day): Parts =>
  partsIn(first, last, last < addMonths(first, PACE.weeksUpTo) ? 'week' : 'month');

/** How many weeks or months there are from one day to another, both included. */
export function partsIn(first: Day, last: Day, unit: PartUnit): Parts {
  let whole = 0;
  while (addDays(partStart(first, unit, whole + 1), -1) <= last) whole++;
  const start = partStart(first, unit, whole);
  const of = daysFrom(start, partStart(first, unit, whole + 1));
  return { unit, whole, all: whole * of + daysFrom(start, last) + 1, of };
}

/** How many whole parts are judged on `day`: those that ended long enough before it. */
export function partsJudged(first: Day, parts: Parts, day: Day): number {
  let judged = 0;
  while (judged < parts.whole && addDays(partStart(first, parts.unit, judged + 1), PACE.judgedAfter) <= day) judged++;
  return judged;
}

/** Whether a day is in the goal's term. */
export const inTerm = (goal: Pick<YearGoalRow, 'first_day' | 'last_day'>, day: Day): boolean =>
  day >= goal.first_day && (goal.last_day === null || day <= goal.last_day);
