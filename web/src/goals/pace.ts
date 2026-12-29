// Whether an active year goal is going well (docs/specs/year-goals.md, "The pace"). Its number is divided evenly over the
// term, and it is judged only by the parts of it that ended a week ago or more. Everything is compared in whole numbers,
// with BigInt because they are multiplied together: seven twelfths of 12 is 7, and never 6.999999999.
import type { Day } from '../model/types';
import type { YearGoalDef } from './defs';
import { askedOf, averageMeets, entriesOf, fromUnits, sumUnits, tickedOf, toUnits, valueOf } from './done';
import { standingOf } from './groups';
import { PACE } from './numbers';
import { wayOf } from './progress';
import { partsJudged, partsOf, type Parts } from './term';

export type Pace = 'well' | 'behind' | 'far_behind';

export interface PaceReading {
  pace: Pace;
  /** What should be done by now, for a sum and a checklist. */
  asked: number | null;
  /** The day it is judged on: today, or for a value the day it was written. */
  on: Day;
  /** The parts judged by then, and the parts in all (8.5 months); null for an average, which isn't judged by them. */
  judged: number | null;
  parts: number | null;
}

/** How a goal goes; null when nothing is judged. */
export function paceOf(def: YearGoalDef, today: Day): PaceReading | null {
  const { goal } = def;
  if (goal.last_day === null || today < goal.first_day || standingOf(def, today).group !== 'active') return null;
  if (goal.kind === 'average') {
    if (!entriesOf(def).length) return null;
    return { pace: averageMeets(def) ? 'well' : 'behind', asked: null, on: today, judged: null, parts: null };
  }
  const parts = partsOf(goal.first_day, goal.last_day);
  if (goal.kind === 'sum' && goal.target !== null) {
    const target = toUnits(def, goal.target);
    const judged = partsJudged(goal.first_day, parts, today);
    const asked = askedBy(target, judged, parts);
    const pace = judge(sumUnits(def) < asked, sumUnits(def), target, judged, parts);
    return { pace, asked: fromUnits(def, asked), on: today, judged, parts: parts.all / parts.of };
  }
  if (goal.kind === 'checklist') {
    const [ticked, target] = [tickedOf(def).length, askedOf(def)];
    const judged = partsJudged(goal.first_day, parts, today);
    const asked = askedBy(target, judged, parts);
    return {
      pace: judge(ticked < asked, ticked, target, judged, parts),
      asked,
      on: today,
      judged,
      parts: parts.all / parts.of,
    };
  }
  const way = wayOf(def);
  const value = valueOf(def);
  if (goal.kind === 'value' && goal.counts === 'end' && way && value) {
    const judged = partsJudged(goal.first_day, parts, value.day);
    // Its share of the way against the share of the parts: gone / all < judged / parts.
    const behind = big(way.gone) * big(parts.all) < big(way.all) * big(judged) * big(parts.of);
    return {
      pace: judge(behind, way.gone, way.all, judged, parts),
      asked: null,
      on: value.day,
      judged,
      parts: parts.all / parts.of,
    };
  }
  return null;
}

const big = BigInt;

/** The number × parts judged ÷ parts in all, rounded down to the goal's smallest unit. */
const askedBy = (target: number, judged: number, parts: Parts): number =>
  Number((big(target) * big(judged) * big(parts.of)) / big(parts.all));

/**
 * Behind, or far behind when what is left needs twice the first pace from now on:
 * (1 − done ÷ target) ≥ 2 × (1 − judged ÷ parts in all).
 */
function judge(behind: boolean, done: number, target: number, judged: number, parts: Parts): Pace {
  if (!behind || judged === 0) return 'well';
  const left = big(target - done) * big(parts.all);
  const first = big(target) * big(parts.all - judged * parts.of);
  return left >= big(PACE.farBehind) * first ? 'far_behind' : 'behind';
}
