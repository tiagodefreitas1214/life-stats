// The days of a pair in groups, with no DOM: how the second metric is read over some days (an average, or the share of
// days with it), the two halves that are put side by side, and the groups along the first metric: one for each answer of
// a yes or no, of levels and of a short rating, else fifths of the days. The link itself is measured in maths.ts.
import { today } from '../data';
import { MAX_BUTTONS, ratingCount } from '../metrics/control';
import { levelsOn } from '../metrics/defs';
import type { Shown } from '../stats';
import { mean } from '../util';
import { medianSplit } from './maths';
import type { PairFacts } from './pairs';

/** How a metric is read over some days. */
export interface Measure {
  /** The average of its days, or the share of them that count as a yes (0 to 1). */
  kind: 'average' | 'share';
  /** What one day adds: its own value, or 1 and 0. */
  of: (value: number) => number;
  /** Levels: a day counts from this score up. */
  from: number | null;
}

/**
 * A yes or no is a share of the days. So are levels, which have an order but no distances: the share at a level or above,
 * the one that splits these days closest to half, so it isn't 100% or 0% everywhere. Anything else is an average.
 */
export function measureOf(s: Shown, values: readonly number[]): Measure {
  if (s.summary === 'yes') return { kind: 'share', of: (v) => v, from: null };
  if (s.summary !== 'level') return { kind: 'average', of: (v) => v, from: null };
  const scores = [...new Set(values)].sort((a, b) => a - b);
  const off = (from: number) => Math.abs(values.filter((v) => v >= from).length / values.length - 0.5);
  let from = scores[1] ?? scores[0] ?? 0;
  for (const score of scores.slice(2)) if (off(score) < off(from)) from = score;
  return { kind: 'share', of: (v) => (v >= from ? 1 : 0), from };
}

/** The second metric over the days of one half. */
export interface Half {
  value: number;
  n: number;
}

export interface Halves {
  /** The lowest value of the first metric in the half with more of it: the other half is under it. */
  from: number;
  /** The other half is the days with none of it: it is a total, and 0 on each of them. */
  none: boolean;
  more: Half;
  less: Half;
}

/** The days in two halves by the first metric, split at its median (maths.ts); null while it never changed. */
export function halvesOf({ a, xs, ys }: PairFacts, m: Measure): Halves | null {
  const { med, atLeast, hi, lo } = medianSplit(xs, ys.map(m.of));
  if (!hi.length || !lo.length) return null;
  const high = (x: number) => (atLeast ? x >= med : x > med);
  return {
    from: Math.min(...xs.filter(high)),
    none: a.summary === 'total' && xs.every((x) => high(x) || x === 0),
    more: { value: mean(hi)!, n: hi.length },
    less: { value: mean(lo)!, n: lo.length },
  };
}

/** The answers of a metric with so few that each is a group of its own, lowest first; null for any other number. */
export function answersOf(s: Shown, values: readonly number[]): number[] | null {
  if (s.summary === 'yes') return [0, 1];
  if (s.summary === 'level') {
    // With the ones retired since, while some day has them.
    const scores = [...levelsOn(s.def, today()).map((l) => l.score), ...values];
    return [...new Set(scores)].sort((a, b) => a - b);
  }
  const { version: v } = s;
  if (v.type !== 'scale' || ratingCount(v) > MAX_BUTTONS) return null;
  const step = v.step || 1;
  return Array.from({ length: ratingCount(v) }, (_, i) => (v.min ?? 0) + i * step);
}

/** The place of a value among those answers: the nearest, since a rating kept its percentage when its range changed. */
export function answerAt(answers: readonly number[], value: number): number {
  let best = 0;
  answers.forEach((a, i) => {
    if (Math.abs(a - value) < Math.abs(answers[best]! - value)) best = i;
  });
  return best;
}

/** Days with about as much of the first metric, or with the same answer. */
export interface Group {
  /** The first metric in it: the answer, or the average of its days; and its lowest and highest. */
  at: number;
  lo: number;
  hi: number;
  n: number;
  /** The second metric over its days. */
  value: number;
  /** Where the middle half of its days are; null for a share. */
  half: { lo: number; hi: number } | null;
}

/** Fewer days than this and a group is drawn pale and said to be too few to trust: as many as a pair needs. */
export const FEW = 7;
/** The most groups along a number, and about the fewest days in one of them. */
const FIFTHS = 5;
const LEAST = 4;

/** The value a share `p` of the way through sorted numbers. */
function quantile(sorted: readonly number[], p: number): number {
  const at = (sorted.length - 1) * p;
  const [below, above] = [sorted[Math.floor(at)]!, sorted[Math.ceil(at)]!];
  return below + (above - below) * (at - Math.floor(at));
}

/** The groups along the first metric that have any day, from less of it to more. */
export function groupsOf({ xs, ys, n }: PairFacts, m: Measure, answers: readonly number[] | null): Group[] {
  const kept = new Map<number, number[]>();
  const put = (place: number, day: number) => {
    const days = kept.get(place);
    if (days) days.push(day);
    else kept.set(place, [day]);
  };
  if (answers) xs.forEach((x, i) => put(answerAt(answers, x), i));
  else {
    // By the middle place of the days with the same value: they stay together, and two values never end up in one group
    // alone, however many days share one of them.
    const order = xs.map((_, i) => i).sort((i, j) => xs[i]! - xs[j]!);
    const count = Math.max(2, Math.min(FIFTHS, Math.floor(n / LEAST)));
    for (let i = 0; i < order.length;) {
      let next = i;
      while (next < order.length && xs[order[next]!] === xs[order[i]!]) next++;
      const place = Math.min(count - 1, Math.floor((count * (i + next)) / 2 / n));
      for (; i < next; i++) put(place, order[i]!);
    }
  }
  return [...kept.entries()]
    .sort(([a], [b]) => a - b)
    .map(([place, days]) => {
      const [x, y] = [days.map((i) => xs[i]!), days.map((i) => ys[i]!).sort((a, b) => a - b)];
      const half = m.kind === 'share' ? null : { lo: quantile(y, 0.25), hi: quantile(y, 0.75) };
      const [lo, hi] = [Math.min(...x), Math.max(...x)];
      return { at: answers ? answers[place]! : mean(x)!, lo, hi, n: days.length, value: mean(y.map(m.of))!, half };
    });
}
