// What an open row draws of its metric's goal, with no DOM: where the goal is marked under the bar of a rating, and how
// full the slim bar under a typed amount is. Both read the ring, which has the goal in force on the open day, its
// numbers and why it has nothing to say; the words beside them are the row's own line (line.ts).
import { t } from '../i18n';
import { sameMeasurement } from '../metrics/defs';
import { goalKind } from '../metrics/goals';
import { leftOf, shareOf, type Ring, type RingWhy } from '../metrics/ring';
import type { MetricVersionRow } from '../model/types';
import type { BarMark } from '../parts/Bar';
import { numShort } from '../util';
import { readout } from './model';

/** The goal says nothing about the open day: it isn't asked for, or the metric hadn't begun. */
const SILENT: readonly (RingWhy | null)[] = ['notAsked', 'before', 'paused', 'skipped'];

/**
 * Where the goal is on the bar: only for one on the value itself (each day's, an average, or the days that reach it). A
 * total, "none at all" and "every N days" are on another scale, and so is a goal from before the range changed. In
 * words: "goal 7", "limit 3", "goal 4 to 6".
 */
export function barGoal(v: MetricVersionRow, ring: Ring | null): BarMark | null {
  if (!ring || SILENT.includes(ring.why) || !sameMeasurement(ring.version, v)) return null;
  const { goal } = ring;
  const kind = goalKind(goal);
  if (kind === 'total' || kind === 'none' || goal.every_days !== null || goal.target === null) return null;
  const between = goal.direction === 'between' && goal.target_high !== null;
  const marks = between ? [goal.target, goal.target_high!] : [goal.target];
  const [min, max] = [v.min ?? 0, v.max ?? 10];
  if (max <= min || marks.some((m) => m < min || m > max)) return null;
  const n = (x: number) => numShort({ ...v, unit: v.time_format ? v.unit : null }, x);
  const words = between
    ? t('row.goalMark', { v: t('row.range', { low: n(marks[0]!), high: n(marks[1]!) }) })
    : t(goal.direction === 'at_most' ? 'row.limitMark' : 'row.goalMark', { v: n(marks[0]!) });
  const at = (marks.reduce((s, m) => s + m, 0) / marks.length - min) / (max - min);
  return {
    marks,
    words,
    low: roomFor(at, words, readout(v, min)),
    high: roomFor(1 - at, words, readout(v, max)),
  };
}

/**
 * Whether the number at an end can stay beside the goal's words. The words start at the bar's start for a goal at its
 * lowest and end at its end for one at its highest, so they never stick out; `away` is how far from this end the goal
 * is, 0 to 1. Counted in letters, for the narrowest bar (a phone of 360 px) and for one with room.
 */
function roomFor(away: number, words: string, end: string): BarMark['low'] {
  const LETTER = 7;
  const [NARROW, WIDE] = [150, 320];
  const own = end.length * LETTER;
  // A short number is in the middle of the handle's place, 24 px; a long one goes on inwards.
  const reach = Math.max(own / 2, own - 12) + 6;
  const fits = (width: number) => away * Math.max(0, width - words.length * LETTER) >= reach;
  return fits(NARROW) ? 'free' : fits(WIDE) ? 'tight' : 'taken';
}

/** The slim bar of a typed amount's goal: how full it is, or, for "stay between", where it is around the zone. */
export type GoalBar = { zone: false; at: number } | { zone: true; at: number | null };

/** A limit fills with what is used of it; the ring beside it shows what is left. */
export function goalBarOf(ring: Ring): GoalBar | null {
  if (SILENT.includes(ring.why)) return null;
  if (ring.shape === 'needle') return { zone: true, at: ring.needle };
  const { goal, target } = ring;
  const kind = goalKind(goal);
  if (kind === 'none' || goal.every_days !== null) return { zone: false, at: ring.fill };
  const limit = goal.days_count !== null ? goal.days_limit === 'at_most' : goal.direction === 'at_most';
  const has = ring.value ?? 0;
  return { zone: false, at: limit ? 1 - leftOf(target, has) : shareOf(has, target) };
}
