/* Correlation maths and the plain-language facts about one pair. No DOM. */
import { mean, numText, plural } from './util.js';
import { colorOf, nameOf, numOf } from './data.js';

// ------------------------------------------------------------ correlations
export const MIN_PAIR_DAYS = 7; // with fewer days than this a correlation is mostly noise

/** Values of two metrics where both are logged; `lag` reads b that many days later (`days` are consecutive). */
export function pairValues(a, b, days, lag) {
  const xs = [], ys = [], ds = [], ts = [];
  days.forEach((d, i) => {
    const later = days[i + (lag || 0)];
    if (later === undefined) return;
    const x = numOf(d, a), y = numOf(later, b);
    if (x !== undefined && y !== undefined) { xs.push(x); ys.push(y); ds.push(d); ts.push(i); }
  });
  return { xs, ys, ds, ts, n: xs.length }; // ds: the day of each x; ts: its position in the range
}

/** Pearson correlation, or null with fewer than 3 points or when one side never changes. */
export function pearson(xs, ys) {
  const n = xs.length;
  if (n < 3) return null;
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  if (sxx < 1e-12 || syy < 1e-12) return null;
  return Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
}

export const strength = (r) => { const a = Math.abs(r); return a < 0.1 ? 'no' : a < 0.3 ? 'weak' : a < 0.5 ? 'moderate' : a < 0.7 ? 'strong' : 'very strong'; };
export const fmtR = (r) => (r < 0 ? '−' : r > 0 ? '+' : '') + Math.abs(r).toFixed(2);
/** "a moderate positive link", "no clear link". */
export const linkWords = (r) => (strength(r) === 'no' ? 'no clear link' : 'a ' + strength(r) + (r > 0 ? ' positive' : ' negative') + ' link');

/** Ranks 1…n, ties sharing their average rank. */
function ranks(a) {
  const order = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
  const out = new Array(a.length);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    for (let k = i; k <= j; k++) out[order[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return out;
}

/** Rank correlation: like Pearson, but one extreme day can't dominate it. */
const spearman = (xs, ys) => pearson(ranks(xs), ranks(ys));

/** 95% range the true correlation plausibly lies in (Fisher z), or null with fewer than 4 days. */
export function fisherCI(r, n) {
  if (r === null || n < 4) return null;
  const z = Math.atanh(Math.max(-0.9999, Math.min(0.9999, r))), se = 1.96 / Math.sqrt(n - 3);
  return [Math.tanh(z - se), Math.tanh(z + se)];
}

/** 'chance' when the plausible range includes zero; otherwise 'tentative' under 14 days, else 'solid'. */
export function confidenceOf(r, n) {
  const ci = fisherCI(r, n);
  if (!ci || (ci[0] <= 0 && ci[1] >= 0)) return 'chance';
  return n >= 14 ? 'solid' : 'tentative';
}
export const CONF_LABEL = { solid: 'Fairly consistent', tentative: 'Tentative', chance: 'Could easily be chance' };

/** Correlation of x and y with a third series z held fixed, from the three pairwise correlations. */
export function partial(rxy, rxz, ryz) {
  const d = (1 - rxz * rxz) * (1 - ryz * ryz);
  return d < 1e-9 ? null : Math.max(-1, Math.min(1, (rxy - rxz * ryz) / Math.sqrt(d)));
}

/** Least-squares slope of ys against xs. */
export function slopeOf(xs, ys) {
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0;
  xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) * (x - mx); });
  return sxy / sxx;
}

// ------------------------------------------------------------ correlations: explaining one pair
/** Mean of the y values in the higher-x half and the lower-x half, split at the median of x. */
export function medianSplit(a, xs, ys) {
  const sorted = xs.slice().sort((p, q) => p - q);
  const med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  let above = (x) => x > med, rule = 'above ' + numText(a, med);
  if (!xs.some(above)) { above = (x) => x >= med; rule = numText(a, med) + ' or more'; }
  return { med, rule, hi: ys.filter((_, i) => above(xs[i])), lo: ys.filter((_, i) => !above(xs[i])) };
}

/**
 * One pair, ready to describe. For yes/no × number the yes/no metric becomes the grouping side.
 * With a lag, the label of the metric read on the other day says so.
 */
