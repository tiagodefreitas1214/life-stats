// The last seven days of a metric without a goal, for its small drawing in the ring's place (docs/specs/design.md,
// "Metrics without a goal"), with no DOM: a curve for what rises and falls, seven dots for what each day adds or answers.
// The days are the ones up to the open day, and only those since the metric began: a day with nothing logged has no
// mark, except where nothing logged says something (a No, a 0, the first level). How high a day stands is measured
// against the last 90, so a calm week looks calm and not like a storm of its own.
import type { Day } from '../model/types';
import { addDays, daysFrom, eachDay } from './calendar';
import { firstDay, levelsOn, versionOn, type MetricDef } from './defs';
import { goalValue } from './goals';
import type { Reading } from './reading';

/** How many days the small drawings show. */
export const LAST_DAYS = 7;
/** The days whose lowest and highest value are the bottom and the top of them. */
const SCALE_DAYS = 90;

export interface DayMark {
  /** Its place, 0 for the oldest day to LAST_DAYS − 1 for the open one. */
  at: number;
  /** 0 to 1: where the curve passes, how big the dot is, or how full. */
  size: number;
}

export interface LastDays {
  /** 'curve': a line through the days. 'dots': bigger with the amount, or with a yes. 'levels': fuller with the level. */
  kind: 'curve' | 'dots' | 'levels';
  marks: DayMark[];
}

export function lastDaysOf(def: MetricDef, day: Day, readings: readonly Reading[]): LastDays {
  const ref = versionOn(def, day);
  const kind = kindOf(def, ref?.type);
  const first = firstDay(def);
  const start = readings[0]?.day;
  if (!ref || !first || !start) return { kind, marks: [] };
  const values: { at: number; day: Day; n: number }[] = [];
  let [low, high] = [Infinity, -Infinity];
  eachDay(addDays(day, 1 - SCALE_DAYS), day).forEach((d, i) => {
    const r = d >= start && d >= first ? readings[daysFrom(start, d)] : undefined;
    const n = r ? goalValue(r, ref) : null;
    if (n === null) return;
    [low, high] = [Math.min(low, n), Math.max(high, n)];
    const at = i - (SCALE_DAYS - LAST_DAYS);
    if (at >= 0) values.push({ at, day: d, n });
  });
  const size = (d: Day, n: number): number => {
    if (kind === 'curve') return high > low ? (n - low) / (high - low) : 0.5;
    if (kind === 'levels') return shareOfLevels(def, d, n);
    // From 0, so half the dot is half the amount.
    return high > 0 && n > 0 ? n / high : 0;
  };
  return { kind, marks: values.map((v) => ({ at: v.at, size: size(v.day, v.n) })) };
}

/** A rating, and an amount read as an average, connect their days; an amount summed up stands alone each day. */
function kindOf(def: MetricDef, type: string | undefined): LastDays['kind'] {
  if (type === 'level') return 'levels';
  return type === 'bool' || (type === 'number' && def.metric.summary === 'total') ? 'dots' : 'curve';
}

/** How high a level is among the ones of its day: 0 the lowest, 1 the highest. */
function shareOfLevels(def: MetricDef, day: Day, score: number): number {
  const scores = levelsOn(def, day)
    .map((l) => l.score)
    .sort((a, b) => a - b);
  const below = scores.filter((s) => s < score).length;
  return scores.length > 1 ? Math.min(1, below / (scores.length - 1)) : 1;
}
