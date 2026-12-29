// What was done for a year goal, read from its entries and its items: the sum, the last and the best value, the average,
// what is ticked, and on which day it got to its number (docs/specs/year-goals.md). Only what is live and within the term
// counts: two devices can together leave an entry outside it, and nothing here fails for that.
//
// Numbers are added up as whole numbers of the goal's smallest unit (its last decimal), so 0.1 + 0.2 is 0.3 and a goal is
// never missed, or reached, by a rounding.
import type { Day, GoalEntryRow, GoalItemRow } from '../model/types';
import { isNumberKind, live, meets, type YearGoalDef } from './defs';
import { inTerm } from './term';

/** A number of the goal's as a whole number of its smallest unit, and back. */
export const toUnits = (def: YearGoalDef, n: number): number => Math.round(n * 10 ** (def.goal.decimals ?? 0));
export const fromUnits = (def: YearGoalDef, units: number): number =>
  Number((units / 10 ** (def.goal.decimals ?? 0)).toFixed(def.goal.decimals ?? 0));

/** By the day each was done, and on one day by when it was written. */
export const byWhenDone = (a: GoalEntryRow, b: GoalEntryRow) =>
  a.day !== b.day
    ? a.day < b.day
      ? -1
      : 1
    : a.created_at !== b.created_at
      ? a.created_at < b.created_at
        ? -1
        : 1
      : a.id < b.id
        ? -1
        : 1;

/** The entries that count, by the day each was done. */
export const entriesOf = (def: YearGoalDef): GoalEntryRow[] =>
  isNumberKind(def.goal.kind)
    ? live(def.entries)
        .filter((e) => inTerm(def.goal, e.day))
        .sort(byWhenDone)
    : [];

/** The ticked items that count, by the day each was done. */
export const tickedOf = (def: YearGoalDef): GoalItemRow[] =>
  live(def.items)
    .filter((i) => i.done_on !== null && inTerm(def.goal, i.done_on))
    .sort((a, b) => (a.done_on! < b.done_on! ? -1 : a.done_on! > b.done_on! ? 1 : a.id < b.id ? -1 : 1));

/** How many items a checklist asks for: every one, unless the user said how many. */
export const askedOf = (def: YearGoalDef): number => def.goal.target ?? live(def.items).length;

/** The sum of a goal's entries, in its smallest unit. */
export const sumUnits = (def: YearGoalDef): number =>
  entriesOf(def).reduce((sum, e) => sum + toUnits(def, e.amount), 0);

/** What a sum came to at the end of each day with something written in it, in order. */
export function sumsByDay(def: YearGoalDef): { day: Day; units: number }[] {
  const out: { day: Day; units: number }[] = [];
  let units = 0;
  for (const e of entriesOf(def)) {
    units += toUnits(def, e.amount);
    const last = out.at(-1);
    if (last?.day === e.day) last.units = units;
    else out.push({ day: e.day, units });
  }
  return out;
}

/** The value a goal goes by: the last one, or the best when any of them counts. Of two as good, the first. */
export function valueOf(def: YearGoalDef): GoalEntryRow | null {
  const entries = entriesOf(def);
  if (def.goal.counts !== 'any') return entries.at(-1) ?? null;
  const better = (a: number, b: number) => (def.goal.direction === 'down' ? a < b : a > b);
  return entries.reduce<GoalEntryRow | null>((best, e) => (!best || better(e.amount, best.amount) ? e : best), null);
}

/** The average of a goal's results; null with none. */
export function averageOf(def: YearGoalDef): number | null {
  const { length } = entriesOf(def);
  return length ? sumUnits(def) / (length * 10 ** (def.goal.decimals ?? 0)) : null;
}

/** Whether the average meets the number, compared in whole numbers: 7.996 is no 8, and 8 is. */
export function averageMeets(def: YearGoalDef): boolean {
  const { length } = entriesOf(def);
  if (!length || def.goal.target === null) return false;
  return meets({ ...def.goal, target: toUnits(def, def.goal.target) * length }, sumUnits(def));
}

/**
 * The day the goal got to its number; null while it hasn't. One judged at the end answers as if its term were over: the
 * last day, when the average or the last value meets the number. Whether it is over is groups.ts's to say.
 */
export function metOn(def: YearGoalDef): Day | null {
  const { goal } = def;
  switch (goal.kind) {
    case 'sum': {
      if (goal.target === null) return null;
      const target = toUnits(def, goal.target);
      return sumsByDay(def).find((d) => d.units >= target)?.day ?? null;
    }
    case 'value': {
      if (goal.counts === 'any') return entriesOf(def).find((e) => meets(goal, e.amount))?.day ?? null;
      const last = valueOf(def);
      return last && meets(goal, last.amount) ? goal.last_day : null;
    }
    case 'average':
      return averageMeets(def) ? goal.last_day : null;
    case 'checklist': {
      const asked = askedOf(def);
      return asked > 0 ? (tickedOf(def)[asked - 1]?.done_on ?? null) : null;
    }
    case 'once':
      return goal.done_on;
  }
}
