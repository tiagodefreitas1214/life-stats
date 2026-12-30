// What a goal is written with, and what its box starts from (docs/specs/design/goals.md, "Writing in a goal"): "+1", an amount
// to add, a value, a result, "I did it" or the items themselves; the day, the number − and + move, by how much, and the
// user's own usual amounts.
import { MAX_AMOUNT } from '../model/limits';
import type { Day, YearGoalRow } from '../model/types';
import { mostUsed } from '../metrics/usual';
import type { YearGoalDef } from './defs';
import { entriesOf, fromUnits, toUnits } from './done';
import { isPlusOne } from './drawing';
import { isOver, standingOf } from './groups';
import { BOX } from './numbers';

/** A sum with "+1" or "Add", a value, a result of an average, "I did it", or a checklist's items. */
export type WrittenWith = 'plus' | 'add' | 'value' | 'result' | 'once' | 'items';

/** Whether something can be written in a goal today, or changed in it: never before it starts, nor in an abandoned one. */
export const isWritable = (def: YearGoalDef, today: Day): boolean =>
  today >= def.goal.first_day && standingOf(def, today).group !== 'abandoned';

/**
 * How a goal is written in today; null when it isn't: before it starts, abandoned, or done already. Out of time, "+1" is
 * "Add": what was done then has a day of its own.
 */
export function writtenWith(def: YearGoalDef, today: Day): WrittenWith | null {
  const { goal } = def;
  if (!isWritable(def, today)) return null;
  switch (goal.kind) {
    case 'sum':
      return isPlusOne(goal) && !isOver(def, today) ? 'plus' : 'add';
    case 'value':
      return 'value';
    case 'average':
      return 'result';
    case 'checklist':
      return 'items';
    case 'once':
      return goal.done_on === null ? 'once' : null;
  }
}

/** The days something can be written on: those of the term, up to today. The box starts on the last of them. */
export const daysToWrite = (goal: Pick<YearGoalRow, 'first_day' | 'last_day'>, today: Day): { min: Day; max: Day } => ({
  min: goal.first_day,
  max: goal.last_day !== null && goal.last_day < today ? goal.last_day : today,
});

/** The value a goal had last, by its day, which a new one starts from. */
export const lastValue = (def: YearGoalDef): number | null => entriesOf(def).at(-1)?.amount ?? null;

/**
 * What − and + move by: 1 for a sum, or the least it can hold when its number is under 1; a second or a minute of a time; and
 * for a value or an average, what the numbers in use say, never the decimals it admits: 1 while where it starts, what is
 * wanted and all that was written are whole, and 0.1 once one of them isn't.
 */
export function stepOf(def: YearGoalDef): number {
  const { goal } = def;
  if (goal.time_format) return 1;
  if (goal.kind === 'sum') return (goal.target ?? 1) < 1 ? 10 ** -(goal.decimals ?? 0) : 1;
  const used = [goal.start_value, goal.target, ...entriesOf(def).map((e) => e.amount)];
  return used.every((n) => n === null || Number.isInteger(n)) ? 1 : BOX.step;
}

/** One step from the number in the box; from an empty one, from where the goal is. A sum and a time never go below 0. */
export function stepped(def: YearGoalDef, from: number | null, dir: 1 | -1): number {
  const { goal } = def;
  const start = goal.kind === 'sum' ? 0 : (lastValue(def) ?? goal.start_value ?? goal.target ?? 0);
  const next = fromUnits(def, toUnits(def, from ?? start) + dir * toUnits(def, stepOf(def)));
  const least = goal.kind === 'sum' || goal.time_format ? 0 : -MAX_AMOUNT;
  return Math.min(MAX_AMOUNT, Math.max(least, next));
}

/** The amounts the user wrote most often in a sum, added or taken away; none until a few differ. */
export const usualAmounts = (def: YearGoalDef): number[] =>
  def.goal.kind === 'sum'
    ? mostUsed(
        entriesOf(def).map((e) => ({ n: Math.abs(e.amount), at: e.created_at })),
        BOX.usual,
      )
    : [];
