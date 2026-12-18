// Which pairs of metrics are measured and shown, with no DOM: every pair's correlation over a range (the same day, or
// one metric against another the next day), the pair to explain, the findings worth reading first, and one pair
// ready to describe. The numbers come from maths.ts, the words from words.ts.
import { colorOf, nameOf, type CategoryWithSlot } from '../data';
import { t } from '../i18n';
import type { Metric } from '../types';
import { plural } from '../util';
import { MIN_PAIR_DAYS, confidenceOf, pairValues, pearson, strength, type Confidence, type PairValues } from './maths';

/** One pair; with a lag, `a` is read on a day and `b` on the next. */
export interface Cell {
  a: Metric;
  b: Metric;
  n: number;
  r: number | null;
  /** Enough days with both logged, and both changed. */
  ok: boolean;
  conf: Confidence | null;
}

/** A pair with a correlation to show. */
export type RealCell = Cell & { r: number; conf: Confidence };

export const cellKey = (a: Metric, b: Metric) => a.key + '|' + b.key;

/** What picking a pair does: explain it, and with `scroll` bring the explanation into view. */
export type Pick = (c: Cell, scroll: boolean) => void;

/**
 * Every pair, keyed 'keyA|keyB'. On the same day each pair once (the lower triangle of the metrics in category
 * order); with a lag every metric against every one, itself included.
 */
export function cellsFor(ms: Metric[], days: string[], lag: number): Map<string, Cell> {
  const cells = new Map<string, Cell>();
  for (let i = lag ? 0 : 1; i < ms.length; i++) {
    for (let j = 0; j < (lag ? ms.length : i); j++) {
      const a = ms[j]!,
        b = ms[i]!;
      const p = pairValues(a, b, days, lag);
      const r = pearson(p.xs, p.ys);
      const ok = p.n >= MIN_PAIR_DAYS && r !== null;
      cells.set(cellKey(a, b), { a, b, n: p.n, r, ok, conf: ok ? confidenceOf(r, p.n) : null });
    }
  }
  return cells;
}

/** The pairs with something to show, a metric against itself (next day) left out. */
export const realCells = (cells: Map<string, Cell>): RealCell[] =>
  [...cells.values()].filter((c): c is RealCell => c.ok && c.a !== c.b);

const byStrength = (x: RealCell, y: RealCell) => Math.abs(y.r) - Math.abs(x.r);

/** The pair you clicked stays selected across range changes; otherwise the clearest one. */
export function selectedCell(cells: Map<string, Cell>, real: RealCell[], pair: [string, string] | null): Cell | null {
  const picked = pair && (cells.get(pair.join('|')) || cells.get(pair[1] + '|' + pair[0]));
  if (picked) return picked;
  return real.filter((c) => c.conf !== 'chance').sort(byStrength)[0] || real.slice().sort(byStrength)[0] || null;
}

export interface Findings {
  /** Nothing is clear: the strongest links are shown anyway, each could be chance. */
  nothingClear: boolean;
  together: RealCell[];
  opposite: RealCell[];
  hint: string;
}

/**
 * The handful of links worth reading first: the clearest six, at most two from within one category (two mood
 * ratings are expected to be related), split by direction. null when no pair had enough days.
 */
export function findingsOf(real: RealCell[]): Findings | null {
  if (!real.length) return null;
  let found = real.filter((c) => c.conf !== 'chance' && strength(c.r) !== 'no').sort(byStrength);
  const nothingClear = !found.length;
  if (nothingClear) found = real.slice().sort(byStrength).slice(0, 3);
  const top: RealCell[] = [];
  let same = 0;
  for (const c of found) {
    const expected = c.a.category === c.b.category;
    if (expected && same >= 2) continue;
    if (expected) same++;
    top.push(c);
    if (top.length === 6) break;
  }
  return {
    nothingClear,
    together: top.filter((c) => c.r > 0),
    opposite: top.filter((c) => c.r < 0),
    hint: t('corr.findingsHint', {
      pairs: plural(real.length, 'pair'),
      k: Math.max(1, Math.round(real.length * 0.05)),
    }),
  };
}

/** A square's colour: blue-ish or red-ish by direction, deeper when stronger, faded when it could be chance. */
export const corrFill = (r: number, faded: boolean) =>
  'color-mix(in oklab, var(--' +
  (r < 0 ? 'neg' : 'pos') +
  ') ' +
  Math.round(Math.abs(r) * (faded ? 20 : 55)) +
  '%, var(--surface))';

/** The grid's columns grouped by category: each category's name spans its own metrics. */
export function catSpans(
  cols: Metric[],
  catOf: (m: Metric) => CategoryWithSlot,
): { cat: CategoryWithSlot; n: number }[] {
  const spans: { cat: CategoryWithSlot; n: number }[] = [];
  for (const m of cols) {
    const cat = catOf(m),
      last = spans[spans.length - 1];
    if (last && last.cat === cat) last.n++;
    else spans.push({ cat, n: 1 });
  }
  return spans;
}

/** Two yes/no habits: for days with and without the first, how many had the second, and the share. */
export function twoByTwo(xs: number[], ys: number[]): { yes: number; no: number; pct: string }[] {
  const count = (x: number, y: number) => xs.filter((v, i) => v === x && ys[i] === y).length;
  return [1, 0].map((x) => {
    const yes = count(x, 1),
      all = yes + count(x, 0);
    return { yes, no: all - yes, pct: all ? Math.round((yes / all) * 100) + '%' : '–' };
  });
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
