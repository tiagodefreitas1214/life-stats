// "Month by month" of a goal that adds up (docs/specs/design/goals.md, "The goal, open"): what each month of its term added,
// also the months still to come, or each year when there are too many to draw. And a value over its term, as shares of the
// drawing from 0 to 1.
import { daysFrom } from '../metrics/calendar';
import type { Day, GoalEntryRow } from '../model/types';
import type { YearGoalDef } from './defs';
import { entriesOf, fromUnits, toUnits } from './done';
import { addedByMonth } from './progress';
import { addMonths } from './term';

/** A month or a year of the term: its first day, and what it added; null while it is still to come. */
export interface Added {
  first: Day;
  added: number | null;
}
export interface AddedOver {
  by: 'month' | 'year';
  all: Added[];
}

/**
 * What a sum or a checklist added over its term, by month, or by year when more months than `fit` are too many. Null with
 * nothing written, and when there is only one: the number says it already.
 */
export function addedOver(def: YearGoalDef, today: Day, fit: number): AddedOver | null {
  const months = addedByMonth(def, today);
  if (!months.some((m) => m.added !== 0)) return null;
  const all = months.map(({ month, added }): Added => ({ first: month + '-01', added }));
  const { last_day, abandoned_on } = def.goal;
  // Nothing is still to come in an abandoned one.
  const end = abandoned_on === null ? last_day : null;
  for (let next = after(all); end !== null && next <= end; next = after(all)) all.push({ first: next, added: null });
  const over: AddedOver = all.length > fit ? { by: 'year', all: byYear(def, all) } : { by: 'month', all };
  return over.all.length > 1 ? over : null;
}

const after = (all: readonly Added[]): Day => addMonths(all.at(-1)!.first, 1);

function byYear(def: YearGoalDef, months: readonly Added[]): Added[] {
  const years = [...new Set(months.map((m) => m.first.slice(0, 4)))];
  return years.map((year) => {
    const here = months.filter((m) => m.first.startsWith(year) && m.added !== null);
    const units = here.reduce((sum, m) => sum + toUnits(def, m.added!), 0);
    return { first: year + '-01-01', added: here.length ? fromUnits(def, units) : null };
  });
}

// ------------------------------------------------------------ a value over its term

export interface ValueLine {
  /** Where each value is: across by its day, and up by how large it is. The start, if it has one, is the first of them. */
  points: { x: number; y: number }[];
  /** The number to reach. */
  asked: number;
  /** From which day to which it goes: the whole term, or up to the last value of one with no last day. */
  from: Day;
  to: Day;
}

/** How much is left free over the highest and under the lowest, so no point stands on the edge. */
const EDGE = 0.08;

/** The way a value has gone since the first day; null with fewer than two values to join. */
export function valueLine(def: YearGoalDef, today: Day): ValueLine | null {
  const { goal } = def;
  if (goal.kind !== 'value' || goal.target === null) return null;
  const entries = entriesOf(def);
  const written: Pick<GoalEntryRow, 'day' | 'amount'>[] =
    goal.start_value === null ? entries : [{ day: goal.first_day, amount: goal.start_value }, ...entries];
  if (!entries.length || written.length < 2) return null;
  const from = goal.first_day;
  const last = written.at(-1)!.day;
  const to = goal.last_day ?? (last > today ? last : today);
  const days = Math.max(1, daysFrom(from, to));
  const all = [...written.map((e) => e.amount), goal.target];
  const low = all.reduce((a, b) => Math.min(a, b));
  const wide = all.reduce((a, b) => Math.max(a, b)) - low;
  const up = (n: number) => (wide === 0 ? 0.5 : EDGE + (1 - 2 * EDGE) * ((n - low) / wide));
  return {
    points: written.map((e) => ({ x: daysFrom(from, e.day) / days, y: up(e.amount) })),
    asked: up(goal.target),
    from,
    to,
  };
}
