// How far a year goal is: the number to say and the share of the way done; and what was added month by month
// (docs/specs/year-goals.md, "Progress").
import type { Day } from '../model/types';
import type { YearGoalDef } from './defs';
import { askedOf, averageOf, entriesOf, fromUnits, sumUnits, tickedOf, toUnits, valueOf } from './done';
import { addMonths } from './term';

export interface Progress {
  /** The sum, the last or the best value, the average, or how many are ticked; null when there is nothing to say. */
  now: number | null;
  /** The number beside it: the one to reach, or how many items are asked for. */
  asked: number | null;
  /** The share of the way, 1 for all of it; a sum and a checklist can go past it. Null for a kind that has none. */
  share: number | null;
}

export function progressOf(def: YearGoalDef): Progress {
  const { goal } = def;
  switch (goal.kind) {
    case 'sum': {
      const sum = sumUnits(def);
      const target = goal.target === null ? 0 : toUnits(def, goal.target);
      return { now: fromUnits(def, sum), asked: goal.target, share: target > 0 ? Math.max(0, sum / target) : null };
    }
    case 'value':
      return { now: valueOf(def)?.amount ?? null, asked: goal.target, share: shareOfWay(def) };
    case 'average':
      return { now: averageOf(def), asked: goal.target, share: null };
    case 'checklist': {
      const [ticked, asked] = [tickedOf(def).length, askedOf(def)];
      return { now: ticked, asked, share: asked > 0 ? ticked / asked : null };
    }
    case 'once':
      return { now: null, asked: null, share: null };
  }
}

/**
 * The share of the way as a whole percentage, rounded down, so 99.9% never says it is all of it; a sum and a checklist can go
 * past 100. Null for a kind that has none, and for a value with no start.
 */
export function percentOf(def: YearGoalDef): number | null {
  const whole = (done: number, all: number) => (all > 0 ? Math.floor((100 * Math.max(0, done)) / all) : null);
  const { kind, target } = def.goal;
  if (kind === 'sum') return target === null ? null : whole(sumUnits(def), toUnits(def, target));
  if (kind === 'checklist') return whole(tickedOf(def).length, askedOf(def));
  const way = kind === 'value' ? wayOf(def) : null;
  return way && whole(way.gone, way.all);
}

/** How much of the way from its start a value has gone, from 0 to 1; null with no start to count from. */
function shareOfWay(def: YearGoalDef): number | null {
  const way = wayOf(def);
  return way && way.gone / way.all;
}

/** The way a value has gone and all of it, in its smallest unit: from its start, never from zero. Nothing written is 0. */
export function wayOf(def: YearGoalDef): { gone: number; all: number } | null {
  const { start_value: start, target, direction } = def.goal;
  if (start === null || target === null) return null;
  const sign = direction === 'down' ? -1 : 1;
  const all = sign * (toUnits(def, target) - toUnits(def, start));
  if (all <= 0) return null;
  const now = valueOf(def)?.amount ?? start;
  return { gone: Math.min(all, Math.max(0, sign * (toUnits(def, now) - toUnits(def, start)))), all };
}

/**
 * What a goal has once it is past the number asked for, or an average, which hardly ever ends on it; null when there is nothing
 * more to say than that it was reached.
 */
export function pastAsked(def: YearGoalDef): number | null {
  const { kind, direction } = def.goal;
  const { now, asked } = progressOf(def);
  if (now === null || asked === null) return null;
  const isPast = direction === 'down' ? now < asked : now > asked;
  return isPast || (kind === 'average' && now !== asked) ? now : null;
}

/** What a month added: the sum of its entries, or how many items were ticked in it. */
export interface MonthAdded {
  /** 'YYYY-MM'. */
  month: string;
  added: number;
}

/**
 * What was added in each calendar month, from the first of the term to the one of `today` or of the last day, the months
 * with nothing too. Only a sum and a checklist add up: the others have none.
 */
export function addedByMonth(def: YearGoalDef, today: Day): MonthAdded[] {
  const { goal } = def;
  if ((goal.kind !== 'sum' && goal.kind !== 'checklist') || today < goal.first_day) return [];
  const units = new Map<string, number>();
  const add = (day: Day, n: number) => units.set(day.slice(0, 7), (units.get(day.slice(0, 7)) ?? 0) + n);
  if (goal.kind === 'sum') for (const e of entriesOf(def)) add(e.day, toUnits(def, e.amount));
  else for (const i of tickedOf(def)) add(i.done_on!, 1);
  // Up to today, or to the day its term ended or it was abandoned.
  const end = [goal.last_day, goal.abandoned_on, today].reduce<Day>((a, b) => (b !== null && b < a ? b : a), today);
  const out: MonthAdded[] = [];
  for (let first = goal.first_day.slice(0, 7) + '-01'; first <= end; first = addMonths(first, 1)) {
    const month = first.slice(0, 7);
    out.push({ month, added: fromUnits(def, units.get(month) ?? 0) });
  }
  return out;
}