export function pairFacts(ma, mb, days, lagIn) {
  let a = ma, b = mb, lag = lagIn;
  if (a.type !== 'bool' && b.type === 'bool') { [a, b] = [b, a]; lag = -lag; }
  const { xs, ys, n, ds, ts } = pairValues(a, b, days, lag);
  const r = pearson(xs, ys);
  const f = { a, b, xs, ys, n, r, lag, ds, ts, color: colorOf(b), first: lag < 0 ? b : a, second: lag < 0 ? a : b };
  if (lag) {
    const word = lag > 0 ? ' the next day' : ' the day before';
    f.b = Object.assign({}, b, { label: b.label + word, short: nameOf(b) + word });
  }
  return f;
}

/** The link in concrete numbers from the log, by metric type. */
export function headline(f) {
  const { a, b, xs, ys } = f;
  if (a.type === 'bool' && b.type === 'bool') {
    const share = (x) => { const on = ys.filter((_, i) => xs[i] === x); return on.length ? Math.round((100 * on.filter((v) => v === 1).length) / on.length) + '%' : 'none'; };
    return b.label + ' happened on ' + share(1) + ' of the days with ' + a.label + ', and on ' + share(0) + ' of the days without.';
  }
  if (a.type === 'bool') {
    const yes = ys.filter((_, i) => xs[i] === 1), no = ys.filter((_, i) => xs[i] === 0);
    if (!yes.length || !no.length) return a.label + ' was the same on all of these days.';
    return 'On days with ' + a.label + ', ' + b.label + ' averaged ' + numText(b, mean(yes)) + '; on days without, ' + numText(b, mean(no)) + '.';
  }
  const sp = medianSplit(a, xs, ys);
  if (!sp.hi.length || !sp.lo.length) return a.label + ' barely changed on these days.';
  return 'On days with higher ' + a.label + ' (' + sp.rule + '), ' + b.label + ' averaged ' + numText(b, mean(sp.hi)) +
    '; on the other days, ' + numText(b, mean(sp.lo)) + '.';
}

/** What the sign of the link means for this particular pair. */
export function directionText(f) {
  const { a, b, r } = f;
  if (strength(r) === 'no') return 'No clear link: in this range, knowing one tells you almost nothing about the other.';
  const lead = (r > 0 ? 'Positive' : 'Negative') + ' link, ' + strength(r) + '. ';
  if (a.type === 'bool' && b.type === 'bool') {
    return lead + (r > 0 ? 'They tended to happen on the same days.' : 'When one happened, the other usually did not.');
  }
  if (a.type === 'bool') return lead + b.label + ' tended to be ' + (r > 0 ? 'higher' : 'lower') + ' on days with ' + a.label + '.';
  return lead + (r > 0
    ? 'They tended to move together: when ' + a.label + ' was higher, ' + b.label + ' was usually higher too, and when it was lower, so was ' + b.label + '.'
    : 'They tended to move in opposite directions: when ' + a.label + ' was higher, ' + b.label + ' was usually lower, and the other way round.');
}

/** How much to trust the number: days, plausible range, and whether a few unusual days drive it. */
export function sureText(f, ci, conf) {
  const { a, b, xs, ys, n, r } = f;
  let s = 'Based on ' + plural(n, 'day') + ' with both logged. ';
  if (ci) {
    s += 'With that many days, the true link could plausibly be anywhere from ' + fmtR(ci[0]) + ' to ' + fmtR(ci[1]) + '. ';
    s += conf === 'chance' ? 'That range includes zero, so this could easily be chance: treat it as a question to watch, not a finding.'
      : 'The whole range is on the ' + (r > 0 ? 'positive' : 'negative') + ' side, so a real link in that direction is likely, though its size is still uncertain.' +
        (conf === 'tentative' ? ' With fewer than 14 days, keep it tentative.' : '');
  }
  if (a.type !== 'bool' && b.type !== 'bool') {
    const rs = spearman(xs, ys);
    if (rs !== null && Math.abs(rs - r) > 0.2) {
      s += ' Ranking the days instead of using the raw numbers gives ' + fmtR(rs) + ', which is quite different: one or two unusual days may be driving this.';
    }
  }
  return s;
}
