// How far the number of a goal can come down as it is changed (docs/specs/year-goals.md, "What can change, and what can't"): it
// always stays past what is already done, so a change never makes the goal reached.
import type { YearGoalDef } from './defs';
import { fromUnits, sumsByDay, tickedOf, toUnits, valueOf } from './done';

export interface Least {
  /** The nearest number that is still to reach. */
  n: number;
  /** For a goal that goes down it is the highest one. */
  is: 'least' | 'most';
}

/** Null while nothing done limits it: with nothing written, and for an average, which its end decides. */
export function leastTarget(def: YearGoalDef): Least | null {
  const { kind, direction } = def.goal;
  if (kind === 'sum') {
    // The most there was at the end of a day, not only what there is now.
    const most = Math.max(0, ...sumsByDay(def).map((d) => d.units));
    return most > 0 ? { n: fromUnits(def, most + 1), is: 'least' } : null;
  }
  if (kind === 'value') {
    const value = valueOf(def);
    if (!value) return null;
    const units = toUnits(def, value.amount);
    return direction === 'down'
      ? { n: fromUnits(def, units - 1), is: 'most' }
      : { n: fromUnits(def, units + 1), is: 'least' };
  }
  if (kind === 'checklist') {
    const ticked = tickedOf(def).length;
    return ticked ? { n: ticked + 1, is: 'least' } : null;
  }
  return null;
}
