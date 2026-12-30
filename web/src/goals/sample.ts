// A goal that isn't saved yet with made-up progress, for its card to be tried as it is made (docs/specs/design/goals.md,
// "Making a goal"): a third of the way there, a third of its term gone, so it goes well. The numbers come from the goal's
// own, as round as the ones the user typed, and nothing of this is ever stored.
import { addDays, daysFrom } from '../metrics/calendar';
import type { RowMaker } from '../model/rows';
import type { Day, YearGoalRow } from '../model/types';
import { decimalsNeeded } from '../util';
import type { YearGoalDef } from './defs';
import { askedOf, fromUnits, toUnits } from './done';
import { isPlusOne } from './drawing';
import { partsOf, partStart } from './term';

export interface Sample {
  def: YearGoalDef;
  /** The made-up today. */
  day: Day;
}

export function sampleOf(def: YearGoalDef, today: Day, rows: RowMaker): Sample {
  const { goal } = def;
  const day = dayIn(goal, today);
  const entry = (on: Day, amount: number) => rows.goalEntry(goal.id, on, amount);
  switch (goal.kind) {
    case 'sum': {
      const sum = third(toUnits(def, goal.target ?? 0), isPlusOne(goal) ? toUnits(def, 1) : null);
      return { def: sum ? { ...def, entries: [entry(goal.first_day, fromUnits(def, sum))] } : def, day };
    }
    case 'value': {
      const value = onTheWay(def);
      return { def: value === null ? def : { ...def, entries: [entry(day, value)] }, day };
    }
    case 'average': {
      const long = daysFrom(goal.first_day, day);
      const entries = around(def).map((n, i) => entry(addDays(goal.first_day, Math.floor((long * i) / 2)), n));
      return { def: { ...def, entries }, day };
    }
    case 'checklist': {
      const done = third(askedOf(def), 1);
      return {
        def: { ...def, items: def.items.map((i, at) => (at < done ? { ...i, done_on: goal.first_day } : i)) },
        day,
      };
    }
    case 'once':
      return { def, day };
  }
}

/** A third into the term, where a part of it begins; with no last day, today. */
function dayIn({ first_day: first, last_day: last }: YearGoalRow, today: Day): Day {
  if (last === null) return today > first ? today : first;
  const { whole, unit } = partsOf(first, last);
  return whole >= 3
    ? partStart(first, unit, Math.floor(whole / 3))
    : addDays(first, Math.floor(daysFrom(first, last) / 3));
}

/** A third of `all`, up to a whole `step`, or with none to two figures; 0 where that would be all of it. */
function third(all: number, step: number | null): number {
  const by = step ?? 10 ** Math.max(0, String(Math.ceil(all / 3)).length - 2);
  const part = Math.ceil(all / 3 / by) * by;
  return part < all ? part : 0;
}

/** What a number of the goal's moves by, in units: the last decimal the user typed, which may be fewer than it can have. */
const typedStep = ({ goal }: YearGoalDef, numbers: readonly number[]): number =>
  10 ** Math.max(0, (goal.decimals ?? 0) - Math.max(...numbers.map(decimalsNeeded)));

/** A value a third of the way from its start to its number; null with no start, and where nothing is between them. */
function onTheWay(def: YearGoalDef): number | null {
  const { start_value: start, target } = def.goal;
  if (start === null || target === null) return null;
  const way = toUnits(def, target) - toUnits(def, start);
  for (let step = typedStep(def, [start, target]); step >= 1; step /= 10) {
    const part = third(Math.abs(way), step);
    if (part) return fromUnits(def, toUnits(def, start) + Math.sign(way) * part);
  }
  return null;
}

/**
 * Three results with the number itself as their average: one under it, one as far over it, and it. The better one never
 * goes past the next power of ten, where most scales end: nobody gets an 11 out of 10.
 */
function around(def: YearGoalDef): number[] {
  const { goal } = def;
  const target = goal.target ?? 0;
  const units = toUnits(def, target);
  const step = typedStep(def, [target]);
  let far = Math.max(step, Math.round(Math.abs(units) / 20 / step) * step);
  if (target > 0 && !goal.time_format) {
    const power = Math.log10(target);
    const end = 10 ** (goal.direction === 'down' ? Math.floor(power) : Math.ceil(power));
    far = Math.min(far, Math.abs(toUnits(def, end) - units));
  }
  return [units - far, units + far, units].map((n) => fromUnits(def, n));
}
