// What a goal's card draws of how far it is (docs/specs/design/goals.md, "A card"): pieces, a bar, a bar with a point, or a
// line of dots, all as shares of the drawing from 0 to 1. And how its numbers are said without a rounding telling a lie.
import type { YearGoalRow } from '../model/types';
import { meets, type YearGoalDef } from './defs';
import { averageOf, entriesOf } from './done';
import { CARD, MAKING } from './numbers';
import { progressOf } from './progress';
import type { GoalReading } from './reading';

export type GoalDrawing =
  /** One piece for each: how many are done, how many of those are past the number, and how many there are in all. */
  | { kind: 'pieces'; done: number; extra: number; all: number }
  /** A bar full to `share`, and where it would be by now, once something is judged. */
  | { kind: 'bar'; share: number; mark: number | null }
  /** A value on its way from its start to its number. */
  | { kind: 'way'; share: number }
  /** A dot for each result, the ones in the same place once, and the number among them. */
  | { kind: 'dots'; dots: number[]; mark: number };

/** Whether a sum is counted one by one, with "+1": a whole number to reach, up to 100, with no decimals and no time. */
export const isPlusOne = (goal: Pick<YearGoalRow, 'kind' | 'decimals' | 'time_format' | 'target'>): boolean =>
  goal.kind === 'sum' && !goal.decimals && !goal.time_format && goal.target !== null && goal.target <= CARD.plusOne;

/** What to draw, or nothing: done or not has no share, a value with no start no way, and an average with no result no line. */
export function drawingOf(def: YearGoalDef, { pace }: Pick<GoalReading, 'pace'>): GoalDrawing | null {
  const { goal } = def;
  switch (goal.kind) {
    case 'sum':
    case 'checklist': {
      const { now, asked, share } = progressOf(def);
      if (asked === null || share === null) return null;
      const done = Math.max(0, now ?? 0);
      const counted = goal.kind === 'checklist' || isPlusOne(goal);
      if (counted && Math.max(asked, done) <= CARD.pieces)
        return { kind: 'pieces', done, extra: Math.max(0, done - asked), all: Math.max(asked, done) };
      return { kind: 'bar', share: Math.min(1, share), mark: pace?.asked ? pace.asked / asked : null };
    }
    case 'value': {
      const { share } = progressOf(def);
      return share === null ? null : { kind: 'way', share };
    }
    case 'average':
      return dotsOf(def);
    case 'once':
      return null;
  }
}

/** How much of the line is left free at each end, so no dot stands on it. */
const EDGE = 0.06;
/** Two dots nearer than this are one: a year of results is drawn as fast as ten. */
const APART = 1 / 200;

/** The line fits the results and the number, whatever they are. */
function dotsOf(def: YearGoalDef): GoalDrawing | null {
  const results = entriesOf(def).map((e) => e.amount);
  const { target } = def.goal;
  if (!results.length || target === null) return null;
  const all = [...results, target];
  const low = all.reduce((a, b) => Math.min(a, b));
  const wide = all.reduce((a, b) => Math.max(a, b)) - low;
  const at = (n: number) => (wide === 0 ? 0.5 : EDGE + (1 - 2 * EDGE) * ((n - low) / wide));
  const places = new Set(results.map((n) => Math.round(at(n) / APART) * APART));
  return { kind: 'dots', dots: [...places].sort((a, b) => a - b), mark: at(target) };
}

/** An average as it is written: with two decimals at most, or three in a goal that has them. */
export interface AverageShown {
  n: number;
  digits: number;
}

/** The average of a goal's results as it is written; null with no result. */
export function averageShown(def: YearGoalDef): AverageShown | null {
  const average = averageOf(def);
  return average === null ? null : averageRounded(def.goal, average);
}

/**
 * An average of a goal's, rounded; but one that doesn't meet the number is never written as if it did: 7.996 is 7.99 for an
 * 8, and 5.004 is 5.01 where less is better.
 */
export function averageRounded(goal: YearGoalRow, average: number): AverageShown {
  const { target, direction, decimals } = goal;
  const digits = Math.max(MAKING.averageDecimals, decimals ?? 0);
  const k = 10 ** digits;
  let n = Math.round(average * k) / k;
  if (target !== null && !meets(goal, average)) {
    if (direction === 'down' ? n <= target : n >= target)
      n = Math.round(target * k + (direction === 'down' ? 1 : -1)) / k;
  }
  return { n, digits };
}
