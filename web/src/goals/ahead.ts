// What a year goal still takes from today: how much is left, what it is for each month or week that is left, and how long
// that is (docs/specs/design/goals.md, "How numbers and words are said"). In whole numbers, as the pace: what it takes is
// rounded up, so whoever does it gets there.
import { daysFrom } from '../metrics/calendar';
import type { Day } from '../model/types';
import type { YearGoalDef } from './defs';
import { askedOf, fromUnits, sumUnits, tickedOf, toUnits, valueOf } from './done';
import { partsIn, partsOf, type PartUnit } from './term';

/** What is left to get to the number, never below 0; null for a kind with nothing to count, or with no value yet. */
export function leftOf(def: YearGoalDef): number | null {
  const { goal } = def;
  if (goal.kind === 'checklist') return Math.max(0, askedOf(def) - tickedOf(def).length);
  if (goal.target === null) return null;
  if (goal.kind === 'sum') return fromUnits(def, Math.max(0, toUnits(def, goal.target) - sumUnits(def)));
  if (goal.kind !== 'value') return null;
  const now = valueOf(def)?.amount ?? goal.start_value;
  return now === null ? null : leftFrom(def, now);
}

/** What is left for a value from `now` to its number, never below 0. */
export function leftFrom(def: YearGoalDef, now: number): number {
  const units = toUnits(def, def.goal.target ?? 0) - toUnits(def, now);
  return fromUnits(def, Math.max(0, def.goal.direction === 'down' ? -units : units));
}

/** What is left, spread over the parts that are left. */
export interface Each {
  /** A whole number of the goal's unit, rounded up. */
  amount: number;
  unit: PartUnit;
}

/**
 * What a sum or a checklist takes in each month or week from today on; null when there isn't one for each whole one that is
 * left, or not even one is, and for a goal with no last day: then what is left and the time say it better.
 */
export function eachPart(def: YearGoalDef, today: Day): Each | null {
  const { goal } = def;
  if ((goal.kind !== 'sum' && goal.kind !== 'checklist') || goal.last_day === null || today > goal.last_day)
    return null;
  const from = today > goal.first_day ? today : goal.first_day;
  const parts = partsIn(from, goal.last_day, partsOf(goal.first_day, goal.last_day).unit);
  const left = BigInt(toUnits(def, leftOf(def) ?? 0));
  const one = BigInt(toUnits(def, 1));
  if (parts.whole < 1 || left < BigInt(parts.whole) * one) return null;
  const all = BigInt(parts.all) * one;
  return { amount: Number((left * BigInt(parts.of) + all - 1n) / all), unit: parts.unit };
}

/** How long there is, said as people do: months with their halves, weeks, or days. */
export interface TimeLeft {
  /** With a half at most, and only for months. */
  n: number;
  unit: 'month' | 'week' | 'day';
}

/** From today to a last day, both included: under a month it is weeks, and under two weeks, days. */
export function timeLeft(today: Day, last: Day): TimeLeft {
  const months = partsIn(today, last, 'month');
  if (months.whole >= 1) return { n: Math.round((months.all / months.of) * 2) / 2, unit: 'month' };
  const days = daysFrom(today, last) + 1;
  return days < 14 ? { n: days, unit: 'day' } : { n: Math.round(days / 7), unit: 'week' };
}
