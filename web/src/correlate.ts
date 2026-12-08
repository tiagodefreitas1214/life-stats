/* Correlation maths and the plain-language facts about one pair. No DOM. */
import { locale, t } from './i18n';
import { mean, numText, plural } from './util';
import { colorOf, nameOf, numOf } from './data';
import type { Metric } from './types';

// ------------------------------------------------------------ correlations
export const MIN_PAIR_DAYS = 7; // with fewer days than this a correlation is mostly noise

/** The days where both metrics of a pair are logged. */
export interface PairValues {
  xs: number[];
  ys: number[];
  /** The day of each x. */
  ds: string[];
  /** The position of each x in the range. */
  ts: number[];
  n: number;
}

/** Values of two metrics where both are logged; `lag` reads b that many days later (`days` are consecutive). */
export function pairValues(a: Metric, b: Metric, days: string[], lag?: number): PairValues {
  const xs: number[] = [],
    ys: number[] = [],
    ds: string[] = [],
    ts: number[] = [];
  days.forEach((d, i) => {
    const later = days[i + (lag || 0)];
    if (later === undefined) return;
    const x = numOf(d, a),
      y = numOf(later, b);
    if (x !== undefined && y !== undefined) {
      xs.push(x);
      ys.push(y);
      ds.push(d);
      ts.push(i);
    }
  });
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
export const fmtR = (r: number): string =>
  (r < 0 ? '−' : r > 0 ? '+' : '') +
  Math.abs(r).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** "moderate", "very strong": a strength in words. */
export const strengthText = (r: number): string => t('corr.strength.' + strength(r));
/** "a moderate positive link", "no clear link". */
export const linkWords = (r: number): string =>
  strength(r) === 'no'
    ? t('corr.link.none')
    : t(r > 0 ? 'corr.link.positive' : 'corr.link.negative', { strength: strengthText(r) });
/** "moderate positive", "no clear link": a link's strength and direction, for its label. */
export const signedStrength = (r: number): string =>
  strength(r) === 'no'
    ? t('corr.link.none')
    : t(r > 0 ? 'corr.positive' : 'corr.negative', { strength: strengthText(r) });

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
const spearman = (xs: number[], ys: number[]) => pearson(ranks(xs), ranks(ys));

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
/** "Fairly consistent", "Tentative", "Could easily be chance". */
export const confText = (c: Confidence): string => t('corr.conf.' + c);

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

// ------------------------------------------------------------ correlations: explaining one pair
/** Mean of the y values in the higher-x half and the lower-x half, split at the median of x. */
export function medianSplit(
  a: Metric,
  xs: number[],
  ys: number[],
): { med: number; rule: string; hi: number[]; lo: number[] } {
  const sorted = xs.slice().sort((p, q) => p - q);
  const med =
    sorted.length % 2
      ? sorted[(sorted.length - 1) / 2]!
      : (sorted[sorted.length / 2 - 1]! + sorted[sorted.length / 2]!) / 2;
  let above = (x: number) => x > med,
    rule = t('corr.rule.above', { v: numText(a, med) });
  if (!xs.some(above)) {
    above = (x) => x >= med;
    rule = t('corr.rule.atLeast', { v: numText(a, med) });
  }
  return { med, rule, hi: ys.filter((_, i) => above(xs[i]!)), lo: ys.filter((_, i) => !above(xs[i]!)) };
}

/** One pair, ready to describe: `a` is the grouping side, `b` the side described. */
export interface PairFacts extends PairValues {
  a: Metric;
  b: Metric;
  r: number | null;
  lag: number;
  color: string;
  /** The metric read on the earlier day. */
  first: Metric;
  second: Metric;
}

/**
 * One pair, ready to describe. For yes/no × number the yes/no metric becomes the grouping side.
 * With a lag, the label of the metric read on the other day says so.
 */
export function pairFacts(ma: Metric, mb: Metric, days: string[], lagIn: number): PairFacts {
  let a = ma,
    b = mb,
    lag = lagIn;
  if (a.type !== 'bool' && b.type === 'bool') {
    [a, b] = [b, a];
    lag = -lag;
  }
  const { xs, ys, n, ds, ts } = pairValues(a, b, days, lag);
  const r = pearson(xs, ys);
  const f: PairFacts = {
    a,
    b,
    xs,
    ys,
    n,
    r,
    lag,
    ds,
    ts,
    color: colorOf(b),
    first: lag < 0 ? b : a,
    second: lag < 0 ? a : b,
  };
  if (lag) {
    const word = (name: string) => t(lag > 0 ? 'corr.nextDayOf' : 'corr.dayBeforeOf', { name });
    f.b = Object.assign({}, b, { label: word(b.label), short: word(nameOf(b)) });
  }
  return f;
}

/** The link in concrete numbers from the log, by metric type. */
export function headline(f: PairFacts): string {
  const { a, b, xs, ys } = f;
  if (a.type === 'bool' && b.type === 'bool') {
    const share = (x: number) => {
      const on = ys.filter((_, i) => xs[i] === x);
      return on.length ? Math.round((100 * on.filter((v) => v === 1).length) / on.length) + '%' : t('corr.shareNone');
    };
    return t('corr.headline.bothBool', { a: a.label, b: b.label, yes: share(1), no: share(0) });
  }
  if (a.type === 'bool') {
    const yes = ys.filter((_, i) => xs[i] === 1),
      no = ys.filter((_, i) => xs[i] === 0);
    if (!yes.length || !no.length) return t('corr.headline.boolSame', { a: a.label });
    return t('corr.headline.bool', {
      a: a.label,
      b: b.label,
      yes: numText(b, mean(yes)!),
      no: numText(b, mean(no)!),
    });
  }
  const sp = medianSplit(a, xs, ys);
  if (!sp.hi.length || !sp.lo.length) return t('corr.headline.barely', { a: a.label });
  return t('corr.headline.numbers', {
    a: a.label,
    b: b.label,
    rule: sp.rule,
    hi: numText(b, mean(sp.hi)!),
    lo: numText(b, mean(sp.lo)!),
  });
}

/** What the sign of the link means for this particular pair. */
export function directionText(f: PairFacts): string {
  const { a, b } = f;
  const r = f.r!;
  if (strength(r) === 'no') return t('corr.direction.none');
  const lead = t(r > 0 ? 'corr.direction.positive' : 'corr.direction.negative', { strength: strengthText(r) }) + ' ';
  const names = { a: a.label, b: b.label };
  if (a.type === 'bool' && b.type === 'bool')
    return lead + t(r > 0 ? 'corr.direction.sameDays' : 'corr.direction.notTogether');
  if (a.type === 'bool') return lead + t(r > 0 ? 'corr.direction.boolHigher' : 'corr.direction.boolLower', names);
  return lead + t(r > 0 ? 'corr.direction.together' : 'corr.direction.opposite', names);
}

/** How much to trust the number: days, plausible range, and whether a few unusual days drive it. */
export function sureText(f: PairFacts, ci: [number, number] | null, conf: Confidence): string {
  const { a, b, xs, ys, n } = f;
  const r = f.r!;
  let s = t('corr.sure.based', { days: plural(n, 'day') }) + ' ';
  if (ci) {
    s += t('corr.sure.range', { lo: fmtR(ci[0]), hi: fmtR(ci[1]) }) + ' ';
    s +=
      conf === 'chance'
        ? t('corr.sure.chance')
        : t(r > 0 ? 'corr.sure.positive' : 'corr.sure.negative') +
          (conf === 'tentative' ? ' ' + t('corr.sure.tentative') : '');
  }
  if (a.type !== 'bool' && b.type !== 'bool') {
    const rs = spearman(xs, ys);
    if (rs !== null && Math.abs(rs - r) > 0.2) s += ' ' + t('corr.sure.ranked', { r: fmtR(rs) });
  }
  return s;
}
