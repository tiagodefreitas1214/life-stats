// How two metrics move together, in numbers, with no DOM: the days both count, the correlation and the range it
// plausibly lies in, how sure it is, a correlation with a third series held fixed, the slope and the median split. What
// they mean in words is in words.ts.
import { mean } from '../util';

export const MIN_PAIR_DAYS = 7; // with fewer days than this a correlation is mostly noise

/** One metric's value on each day of a range, in order; null where it doesn't count (pairs.ts reads them). */
export type Column = readonly (number | null)[];

/** The days where both metrics of a pair count. */
export interface PairValues {
  xs: number[];
  ys: number[];
  /** The day of each x. */
  ds: string[];
  /** The position of each x in the range. */
  ts: number[];
  n: number;
}

/** Values of two metrics where both count; `lag` reads b that many days later (`days` are consecutive). */
export function pairValues(a: Column, b: Column, days: readonly string[], lag = 0): PairValues {
  const xs: number[] = [],
    ys: number[] = [],
    ds: string[] = [],
    ts: number[] = [];
  for (let i = 0; i < days.length; i++) {
    const x = a[i];
    const y = b[i + lag];
    if (x === null || x === undefined || y === null || y === undefined) continue;
    xs.push(x);
    ys.push(y);
    ds.push(days[i]!);
    ts.push(i);
  }
  return { xs, ys, ds, ts, n: xs.length };
}

/** Pearson correlation, or null with fewer than 3 points or when one side never changes. */
export function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 3) return null;
  const mx = mean(xs)!,
    my = mean(ys)!;
  let sxy = 0,
    sxx = 0,
    syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx,
      dy = ys[i]! - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  if (sxx < 1e-12 || syy < 1e-12) return null;
  return Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
}

export type Strength = 'no' | 'weak' | 'moderate' | 'strong' | 'very strong';
export const strength = (r: number): Strength => {
  const a = Math.abs(r);
  return a < 0.1 ? 'no' : a < 0.3 ? 'weak' : a < 0.5 ? 'moderate' : a < 0.7 ? 'strong' : 'very strong';
};

/** Ranks 1…n, ties sharing their average rank. */
function ranks(a: number[]): number[] {
  const order = a.map((v, i) => [v, i] as const).sort((x, y) => x[0] - y[0]);
  const out = new Array<number>(a.length);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j + 1 < order.length && order[j + 1]![0] === order[i]![0]) j++;
    for (let k = i; k <= j; k++) out[order[k]![1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return out;
}

/** Rank correlation: like Pearson, but one extreme day can't dominate it. */
export const spearman = (xs: number[], ys: number[]) => pearson(ranks(xs), ranks(ys));

/** 95% range the true correlation plausibly lies in (Fisher z), or null with fewer than 4 days. */
export function fisherCI(r: number | null, n: number): [number, number] | null {
  if (r === null || n < 4) return null;
  const z = Math.atanh(Math.max(-0.9999, Math.min(0.9999, r))),
    se = 1.96 / Math.sqrt(n - 3);
  return [Math.tanh(z - se), Math.tanh(z + se)];
}

export type Confidence = 'solid' | 'tentative' | 'chance';

/** 'chance' when the plausible range includes zero; otherwise 'tentative' under 14 days, else 'solid'. */
export function confidenceOf(r: number | null, n: number): Confidence {
  const ci = fisherCI(r, n);
  if (!ci || (ci[0] <= 0 && ci[1] >= 0)) return 'chance';
  return n >= 14 ? 'solid' : 'tentative';
}

/** Correlation of x and y with a third series z held fixed, from the three pairwise correlations. */
export function partial(rxy: number, rxz: number, ryz: number): number | null {
  const d = (1 - rxz * rxz) * (1 - ryz * ryz);
  return d < 1e-9 ? null : Math.max(-1, Math.min(1, (rxy - rxz * ryz) / Math.sqrt(d)));
}

/** Least-squares slope of ys against xs. */
export function slopeOf(xs: number[], ys: number[]): number {
  const mx = mean(xs)!,
    my = mean(ys)!;
  let sxy = 0,
    sxx = 0;
  xs.forEach((x, i) => {
    sxy += (x - mx) * (ys[i]! - my);
    sxx += (x - mx) * (x - mx);
  });
  return sxy / sxx;
}

/**
 * The median of xs, and the ys of the days above it and of the rest. When no x is above the median (most days share
 * one value), the days at least at it count as above.
 */
export function medianSplit(xs: number[], ys: number[]): { med: number; atLeast: boolean; hi: number[]; lo: number[] } {
  const sorted = xs.slice().sort((p, q) => p - q);
  const med =
    sorted.length % 2
      ? sorted[(sorted.length - 1) / 2]!
      : (sorted[sorted.length / 2 - 1]! + sorted[sorted.length / 2]!) / 2;
  const atLeast = !xs.some((x) => x > med);
  const above = atLeast ? (x: number) => x >= med : (x: number) => x > med;
  return { med, atLeast, hi: ys.filter((_, i) => above(xs[i]!)), lo: ys.filter((_, i) => !above(xs[i]!)) };
}
